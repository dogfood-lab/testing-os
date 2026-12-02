/**
 * Shared test helper for git fixture setup: strips inherited repository
 * pointer and config environment variables so running a test directly outside
 * `npm test` (for example from a git hook where `GIT_DIR` is set) cannot
 * redirect `git config` into the parent repository's `.git/config`.
 *
 * Also pins git's background maintenance/gc off so temporary fixture repos do
 * not race `rmSync` teardown even when run without `--import=git-test-env.mjs`.
 */

const STRIPPED_GIT_ENV_KEYS = new Set([
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_COMMON_DIR',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_CONFIG',
  'GIT_CONFIG_PARAMETERS',
  'GIT_CONFIG_GLOBAL',
  'GIT_CONFIG_SYSTEM',
  'GIT_CONFIG_NOSYSTEM',
]);

/**
 * Return a sanitized copy of `baseEnv` safe for spawning `git` in temp fixtures.
 *
 * @param {NodeJS.ProcessEnv} [baseEnv]
 * @returns {NodeJS.ProcessEnv}
 */
export function cleanGitEnv(baseEnv = process.env) {
  const env = { ...baseEnv };
  for (const key of Object.keys(env)) {
    if (STRIPPED_GIT_ENV_KEYS.has(key) || key.startsWith('GIT_CONFIG_')) {
      delete env[key];
    }
  }
  env.GIT_CONFIG_COUNT = '2';
  env.GIT_CONFIG_KEY_0 = 'maintenance.auto';
  env.GIT_CONFIG_VALUE_0 = 'false';
  env.GIT_CONFIG_KEY_1 = 'gc.auto';
  env.GIT_CONFIG_VALUE_1 = '0';
  return env;
}
