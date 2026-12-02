/**
 * `SWARM_VERIFY_STEP_TIMEOUT_MS` — an environment-variable override for the
 * per-step timeout, the same shape as `SWARM_VERIFY_MAX_BUFFER_BYTES`
 * (verify-runner-max-buffer-env-override.test.js).
 *
 * Earned 2026-09-05 on the armature run (swarm-1788481819-3690, wave 20): the
 * repo's suite grew past 5,600 tests and its full run took 384 s, so the 300 s
 * module default recorded receipt #291 as FAIL — "step `test` timed out after
 * 300000ms" — for a suite whose direct run had just passed 5684 / 64 / 0. No CLI
 * flag existed; the only remedy was a source edit. A process-wide env override
 * is the smallest fix that keeps the default and the per-step property intact.
 *
 * Pinned per this package's "actually honored, not just accepted" convention:
 *   1. the env override actually LOWERS the effective timeout execFileSync
 *      enforces (a real sleeping subprocess, not a mocked timeout object).
 *   2. step.timeoutMs still wins when BOTH are set — most-specific-wins.
 *   3. a malformed or non-positive env value degrades to the module default
 *      rather than crashing or producing a zero timeout.
 */

import { describe, it, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { runStep, runSteps } from './verify/runner.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = join(__dirname, '..', 'cli.js');
const CWD = tmpdir();
const ENV_VAR = 'SWARM_VERIFY_STEP_TIMEOUT_MS';
const SAFE_DB_DIR = mkdtempSync(join(tmpdir(), 'verify-timeout-safe-db-'));

after(() => {
  try { rmSync(SAFE_DB_DIR, { recursive: true, force: true }); } catch { /* Windows lock lag */ }
});

afterEach(() => {
  delete process.env[ENV_VAR];
});

/** A step that sleeps `ms` in a real `node` child process, then exits 0. */
function sleepingStep(name, ms, extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'verify-fixture-step-timeout-env-'));
  const sleepFile = join(dir, 'sleep.cjs').replace(/\\/g, '/');
  writeFileSync(sleepFile, `setTimeout(() => process.exit(0), ${ms});\n`, 'utf-8');
  return { name, cmd: 'node', args: [sleepFile], ...extra };
}

describe('runStep — SWARM_VERIFY_STEP_TIMEOUT_MS env override', () => {
  it('the env override LOWERS the effective timeout — actually enforced on a real sleeping subprocess', () => {
    process.env[ENV_VAR] = '400';
    const result = runStep(CWD, sleepingStep('test', 3000));

    assert.equal(result.timed_out, true, 'a 3 s sleep under a 400 ms override must time out');
    assert.match(result.reason, /timed out after 400ms/, 'the reported timeout must be the override, not the module default');
  });

  it('step.timeoutMs still WINS over the env var when both are set — most-specific-wins is unchanged', () => {
    process.env[ENV_VAR] = '400';
    const result = runStep(CWD, sleepingStep('test', 3000, { timeoutMs: 5000 }));

    assert.ok(!result.timed_out, 'the per-step 5 s timeout must govern, not the 400 ms env override');
    assert.equal(result.passed, true);
  });

  it('a malformed env value (non-numeric) degrades to the module default rather than crashing or timing out at once', () => {
    process.env[ENV_VAR] = 'not-a-number';
    const result = runStep(CWD, sleepingStep('test', 300));

    assert.ok(!result.timed_out, 'a malformed override must fall back to the 300 s default, under which a 300 ms sleep passes');
    assert.equal(result.passed, true);
  });

  it('a non-positive env value (0) degrades to the module default rather than producing a zero timeout', () => {
    process.env[ENV_VAR] = '0';
    const result = runStep(CWD, sleepingStep('test', 300));

    assert.ok(!result.timed_out);
    assert.equal(result.passed, true);
  });
});

function captureStderrLines(fn) {
  const prev = process.env.DOGFOOD_LOG_HUMAN;
  process.env.DOGFOOD_LOG_HUMAN = '0';
  const orig = console.error;
  const lines = [];
  console.error = (...a) => { lines.push(a.map(String).join(' ')); };
  let result;
  try { result = fn(); } finally {
    console.error = orig;
    if (prev === undefined) delete process.env.DOGFOOD_LOG_HUMAN;
    else process.env.DOGFOOD_LOG_HUMAN = prev;
  }
  return { result, lines };
}

function ndjsonEvents(lines) {
  const out = [];
  for (const ln of lines) {
    if (!ln.startsWith('{')) continue;
    try { const obj = JSON.parse(ln); if (obj && obj.stage) out.push(obj); } catch { /* */ }
  }
  return out;
}

describe('F-cc3f06a0 — timeout remediation, per-batch timeout warning dedup, and USAGE.verify docs', () => {
  /** @pins F-cc3f06a0 */
  it('timedOut reason preserves leading prefix and advises SWARM_VERIFY_STEP_TIMEOUT_MS and step.timeoutMs', () => {
    process.env[ENV_VAR] = '400';
    const step = sleepingStep('test', 3000);
    const stepRes = runStep(CWD, step);

    assert.equal(stepRes.timed_out, true);
    assert.match(stepRes.reason, /^step `test` timed out after 400ms/);
    assert.match(stepRes.reason, /SWARM_VERIFY_STEP_TIMEOUT_MS above 400/);
    assert.match(stepRes.reason, /before re-running `swarm verify`/);
    assert.match(stepRes.reason, /step\.timeoutMs for programmatic callers/);

    const batchRes = runSteps(CWD, [sleepingStep('test', 3000)]);
    assert.equal(batchRes.verdict, 'fail');
    assert.equal(batchRes.timed_out, true);
    assert.match(batchRes.reason, /^step `test` timed out after 400ms/);
    assert.match(batchRes.reason, /SWARM_VERIFY_STEP_TIMEOUT_MS above 400/);
  });

  it('runSteps() deduplicates malformed SWARM_VERIFY_STEP_TIMEOUT_MS warnings per invocation (not process-lifetime)', () => {
    const trivialStep = (name) => ({ name, cmd: 'node', args: ['-e', 'process.exitCode=0'] });
    const pipeline = [trivialStep('lint'), trivialStep('build'), trivialStep('test')];

    process.env[ENV_VAR] = 'bad-timeout-batch';
    const first = captureStderrLines(() => runSteps(CWD, pipeline));
    const firstEvents = ndjsonEvents(first.lines).filter((e) => e.stage === 'verify_step_timeout_env_malformed');
    assert.equal(first.result.steps.length, 3);
    assert.equal(firstEvents.length, 1, 'must warn once across a 3-step runSteps() batch');
    assert.equal(firstEvents[0].raw_value, 'bad-timeout-batch');

    // Second separate runSteps() call with the SAME malformed value must warn again.
    const second = captureStderrLines(() => runSteps(CWD, pipeline));
    const secondEvents = ndjsonEvents(second.lines).filter((e) => e.stage === 'verify_step_timeout_env_malformed');
    assert.equal(secondEvents.length, 1, 'persistent runSteps() callers must get one warning per batch, not one ever');

    // Bare runStep() keeps module-lifetime dedup by default.
    process.env[ENV_VAR] = 'bad-timeout-bare';
    const bare1 = captureStderrLines(() => runStep(CWD, trivialStep('solo-a')));
    const bare2 = captureStderrLines(() => runStep(CWD, trivialStep('solo-b')));
    assert.equal(ndjsonEvents(bare1.lines).filter((e) => e.stage === 'verify_step_timeout_env_malformed').length, 1);
    assert.equal(ndjsonEvents(bare2.lines).filter((e) => e.stage === 'verify_step_timeout_env_malformed').length, 0);
  });

  it('`swarm verify --help` documents both SWARM_VERIFY_STEP_TIMEOUT_MS and SWARM_VERIFY_MAX_BUFFER_BYTES', () => {
    const r = spawnSync(process.execPath, [CLI_PATH, 'verify', '--help'], {
      encoding: 'utf-8',
      cwd: __dirname,
      env: { ...process.env, SWARM_DB: join(SAFE_DB_DIR, 'control-plane.db') },
    });
    assert.equal(r.status, 0, `verify --help failed: ${r.stderr}`);
    assert.match(r.stdout, /Usage: swarm verify /);
    assert.match(r.stdout, /SWARM_VERIFY_STEP_TIMEOUT_MS/);
    assert.match(r.stdout, /SWARM_VERIFY_MAX_BUFFER_BYTES/);
  });
});
