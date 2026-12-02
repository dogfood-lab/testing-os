/**
 * Shared git environment sanitization for production commands (F-639b9eb5) and
 * test git helpers (F-190d7e13). Stripping LOCATION_VARIABLES ensures every git
 * invocation operates on its explicit cwd rather than a parent repository or
 * worktree inherited through GIT_DIR / GIT_COMMON_DIR.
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

/** An environment without git's location variables, however Windows spells their case. */
export function withoutGitLocation(env = process.env) {
  const out = { ...env };
  for (const key of Object.keys(out)) {
    if (LOCATION_VARIABLES.includes(key.toUpperCase())) delete out[key];
  }
  return out;
}
