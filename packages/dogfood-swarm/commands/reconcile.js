/**
 * reconcile.js — `swarm reconcile [--run <run-id>] --reason "<text>" [--apply] [--format=text|json]`
 *
 * Lawful control-plane reconciliation verb sharing the Three R's recovery
 * discipline:
 *   1. Dry-run preview by default; `--apply` required to mutate SQLite.
 *   2. Mandatory non-empty `--reason "<text>"`, recorded with `reconcile: `
 *      prefix on every emitted `wave_state_events` / `agent_state_events` row.
 *   3. Zero raw SQL status updates on `waves` or `agent_runs` — all status
 *      mutations pass through `transitionWave` and `transitionAgent`.
 *   4. Single `BEGIN IMMEDIATE` transaction on `--apply`, plus plain-ASCII
 *      D-STRUCT-001 rendering with `escapeReasonForDisplay` / `escapePathForDisplay`.
 *
 * Two classes of interrupted state are reconciled:
 *   A. Orphaned `rewind_journal` entries (`state = 'intent_logged'`):
 *      - If Git `HEAD` at `entry.cwd` already equals `entry.target_sha`, replay
 *        the `aborted_for_rewind` transitions across `entry.scoped_runs` and
 *        mark `rewind_journal.state = 'healed'`.
 *      - If Git `HEAD` still equals `entry.pre_head_sha` (process died between
 *        Phase 1 and Phase 2 before `git reset --hard` moved HEAD), mark
 *        `rewind_journal.state = 'aborted'` without mutating active waves.
 *      - Otherwise flag `manual_inspection_required` without blind mutation.
 *   B. Overdue in-flight `agent_runs` (`dispatched` / `running`) exceeding
 *      `runs.timeout_policy_ms` (via the canonical `classifyTimeouts` predicate):
 *      - Transition overdue agents to `'timed_out'` so `swarm redrive` is
 *        unblocked while preserving all `complete` agent receipts untouched.
 */

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

import { openDb } from '../db/connection.js';
import {
  transitionAgent,
  classifyTimeouts,
  TERMINAL_STATUSES as AGENT_TERMINAL_STATUSES,
} from '../lib/state-machine.js';
import {
  transitionWave,
  TERMINAL_STATUSES as WAVE_TERMINAL_STATUSES,
} from '../lib/wave-state-machine.js';
import { removeWorktree } from '../lib/worktree.js';
import { escapeReasonForDisplay, escapePathForDisplay } from './lib/escape-reason.js';

function readHeadSha(cwd) {
  if (!cwd || !existsSync(cwd)) return null;
  try {
    const sha = execFileSync('git', ['rev-parse', '--verify', 'HEAD^{commit}'], {
      cwd,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    return /^[0-9a-f]{40}$/i.test(sha) ? sha : null;
  } catch {
    return null;
  }
}

/**
 * @param {object} opts
 * @param {string} opts.reason — required non-empty audit reason
 * @param {string} opts.dbPath — control-plane DB path
 * @param {string|null} [opts.runId] — optional run-id filter
 * @param {boolean} [opts.apply=false] — mutate when true; dry-run preview when false
 * @param {number} [opts.nowMs] — injectable clock for deterministic timeout checks
 */
export function reconcile(opts) {
  const { reason, dbPath, runId = null, apply = false, nowMs = Date.now() } = opts || {};

  if (!reason || typeof reason !== 'string' || !reason.trim()) {
    throw new Error('reconcile: --reason "<text>" is required (non-empty string)');
  }
  if (!dbPath || typeof dbPath !== 'string') {
    throw new Error('reconcile: dbPath is required (no implicit default)');
  }

  const db = openDb(dbPath);
  const reasonPrefixed = `reconcile: ${reason}`;

  if (runId) {
    const runRow = db.prepare('SELECT id FROM runs WHERE id = ?').get(runId);
    if (!runRow) {
      throw new Error(`reconcile: run not found: ${runId}`);
    }
  }

  // ── A. Inspect orphaned rewind_journal entries ──
  const pendingJournals = db
    .prepare("SELECT * FROM rewind_journal WHERE state = 'intent_logged' ORDER BY id ASC")
    .all();

  const journal_entries = [];
  const healedRunIds = new Set();

  for (const row of pendingJournals) {
    let scopedRuns = [];
    try {
      const parsed = JSON.parse(row.scoped_runs || '[]');
      if (Array.isArray(parsed)) scopedRuns = parsed.filter((x) => typeof x === 'string');
    } catch {
      scopedRuns = [];
    }

    if (runId && !scopedRuns.includes(runId)) continue;

    const currentHead = readHeadSha(row.cwd);
    let action = 'manual_inspection_required';
    let targetState = 'intent_logged';
    const wavesToAbort = [];
    const agentsToAbort = [];

    if (currentHead && currentHead.toLowerCase() === String(row.target_sha).toLowerCase()) {
      action = 'heal_to_aborted_for_rewind';
      targetState = 'healed';

      if (scopedRuns.length > 0) {
        const runPh = scopedRuns.map(() => '?').join(',');
        const waveRows = db
          .prepare(
            `SELECT id, run_id, phase, wave_number, status FROM waves
             WHERE run_id IN (${runPh})
               AND status NOT IN (${[...WAVE_TERMINAL_STATUSES].map(() => '?').join(',')})`
          )
          .all(...scopedRuns, ...WAVE_TERMINAL_STATUSES);
        for (const w of waveRows) {
          wavesToAbort.push({
            wave_id: w.id,
            run_id: w.run_id,
            phase: w.phase,
            wave_number: w.wave_number,
            from_status: w.status,
            to_status: 'aborted_for_rewind',
            applied: false,
          });
        }

        const arRows = db
          .prepare(
            `SELECT ar.id, ar.wave_id, ar.status, ar.worktree_path, ar.worktree_branch, d.name AS domain_name
             FROM agent_runs ar
             JOIN domains d ON ar.domain_id = d.id
             JOIN waves w ON ar.wave_id = w.id
             WHERE w.run_id IN (${runPh})
               AND ar.status NOT IN (${[...AGENT_TERMINAL_STATUSES].map(() => '?').join(',')})`
          )
          .all(...scopedRuns, ...AGENT_TERMINAL_STATUSES);
        for (const a of arRows) {
          agentsToAbort.push({
            agent_run_id: a.id,
            wave_id: a.wave_id,
            domain: a.domain_name,
            from_status: a.status,
            to_status: 'aborted_for_rewind',
            worktree_path: a.worktree_path || null,
            worktree_branch: a.worktree_branch || null,
            applied: false,
          });
        }
        for (const rId of scopedRuns) healedRunIds.add(rId);
      }
    } else if (currentHead && currentHead.toLowerCase() === String(row.pre_head_sha).toLowerCase()) {
      action = 'abort_unexecuted_intent';
      targetState = 'aborted';
    }

    journal_entries.push({
      journal_id: row.id,
      target_tag: row.target_tag,
      target_sha: row.target_sha,
      pre_head_sha: row.pre_head_sha,
      current_head_sha: currentHead,
      cwd: row.cwd,
      scoped_runs: scopedRuns,
      original_reason: row.reason,
      action,
      target_state: targetState,
      waves: wavesToAbort,
      agent_runs: agentsToAbort,
      applied: false,
    });
  }

  // ── B. Inspect overdue in-flight agent_runs via canonical classifyTimeouts ──
  const activeRuns = runId
    ? db.prepare('SELECT id, timeout_policy_ms FROM runs WHERE id = ?').all(runId)
    : db.prepare("SELECT id, timeout_policy_ms FROM runs WHERE status NOT IN ('complete', 'aborted')").all();

  const expired_agents = [];
  for (const r of activeRuns) {
    // Runs being healed to aborted_for_rewind by an orphaned rewind journal
    // above will have their waves/agents aborted outright — do not double-transition.
    if (healedRunIds.has(r.id)) continue;

    const nonTerminalWaves = db
      .prepare(
        `SELECT id, wave_number, phase FROM waves
         WHERE run_id = ?
           AND status NOT IN (${[...WAVE_TERMINAL_STATUSES].map(() => '?').join(',')})`
      )
      .all(r.id, ...WAVE_TERMINAL_STATUSES);

    for (const w of nonTerminalWaves) {
      const { timedOut } = classifyTimeouts(db, w.id, r.timeout_policy_ms, nowMs);
      for (const od of timedOut) {
        expired_agents.push({
          run_id: r.id,
          wave_id: w.id,
          wave_number: w.wave_number,
          agent_run_id: od.agentRunId,
          domain: od.domain,
          from_status: od.status,
          to_status: 'timed_out',
          elapsed_ms: od.elapsedMs,
          timeout_policy_ms: r.timeout_policy_ms,
          applied: false,
        });
      }
    }
  }

  const actionableJournals = journal_entries.filter((j) => j.action !== 'manual_inspection_required');
  const hasMutations = actionableJournals.length > 0 || expired_agents.length > 0;

  if (apply && hasMutations) {
    const tx = db.transaction(() => {
      for (const j of actionableJournals) {
        if (j.action === 'heal_to_aborted_for_rewind') {
          for (const ar of j.agent_runs) {
            transitionAgent(db, ar.agent_run_id, 'aborted_for_rewind', reasonPrefixed, /* override */ true);
            ar.applied = true;
          }
          for (const w of j.waves) {
            transitionWave(db, w.wave_id, 'aborted_for_rewind', reasonPrefixed, /* override */ true);
            w.applied = true;
          }
          db.prepare(
            "UPDATE rewind_journal SET state = 'healed', completed_at = datetime('now') WHERE id = ?"
          ).run(j.journal_id);
          j.applied = true;
        } else if (j.action === 'abort_unexecuted_intent') {
          db.prepare(
            "UPDATE rewind_journal SET state = 'aborted', completed_at = datetime('now') WHERE id = ?"
          ).run(j.journal_id);
          j.applied = true;
        }
      }

      for (const exp of expired_agents) {
        transitionAgent(db, exp.agent_run_id, 'timed_out', reasonPrefixed, /* override */ false);
        exp.applied = true;
      }
    });

    tx.immediate();

    // Best-effort post-commit worktree cleanup for healed rewinds
    for (const j of actionableJournals) {
      if (j.action !== 'heal_to_aborted_for_rewind' || !j.applied) continue;
      for (const ar of j.agent_runs) {
        if (ar.applied && ar.worktree_path && j.cwd && existsSync(j.cwd)) {
          try {
            removeWorktree(j.cwd, ar.worktree_path, ar.worktree_branch);
          } catch {
            /* advisory cleanup */
          }
        }
      }
    }
  }

  return {
    dryRun: !apply,
    apply: Boolean(apply),
    runId,
    dbPath,
    reason,
    reasonRecorded: reasonPrefixed,
    journal_entries,
    expired_agents,
  };
}

/**
 * Plain-ASCII D-STRUCT-001 formatter for `swarm reconcile`.
 * Escapes all operator/repo strings via `escapeReasonForDisplay` / `escapePathForDisplay`.
 */
export function formatReconcile(report) {
  const mode = report.apply ? 'Reconcile (APPLIED)' : 'Reconcile (DRY-RUN)';
  const lines = [
    `${mode}${report.runId ? ` — run: ${escapeReasonForDisplay(report.runId)}` : ''}`,
    `  Orphaned rewind_journal intents: ${report.journal_entries.length}`,
    `  Overdue in-flight agent_runs:    ${report.expired_agents.length}`,
  ];

  if (report.apply) {
    lines.push(`  Reason recorded: "${escapeReasonForDisplay(report.reasonRecorded)}"`);
  } else {
    lines.push(`  Reason would be: "reconcile: ${escapeReasonForDisplay(report.reason)}"`);
  }

  if (report.journal_entries.length > 0) {
    lines.push('');
    lines.push('Rewind journal entries:');
    for (const j of report.journal_entries) {
      const tag = j.applied ? '[APPLIED]' : j.action === 'manual_inspection_required' ? '[MANUAL]' : '[would]';
      lines.push(
        `  ${tag} journal_id=${j.journal_id} tag=${escapeReasonForDisplay(j.target_tag)} ` +
          `action=${j.action} cwd=${escapePathForDisplay(j.cwd)} ` +
          `waves=${j.waves.length} agent_runs=${j.agent_runs.length}`
      );
    }
  }

  if (report.expired_agents.length > 0) {
    lines.push('');
    lines.push('Overdue in-flight agent runs:');
    for (const a of report.expired_agents) {
      const tag = a.applied ? '[APPLIED]' : '[would]';
      lines.push(
        `  ${tag} agent_run=${a.agent_run_id} (run=${escapeReasonForDisplay(a.run_id)}, ` +
          `wave=#${a.wave_number}, domain=${escapeReasonForDisplay(a.domain)}): ` +
          `${a.from_status} -> ${a.to_status} (${Math.round(a.elapsed_ms / 1000)}s > ${Math.round(a.timeout_policy_ms / 1000)}s)`
      );
    }
  }

  if (!report.apply) {
    lines.push('');
    lines.push('Dry-run only — re-run with --apply to execute reconciliation.');
  }

  return lines.join('\n') + '\n';
}
