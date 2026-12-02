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

/**
 * A ref git reads: a commit, a branch, a tag, HEAD~3, origin/main; never an
 * option. Every ref an asker passes is held to it before git sees it.
 */
export const REF_PATTERN = '^[A-Za-z0-9._/~^@{}][A-Za-z0-9._/~^@{}-]*$';
const REF = new RegExp(REF_PATTERN);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/;

/** Whether text has the shape of a ref git may be given. */
export function isRefShaped(text) {
  return typeof text === 'string' && text.length > 0 && text.length <= 200 && REF.test(text);
}

/**
 * Whether text is safe to pass as a pinned window start (`start..HEAD`) to
 * `git log`: a ref-shaped string or ISO-8601 date with no leading dash,
 * whitespace, control characters, or embedded `..` range syntax.
 */
export function isValidWindowStart(text) {
  // F-06ad92de: reject leading `-`, whitespace, control chars, and invalid ref/date strings before git log.
  if (typeof text !== 'string' || text.length === 0 || text.length > 200) return false;
  if (text.startsWith('-') || text.includes('..') || /[\s\x00-\x1f\x7f]/.test(text)) return false;
  return isRefShaped(text) || ISO_DATE.test(text);
}
