/**
 * Loaded before every test file in this repository (`node --test --import`,
 * named in each workspace's test script and in the root test:scripts), so
 * every git a test runs, and every process those tests start, inherits it.
 *
 * A commit or a merge ends by starting `git maintenance run --auto --detach`,
 * which repacks and prunes under .git moments later. In a test's temporary
 * repository that background work races the test's own cleanup (`ENOTEMPTY`
 * removing .git) and any assertion that .git was left as it was. Turning it
 * off here, through git's environment configuration, covers every repository
 * a test creates, however it creates it, without each test having to say so.
 * A process a test starts with an environment built from nothing does not
 * inherit it.
 */

import { createRequire, syncBuiltinESMExports } from 'node:module';

export const MAINTENANCE_OFF = Object.freeze([
  ['maintenance.auto', 'false'],
  ['gc.auto', '0'],
]);

/**
 * F-7cc970b8: git repository-location variables that override `cwd` and
 * redirect temporary-repo `git init` / `git config` calls into an inherited
 * repo or worktree `.git/config` (mirrors packages/atlas/sidecar/git.js).
 * Stripped case-insensitively on load and inside `withMaintenanceOff`; we
 * deliberately do NOT set `GIT_CEILING_DIRECTORIES` globally because tests
 * such as `protocol-atlas.test.mjs` legitimately run `git` against the real
 * repository root.
 */
export const LOCATION_VARIABLES = Object.freeze([
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_NAMESPACE',
]);

/**
 * Return a copy of `env` with git repository-location variables removed
 * (case-insensitive for Windows).
 *
 * @param {NodeJS.ProcessEnv} env
 * @returns {NodeJS.ProcessEnv}
 */
export function withoutGitLocation(env) {
  const out = { ...env };
  for (const key of Object.keys(out)) {
    if (LOCATION_VARIABLES.includes(key.toUpperCase())) delete out[key];
  }
  return out;
}

/**
 * The environment with git's background maintenance turned off and git
 * location variables stripped: each setting appended after the configuration
 * the environment already carries, and none added twice, so loading this
 * again in a child process changes nothing.
 *
 * @param {NodeJS.ProcessEnv} env
 * @returns {NodeJS.ProcessEnv}
 */
export function withMaintenanceOff(env) {
  const next = withoutGitLocation(env);
  const parsed = Number.parseInt(next.GIT_CONFIG_COUNT ?? '', 10);
  let count = Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
  const present = new Set();
  for (let i = 0; i < count; i += 1) present.add(`${next[`GIT_CONFIG_KEY_${i}`]}=${next[`GIT_CONFIG_VALUE_${i}`]}`);
  for (const [key, value] of MAINTENANCE_OFF) {
    if (present.has(`${key}=${value}`)) continue;
    next[`GIT_CONFIG_KEY_${count}`] = key;
    next[`GIT_CONFIG_VALUE_${count}`] = value;
    count += 1;
  }
  if (count > 0) next.GIT_CONFIG_COUNT = String(count);
  return next;
}

for (const key of Object.keys(process.env)) {
  if (LOCATION_VARIABLES.includes(key.toUpperCase())) delete process.env[key];
}

const quiet = withMaintenanceOff(process.env);
for (const [key, value] of Object.entries(quiet)) {
  if (process.env[key] !== value) process.env[key] = value;
}

/**
 * The variables GitHub Actions sets that change what a command under test
 * prints or writes: atlas check emits workflow commands when GITHUB_ACTIONS
 * is true and appends to the file GITHUB_STEP_SUMMARY names
 * (docs/atlas-buildup.spec.md, AM-6). A test that inherited them in CI would
 * see output it never sees on a laptop, and would write into this
 * repository's own step summary. A test that means to exercise them sets
 * them on the process it starts.
 */
export const ACTIONS_OUTPUT_VARIABLES = Object.freeze(['GITHUB_ACTIONS', 'GITHUB_STEP_SUMMARY']);

for (const key of ACTIONS_OUTPUT_VARIABLES) delete process.env[key];

/**
 * Ambient coordinator worktree-root override: if set in the operator's shell
 * while running `npm test` / `npm run verify`, parallel worktree tests with
 * short fixture runIds (`r1`, `r-commit`, etc.) would collide inside the live
 * external worktree root instead of each test's own `mkdtempSync` repo. Tests
 * exercising `SWARM_WORKTREE_ROOT` pass it explicitly in `env`.
 */
for (const key of Object.keys(process.env)) {
  if (key.toUpperCase() === 'SWARM_WORKTREE_ROOT') delete process.env[key];
}

/**
 * Windows NTFS handle-release window (`ReadDirectoryChangesW` IDE watchers /
 * Defender / exiting child processes): bare `rmSync(dir, { recursive: true, force: true })`
 * defaults to `maxRetries: 0` and transiently throws `EPERM` / `EBUSY` /
 * `ENOTEMPTY` when a test creates and tears down `__test_*` directories inside
 * the watched workspace. Patching `node:fs.rmSync` + `syncBuiltinESMExports()`
 * here covers every test file preloaded with `--import=.../git-test-env.mjs`.
 */
if (process.platform === 'win32') {
  const require = createRequire(import.meta.url);
  const cjsFs = require('node:fs');
  const origRmSync = cjsFs.rmSync;
  const waitBuf = new Int32Array(new SharedArrayBuffer(4));
  cjsFs.rmSync = function rmSyncWithWinRetry(targetPath, options) {
    if (!options || typeof options !== 'object' || !options.recursive) {
      return origRmSync.call(this, targetPath, options);
    }
    const merged = options.maxRetries === undefined
      ? { ...options, maxRetries: 10, retryDelay: 50 }
      : options;
    const maxAttempts = 8;
    for (let attempt = 1; ; attempt += 1) {
      try {
        return origRmSync.call(this, targetPath, merged);
      } catch (err) {
        const retryable = err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'ENOTEMPTY');
        if (!retryable || attempt >= maxAttempts) throw err;
        Atomics.wait(waitBuf, 0, 0, attempt * 35);
      }
    }
  };
  syncBuiltinESMExports();
}
