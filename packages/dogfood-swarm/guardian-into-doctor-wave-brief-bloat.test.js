/**
 * guardian-into-doctor-wave-brief-bloat.test.js — the remaining half of the
 * guardian-into-doctor trajectory note (docs/housekeeping-ritual.md:25,31;
 * docs/dogfood-swarm-3.state-and-trajectory.md:98 — "env half shipped;
 * brief bloat remains"). `swarm doctor` gained three env health-checks under
 * F-2fa28353 (disk-free, control-plane-size, stranded-worktrees); this file
 * is the RED→GREEN proof for the eighth check the ritual's own step 1 named
 * as the thing doctor still did NOT cover: wave-brief bloat under
 * `swarms/<run-id>/`, with the ritual's documented 82 MB silent-accumulation
 * precedent (step 1) and its per-brief 750 KB floor (step 4, dispatch.js's
 * WAVE_BRIEF_SIZE_WARN_THRESHOLD_BYTES, never raised).
 *
 * Test invariants:
 *   1. No swarm-* run dirs yet (or none with any .md briefs) -> pass.
 *   2. Small briefs, comfortably under both floors -> pass.
 *   3. A single brief at/over the per-brief floor -> warn naming the exact
 *      file (run/wave/domain) and its exact byte size (formatBytes), hint
 *      names `swarm clean <run-id>`. Exit code stays 0.
 *   4. Total corpus at/over the corpus ceiling (every individual brief
 *      still under the per-brief floor) -> warn naming the corpus total.
 *      Exit code stays 0.
 *   5. A symlinked/junctioned brief or wave dir is lstat'd and ignored —
 *      never counted towards either total, never followed.
 *   6. Both ceilings are tunable via runDoctor opts without writing
 *      megabytes of real fixture files.
 *   7. The real CLI (`node cli.js doctor --format=json`) emits the
 *      `wave-brief-bloat` check in its structured JSON payload.
 */

import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, rmSync, writeFileSync, symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  runDoctor,
  WAVE_BRIEF_SIZE_WARN_THRESHOLD_BYTES,
  WAVE_BRIEF_CORPUS_WARN_BYTES,
} from './commands/doctor.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = join(__dirname, 'cli.js');

const cleanupPaths = [];
afterEach(() => {
  while (cleanupPaths.length) {
    const p = cleanupPaths.pop();
    try { rmSync(p, { recursive: true, force: true }); } catch { /* Windows lock lag */ }
  }
});

function freshScratch(prefix) {
  const tmp = mkdtempSync(join(tmpdir(), prefix));
  cleanupPaths.push(tmp);
  return tmp;
}

/**
 * Default layout so inferRepoPath + wave-brief-bloat both resolve to
 * tmp/swarms. Deliberately does NOT open a real control-plane.db — this
 * check is pure fs (never touches better-sqlite3), and checkSchemaVersion's
 * own "no control-plane.db yet" branch (doctor.js) never instantiates
 * Database() for a dbPath that does not exist on disk, so a bare path here
 * exercises runDoctor() in full without paying for a DB file this suite
 * does not need.
 */
function freshDbPath(prefix) {
  const tmp = freshScratch(prefix);
  const swarms = join(tmp, 'swarms');
  mkdirSync(swarms, { recursive: true });
  const dbPath = join(swarms, 'control-plane.db');
  return { tmp, dbPath, repoPath: tmp, cpDir: swarms };
}

/** Write `<cpDir>/<runName>/<waveName>/<domain>.md` with `size` bytes of content. */
function writeBrief(cpDir, runName, waveName, domain, size) {
  const waveDir = join(cpDir, runName, waveName);
  mkdirSync(waveDir, { recursive: true });
  const path = join(waveDir, `${domain}.md`);
  writeFileSync(path, Buffer.alloc(size, 'x'));
  return path;
}

describe('guardian-into-doctor — wave-brief-bloat (swarm doctor check 8)', () => {
  it('inventories wave-brief-bloat as the 8th check, right after stranded-worktrees', () => {
    const { dbPath, repoPath } = freshDbPath('brief-bloat-inventory-');
    const report = runDoctor({ dbPath, repoPath, listWorktrees: () => [] });
    const ids = report.checks.map((c) => c.id);
    assert.ok(ids.length >= 8, `expected at least 8 checks, got: ${JSON.stringify(ids)}`);
    assert.equal(ids[7], 'wave-brief-bloat');
    assert.equal(ids[6], 'stranded-worktrees');
  });

  it('PASSes when no swarm-* run dirs exist yet', () => {
    const { dbPath, repoPath } = freshDbPath('brief-bloat-none-');
    const report = runDoctor({ dbPath, repoPath, listWorktrees: () => [] });
    const check = report.checks.find((c) => c.id === 'wave-brief-bloat');
    assert.ok(check, 'wave-brief-bloat check must be present');
    assert.equal(check.status, 'pass', check.message);
    assert.match(check.message, /no wave-brief/i);
  });

  it('PASSes when a run dir exists but no wave dirs/briefs have been written yet', () => {
    const { dbPath, repoPath, cpDir } = freshDbPath('brief-bloat-emptyrun-');
    mkdirSync(join(cpDir, 'swarm-1700000000-aaaa'), { recursive: true });
    const report = runDoctor({ dbPath, repoPath, listWorktrees: () => [] });
    const check = report.checks.find((c) => c.id === 'wave-brief-bloat');
    assert.equal(check.status, 'pass', check.message);
  });

  it('PASSes with small briefs comfortably under both floors', () => {
    const { dbPath, repoPath, cpDir } = freshDbPath('brief-bloat-small-');
    writeBrief(cpDir, 'swarm-1700000000-aaaa', 'wave-1', 'backend', 2_000);
    writeBrief(cpDir, 'swarm-1700000000-aaaa', 'wave-1', 'frontend', 3_000);
    writeBrief(cpDir, 'swarm-1700000000-aaaa', 'wave-2', 'backend', 1_500);
    const report = runDoctor({ dbPath, repoPath, listWorktrees: () => [] });
    const check = report.checks.find((c) => c.id === 'wave-brief-bloat');
    assert.equal(check.status, 'pass', check.message);
    assert.match(check.message, /6\.50 KiB|6500 B|across 3 briefs/i);
    assert.equal(report.exitCode, 0);
  });

  it('WARNs when a single brief is at/over the per-brief floor, naming the exact file + size', () => {
    const { dbPath, repoPath, cpDir } = freshDbPath('brief-bloat-single-');
    const oversized = writeBrief(
      cpDir, 'swarm-1700000000-bbbb', 'wave-9', 'health-audit-a',
      WAVE_BRIEF_SIZE_WARN_THRESHOLD_BYTES, // exactly at the floor: >= triggers
    );
    writeBrief(cpDir, 'swarm-1700000000-bbbb', 'wave-9', 'tiny-domain', 500);
    const report = runDoctor({ dbPath, repoPath, listWorktrees: () => [] });
    const check = report.checks.find((c) => c.id === 'wave-brief-bloat');
    assert.equal(check.status, 'warn', check.message);
    assert.notEqual(check.status, 'fail', 'wave-brief-bloat is WARN-class, never hard FAIL');
    assert.match(check.message, /swarm-1700000000-bbbb/);
    assert.match(check.message, /wave-9/);
    assert.match(check.message, /health-audit-a\.md/);
    assert.match(check.message, /732\.4 KiB/i); // formatBytes(750_000) rendering
    assert.match(check.hint || '', /swarm clean <run-id>/);
    assert.match(check.hint || '', /diet wave briefs/);
    assert.equal(report.exitCode, 0, 'WARN must not gate the exit code');
    void oversized;
  });

  it('WARNs when the summed corpus is at/over the corpus ceiling even though every brief stays under the per-brief floor', () => {
    const { dbPath, repoPath, cpDir } = freshDbPath('brief-bloat-corpus-');
    // Five runs x two waves x two domains x ~1.1 MiB/file-ish — each file is
    // kept well under WAVE_BRIEF_SIZE_WARN_THRESHOLD_BYTES (750,000) while
    // the corpus crosses a tiny forced ceiling.
    const perFile = 400_000; // under the 750,000 per-brief floor
    let total = 0;
    for (let r = 0; r < 3; r++) {
      for (let w = 1; w <= 2; w++) {
        writeBrief(cpDir, `swarm-170000000${r}-cccc`, `wave-${w}`, 'domain-x', perFile);
        total += perFile;
      }
    }
    assert.ok(total < WAVE_BRIEF_CORPUS_WARN_BYTES, 'sanity: default corpus ceiling (20 MiB) must NOT trip here');
    const report = runDoctor({
      dbPath,
      repoPath,
      listWorktrees: () => [],
      waveBriefCorpusWarnBytes: total - 1, // force the corpus WARN with a tunable override
    });
    const check = report.checks.find((c) => c.id === 'wave-brief-bloat');
    assert.equal(check.status, 'warn', check.message);
    assert.match(check.message, /corpus/i);
    assert.match(check.message, /ceiling/i);
    assert.equal(report.exitCode, 0, 'WARN must not gate the exit code');
  });

  it('PASSes under the documented default ceilings for a realistic small corpus', () => {
    const { dbPath, repoPath, cpDir } = freshDbPath('brief-bloat-default-pass-');
    writeBrief(cpDir, 'swarm-1700000001-dddd', 'wave-1', 'backend', 50_000);
    writeBrief(cpDir, 'swarm-1700000001-dddd', 'wave-2', 'backend', 60_000);
    const report = runDoctor({
      dbPath,
      repoPath,
      listWorktrees: () => [],
      waveBriefSizeWarnBytes: WAVE_BRIEF_SIZE_WARN_THRESHOLD_BYTES,
      waveBriefCorpusWarnBytes: WAVE_BRIEF_CORPUS_WARN_BYTES,
    });
    const check = report.checks.find((c) => c.id === 'wave-brief-bloat');
    assert.equal(check.status, 'pass', check.message);
  });

  it('ignores a symlinked brief file safely — never counted, never followed', () => {
    const { dbPath, repoPath, cpDir } = freshDbPath('brief-bloat-symlink-file-');
    // A real oversized .md OUTSIDE the scanned tree...
    const outside = freshScratch('brief-bloat-symlink-target-');
    const realOversized = join(outside, 'real-brief.md');
    writeFileSync(realOversized, Buffer.alloc(WAVE_BRIEF_SIZE_WARN_THRESHOLD_BYTES + 1, 'y'));
    // ...linked INTO the scanned wave dir under a brief-like name.
    const waveDir = join(cpDir, 'swarm-1700000002-eeee', 'wave-3');
    mkdirSync(waveDir, { recursive: true });
    const linkPath = join(waveDir, 'linked-domain.md');
    try {
      symlinkSync(realOversized, linkPath, 'file');
    } catch (e) {
      // Some CI sandboxes deny file-symlink creation outright (EPERM) even
      // though this repo's own worktree-workspace-links.test.js assumes it
      // works for junctions; skip rather than false-fail on a platform quirk
      // unrelated to the check's own logic.
      if (e.code === 'EPERM' || e.code === 'ENOSYS') return;
      throw e;
    }
    // A real, small, non-symlinked brief alongside it — proves the dir IS
    // scanned, just not the symlink.
    writeBrief(cpDir, 'swarm-1700000002-eeee', 'wave-3', 'real-domain', 1_000);

    const report = runDoctor({ dbPath, repoPath, listWorktrees: () => [] });
    const check = report.checks.find((c) => c.id === 'wave-brief-bloat');
    assert.equal(check.status, 'pass', check.message);
    assert.doesNotMatch(check.message, /linked-domain/);
  });

  it('ignores a symlinked/junctioned wave directory safely — never traversed', () => {
    const { dbPath, repoPath, cpDir } = freshDbPath('brief-bloat-symlink-dir-');
    const outside = freshScratch('brief-bloat-symlink-dir-target-');
    writeFileSync(join(outside, 'huge.md'), Buffer.alloc(WAVE_BRIEF_SIZE_WARN_THRESHOLD_BYTES + 1, 'z'));

    const runDir = join(cpDir, 'swarm-1700000003-ffff');
    mkdirSync(runDir, { recursive: true });
    const linkedWaveDir = join(runDir, 'wave-1');
    // 'junction' works cross-platform without elevated privilege (Windows
    // directory junction; ignored/treated as a plain symlink on POSIX).
    symlinkSync(outside, linkedWaveDir, 'junction');

    const report = runDoctor({ dbPath, repoPath, listWorktrees: () => [] });
    const check = report.checks.find((c) => c.id === 'wave-brief-bloat');
    assert.equal(check.status, 'pass', check.message);
    assert.doesNotMatch(check.message, /huge/);
  });

  it('a symlinked swarm-* run dir itself is ignored safely', () => {
    const { dbPath, repoPath, cpDir } = freshDbPath('brief-bloat-symlink-run-');
    const outside = freshScratch('brief-bloat-symlink-run-target-');
    mkdirSync(join(outside, 'wave-1'), { recursive: true });
    writeFileSync(join(outside, 'wave-1', 'huge.md'), Buffer.alloc(WAVE_BRIEF_SIZE_WARN_THRESHOLD_BYTES + 1));

    const linkedRunDir = join(cpDir, 'swarm-1700000004-gggg');
    symlinkSync(outside, linkedRunDir, 'junction');

    const report = runDoctor({ dbPath, repoPath, listWorktrees: () => [] });
    const check = report.checks.find((c) => c.id === 'wave-brief-bloat');
    assert.equal(check.status, 'pass', check.message);
  });

  it('a WARN from wave-brief-bloat never sets exitCode non-zero even alongside other forced warns', () => {
    const { dbPath, repoPath, cpDir } = freshDbPath('brief-bloat-exit-');
    writeBrief(cpDir, 'swarm-1700000005-hhhh', 'wave-4', 'health-audit-b', WAVE_BRIEF_SIZE_WARN_THRESHOLD_BYTES + 1);
    const report = runDoctor({
      dbPath,
      repoPath,
      diskFreeWarnBytes: Number.MAX_SAFE_INTEGER,
      controlPlaneSizeWarnBytes: 1,
      listWorktrees: () => [],
    });
    const check = report.checks.find((c) => c.id === 'wave-brief-bloat');
    assert.equal(check.status, 'warn');
    assert.notEqual(check.status, 'fail');
    assert.equal(report.overallStatus, 'warn');
    assert.equal(report.exitCode, 0);
  });

  it('real CLI: `node cli.js doctor --format=json` emits wave-brief-bloat in the structured payload', () => {
    const { dbPath, cpDir } = freshDbPath('brief-bloat-cli-');
    writeBrief(cpDir, 'swarm-1700000006-iiii', 'wave-1', 'backend', 1_000);

    const r = spawnSync(process.execPath, [CLI_PATH, 'doctor', '--format=json'], {
      encoding: 'utf-8',
      cwd: __dirname,
      env: { ...process.env, SWARM_DB: dbPath, DOGFOOD_LOG_HUMAN: '0' },
    });
    assert.equal(r.status, 0, `stderr: ${r.stderr}\nstdout: ${r.stdout}`);

    let parsed;
    assert.doesNotThrow(() => { parsed = JSON.parse(r.stdout); }, `stdout was not pure JSON:\n${r.stdout.slice(0, 300)}`);
    const ids = parsed.checks.map((c) => c.id);
    assert.ok(ids.includes('wave-brief-bloat'), `wave-brief-bloat missing from CLI JSON output: ${JSON.stringify(ids)}`);
    const check = parsed.checks.find((c) => c.id === 'wave-brief-bloat');
    assert.equal(check.status, 'pass', check.message);
  });
});
