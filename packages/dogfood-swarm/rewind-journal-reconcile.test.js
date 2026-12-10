/**
 * rewind-journal-reconcile.test.js
 *
 * Regression & contract suite for:
 *   - Schema v11 `rewind_journal` table + migration
 *   - `swarm rewind --apply` 3-phase write-ahead journal (`BEGIN IMMEDIATE`
 *     pre-lock before `git reset --hard`, fault-injected mid-rewind `state_split`)
 *   - `swarm doctor` check #9 (`rewind-journal` — write-lock contention +
 *     orphaned `intent_logged` detection)
 *   - `swarm reconcile` (dry-run preview, `--apply` healing of split-state
 *     rewinds when HEAD == target_sha, safe abort when HEAD == pre_head_sha,
 *     reaping overdue `running` agents via `classifyTimeouts` to unblock
 *     `swarm redrive`, and CLI reason-escaping + `--format=json` contract).
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SCHEMA_VERSION } from './db/schema.js';
import { openDb, closeDb } from './db/connection.js';
import { rewind } from './commands/rewind.js';
import { reconcile, formatReconcile } from './commands/reconcile.js';
import { runDoctor } from './commands/doctor.js';
import { redrive } from './commands/redrive.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_JS = resolve(__dirname, 'cli.js');

const scratchDirs = [];
afterEach(() => {
  while (scratchDirs.length > 0) {
    const dir = scratchDirs.pop();
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* Windows handle release lag */
    }
  }
});

function initGitFixture(prefix) {
  const root = mkdtempSync(join(tmpdir(), prefix));
  scratchDirs.push(root);
  const repoDir = join(root, 'repo');
  const cpDir = join(root, 'swarms');
  mkdirSync(repoDir, { recursive: true });
  mkdirSync(cpDir, { recursive: true });
  const dbPath = join(cpDir, 'control-plane.db');

  const git = (...args) =>
    execFileSync('git', args, {
      cwd: repoDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();

  git('init');
  git('config', 'user.name', 'test');
  git('config', 'user.email', 'test@example.com');
  writeFileSync(join(repoDir, 'a.txt'), 'v1\n', 'utf-8');
  git('add', 'a.txt');
  git('commit', '-m', 'init');
  const saveSha = git('rev-parse', 'HEAD');
  git('tag', 'swarm-save-100');

  writeFileSync(join(repoDir, 'a.txt'), 'v2\n', 'utf-8');
  git('add', 'a.txt');
  git('commit', '-m', 'wave work');
  const headSha = git('rev-parse', 'HEAD');

  const db = openDb(dbPath);
  const runId = 'swarm-100-abcd';
  db.prepare(
    `INSERT INTO runs (id, repo, local_path, commit_sha, branch, save_point_tag, status, timeout_policy_ms)
     VALUES (?, 'acme/demo', ?, ?, 'main', 'swarm-save-100', 'health-audit-a', 60000)`
  ).run(runId, repoDir, saveSha);
  const domId = Number(
    db.prepare(
      `INSERT INTO domains (run_id, name, globs, ownership_class, frozen)
       VALUES (?, 'core', '["**"]', 'owned', 1)`
    ).run(runId).lastInsertRowid
  );
  const waveId = Number(
    db.prepare(
      `INSERT INTO waves (run_id, phase, wave_number, status)
       VALUES (?, 'health-audit-a', 1, 'dispatched')`
    ).run(runId).lastInsertRowid
  );
  const agentRunId = Number(
    db.prepare(
      `INSERT INTO agent_runs (wave_id, domain_id, status, started_at)
       VALUES (?, ?, 'running', '2026-12-10T00:00:00Z')`
    ).run(waveId, domId).lastInsertRowid
  );

  return { root, repoDir, dbPath, db, git, runId, domId, waveId, agentRunId, saveSha, headSha };
}

describe('Schema v11 rewind_journal + write-ahead rewind + swarm reconcile', () => {
  it('bumps SCHEMA_VERSION to 11 and creates rewind_journal on openDb()', () => {
    assert.equal(SCHEMA_VERSION, 11);
    const fx = initGitFixture('swarm-v11-schema-');
    const row = fx.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'rewind_journal'")
      .get();
    assert.ok(row, 'rewind_journal table must exist');
    closeDb(fx.dbPath);
  });

  it('rewind --apply writes a completed rewind_journal row on clean execution', () => {
    const fx = initGitFixture('swarm-rewind-clean-');
    const res = rewind({
      savePointTag: 'swarm-save-100',
      reason: 'wrong slice direction',
      cwd: fx.repoDir,
      dbPath: fx.dbPath,
      apply: true,
    });
    assert.equal(res.git_reset_done, true);
    assert.equal(res.db_transaction_done, true);
    assert.equal(res.state_split, false);
    assert.ok(Number.isInteger(res.journal_id) && res.journal_id > 0);

    const jRow = fx.db.prepare('SELECT * FROM rewind_journal WHERE id = ?').get(res.journal_id);
    assert.equal(jRow.state, 'completed');
    assert.equal(jRow.target_sha, fx.saveSha);
    assert.equal(jRow.pre_head_sha, fx.headSha);
    assert.ok(jRow.completed_at);
    closeDb(fx.dbPath);
  });

  it('rewind --apply aborts in Phase 1 BEFORE git reset --hard when SQLite is write-locked', () => {
    const fx = initGitFixture('swarm-rewind-prelock-');
    // Lower busy_timeout on the cached handle so contention fails fast in the test,
    // and hold an active BEGIN IMMEDIATE write lock on a second connection.
    fx.db.pragma('busy_timeout = 50');
    const blocker = new Database(fx.dbPath);
    blocker.exec('BEGIN IMMEDIATE');
    try {
      assert.throws(
        () =>
          rewind({
            savePointTag: 'swarm-save-100',
            reason: 'should fail before git reset',
            cwd: fx.repoDir,
            dbPath: fx.dbPath,
            apply: true,
          }),
        /SQLITE_BUSY|database is locked/i
      );
      // Git working tree MUST NOT have been reset!
      assert.equal(fx.git('rev-parse', 'HEAD'), fx.headSha, 'HEAD must stay untouched when pre-lock fails');
    } finally {
      try { blocker.exec('ROLLBACK'); } catch { /* */ }
      blocker.close();
      closeDb(fx.dbPath);
    }
  });

  it('heals a simulated mid-rewind state_split via swarm reconcile --apply and surfaces it in swarm doctor', () => {
    const fx = initGitFixture('swarm-rewind-split-');
    assert.throws(
      () =>
        rewind({
          savePointTag: 'swarm-save-100',
          reason: 'mid-rewind fault',
          cwd: fx.repoDir,
          dbPath: fx.dbPath,
          apply: true,
          _afterGitReset: () => {
            const err = new Error('database is locked');
            err.code = 'SQLITE_BUSY';
            throw err;
          },
        }),
      /STATE SPLIT/
    );

    // Git moved to saveSha, wave & agent are still active, journal row is intent_logged
    assert.equal(fx.git('rev-parse', 'HEAD'), fx.saveSha);
    assert.equal(fx.db.prepare('SELECT status FROM waves WHERE id = ?').get(fx.waveId).status, 'dispatched');
    const jBefore = fx.db.prepare("SELECT * FROM rewind_journal WHERE state = 'intent_logged'").all();
    assert.equal(jBefore.length, 1);

    // swarm doctor surfaces the orphaned intent_logged journal as WARN
    const docWarn = runDoctor({ dbPath: fx.dbPath, repoPath: fx.repoDir, listWorktrees: () => [] });
    const rjCheck = docWarn.checks.find((c) => c.id === 'rewind-journal');
    assert.ok(rjCheck, 'rewind-journal check must exist in swarm doctor');
    assert.equal(rjCheck.status, 'warn');
    assert.match(rjCheck.hint || '', /swarm reconcile/);

    // Dry-run reconcile previews without mutating
    const dry = reconcile({
      reason: 'heal interrupted rewind',
      dbPath: fx.dbPath,
      apply: false,
    });
    assert.equal(dry.dryRun, true);
    assert.equal(dry.journal_entries.length, 1);
    assert.equal(dry.journal_entries[0].action, 'heal_to_aborted_for_rewind');
    assert.equal(fx.db.prepare('SELECT status FROM waves WHERE id = ?').get(fx.waveId).status, 'dispatched');

    // Apply reconcile heals wave + agent via canonical transitions and marks journal healed
    const applied = reconcile({
      reason: 'heal interrupted rewind',
      dbPath: fx.dbPath,
      apply: true,
    });
    assert.equal(applied.apply, true);
    assert.equal(fx.db.prepare('SELECT status FROM waves WHERE id = ?').get(fx.waveId).status, 'aborted_for_rewind');
    assert.equal(fx.db.prepare('SELECT status FROM agent_runs WHERE id = ?').get(fx.agentRunId).status, 'aborted_for_rewind');
    const waveEv = fx.db
      .prepare("SELECT reason FROM wave_state_events WHERE wave_id = ? AND to_status = 'aborted_for_rewind'")
      .get(fx.waveId);
    assert.equal(waveEv.reason, 'reconcile: heal interrupted rewind');
    const jAfter = fx.db.prepare('SELECT state FROM rewind_journal WHERE id = ?').get(jBefore[0].id);
    assert.equal(jAfter.state, 'healed');

    // swarm doctor now passes rewind-journal
    const docPass = runDoctor({ dbPath: fx.dbPath, repoPath: fx.repoDir, listWorktrees: () => [] });
    assert.equal(docPass.checks.find((c) => c.id === 'rewind-journal').status, 'pass');
    closeDb(fx.dbPath);
  });

  it('reconcile marks an orphaned intent_logged journal aborted without mutating active waves when HEAD still equals pre_head_sha', () => {
    const fx = initGitFixture('swarm-reconcile-preroll-');
    fx.db
      .prepare(
        `INSERT INTO rewind_journal (target_tag, target_sha, pre_head_sha, cwd, scoped_runs, reason, state)
         VALUES ('swarm-save-100', ?, ?, ?, ?, 'crashed before git reset', 'intent_logged')`
      )
      .run(fx.saveSha, fx.headSha, fx.repoDir, JSON.stringify([fx.runId]));

    const res = reconcile({
      reason: 'clear pre-reset crash intent',
      dbPath: fx.dbPath,
      nowMs: Date.parse('2026-12-10T00:00:10Z'),
      apply: true,
    });
    assert.equal(res.journal_entries[0].action, 'abort_unexecuted_intent');
    assert.equal(fx.db.prepare('SELECT status FROM waves WHERE id = ?').get(fx.waveId).status, 'dispatched');
    assert.equal(fx.db.prepare('SELECT status FROM agent_runs WHERE id = ?').get(fx.agentRunId).status, 'running');
    assert.equal(fx.db.prepare('SELECT state FROM rewind_journal').get().state, 'aborted');
    closeDb(fx.dbPath);
  });

  it('reconcile reaps overdue running agents to timed_out via classifyTimeouts while preserving completed receipts for swarm redrive', () => {
    const fx = initGitFixture('swarm-reconcile-timeout-');
    const dom2 = Number(
      fx.db
        .prepare(
          `INSERT INTO domains (run_id, name, globs, ownership_class, frozen)
           VALUES (?, 'docs', '["docs/**"]', 'owned', 1)`
        )
        .run(fx.runId).lastInsertRowid
    );
    const completeId = Number(
      fx.db
        .prepare(
          `INSERT INTO agent_runs (wave_id, domain_id, status, output_path, started_at, completed_at)
           VALUES (?, ?, 'complete', 'swarms/out.json', '2026-12-10T00:00:00Z', '2026-12-10T00:00:10Z')`
        )
        .run(fx.waveId, dom2).lastInsertRowid
    );

    const nowAfterTimeout = Date.parse('2026-12-10T00:05:00Z'); // 5 min > 60s policy
    const rec = reconcile({
      reason: 'reap stuck running agent',
      dbPath: fx.dbPath,
      runId: fx.runId,
      nowMs: nowAfterTimeout,
      apply: true,
    });
    assert.equal(rec.expired_agents.length, 1);
    assert.equal(rec.expired_agents[0].agent_run_id, fx.agentRunId);
    assert.equal(fx.db.prepare('SELECT status FROM agent_runs WHERE id = ?').get(fx.agentRunId).status, 'timed_out');
    assert.equal(fx.db.prepare('SELECT status FROM agent_runs WHERE id = ?').get(completeId).status, 'complete');

    // Now swarm redrive succeeds cleanly on the wave!
    const rd = redrive({
      waveId: fx.waveId,
      reason: 'resume after timeout reap',
      dbPath: fx.dbPath,
      apply: true,
    });
    assert.equal(rd.db_transaction_done, true);
    assert.equal(rd.receipt_byte_identity_verified, true);
    assert.equal(fx.db.prepare('SELECT status FROM agent_runs WHERE id = ?').get(fx.agentRunId).status, 'dispatched');
    closeDb(fx.dbPath);
  });

  it('CLI `swarm reconcile` enforces --reason, escapes control chars in text output, and supports --format=json and --help', () => {
    const fx = initGitFixture('swarm-reconcile-cli-');
    closeDb(fx.dbPath);

    const helpOut = execFileSync(process.execPath, [CLI_JS, 'reconcile', '--help'], {
      env: { ...process.env, SWARM_DB: fx.dbPath },
      encoding: 'utf-8',
    });
    assert.match(helpOut, /Usage: swarm reconcile/);

    const textOut = execFileSync(
      process.execPath,
      [CLI_JS, 'reconcile', '--reason', 'line1\nforged-row'],
      {
        env: { ...process.env, SWARM_DB: fx.dbPath },
        encoding: 'utf-8',
      }
    );
    assert.doesNotMatch(textOut, /\nforged-row/, 'newline in --reason must be escaped in text output');

    const jsonOut = execFileSync(
      process.execPath,
      [CLI_JS, 'reconcile', '--reason', 'audit check', '--format=json'],
      {
        env: { ...process.env, SWARM_DB: fx.dbPath },
        encoding: 'utf-8',
      }
    );
    const parsed = JSON.parse(jsonOut);
    assert.equal(parsed.dryRun, true);
    assert.ok(Array.isArray(parsed.journal_entries));
    assert.ok(Array.isArray(parsed.expired_agents));
  });
});
