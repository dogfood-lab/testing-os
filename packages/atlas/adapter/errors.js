/** Stable codes. The handbook is generated from this table; keep each value one sentence. */
export const ERRORS = {
  ATLAS_BOUNDARY_FILE_INVALID: 'The boundary file is not valid.',
  ATLAS_INIT_WOULD_OVERWRITE: 'Init will not overwrite a boundary file.',
  ATLAS_NO_BOUNDARY_FILE: 'There is no boundary file to map.',
  ATLAS_NOT_MAPPED: 'The structural artifact has not been written.',
  ATLAS_STATISTICS_UNDATED: 'A statistical section has no date.',
  ATLAS_STRUCTURE_DRIFT: 'The committed structural map does not match this tree.',
  ATLAS_OVERLAP: 'A file belongs to more than one boundary.',
  ATLAS_BOUNDARY_EMPTY: 'A boundary matches no files.',
  ATLAS_UNASSIGNED_NEW: 'A tracked file is unassigned and was not unassigned before.',
  ATLAS_FILE_MOVED: 'A tracked file changed boundary.',
  ATLAS_EXPLAIN_NO_MAP: 'There is no committed map to explain from.',
  ATLAS_EXPLAIN_UNKNOWN_PATH: 'The path is not in the committed map.',
  ATLAS_GAPS_NO_MAP: 'There is no committed map to answer from.',
  ATLAS_GAPS_UNKNOWN_PATH: 'The path is not in the committed map.',
  ATLAS_DIFF_NO_BASE: 'The base ref carries no map.',
  ATLAS_NOT_A_REPOSITORY: 'The directory is not in a git repository.',
  ATLAS_NO_COMMIT: 'The repository has no commit yet.',
  ATLAS_REF_UNKNOWN: 'The ref names no commit in this clone.',
  ATLAS_REF_MAP_FOREIGN: "The map at the ref names a commit that is not in the ref's history.",
  ATLAS_SIDECAR_NOT_A_REPOSITORY: 'The directory the sidecar answers for is not in a git repository.',
  ATLAS_SIDECAR_REPO_NOT_ALLOWED: 'The repository asked about is not one the sidecar was given when it started.',
  ATLAS_SIDECAR_REPO_AMBIGUOUS: 'More than one repository the sidecar answers for has the name asked about.',
  ATLAS_SIDECAR_REPOS_FILE: 'The --repos file does not name a list of repositories the sidecar can answer for.',
  ATLAS_SIDECAR_NO_MAP: 'The repository has no map.',
  ATLAS_SIDECAR_MAP_UNREADABLE: 'The map is not valid JSON.',
  ATLAS_SIDECAR_MAP_FORMAT: 'The map is not in a format this engine reads.',
  ATLAS_SIDECAR_MAP_FOREIGN: "The map names a commit that is not in this checkout's history.",
  ATLAS_SIDECAR_INVALID_ARGUMENTS: 'The tool was called with arguments it does not take.',
  ATLAS_SIDECAR_CACHE_INSIDE: 'The refresh cache would be inside the repository.',
  ATLAS_SIDECAR_REFRESH_FAILED: 'The refresh could not map the checkout.',
  ATLAS_SIDECAR_CURSOR_STALE: 'The cursor was given for another map than the one answering now.',
  ATLAS_SIDECAR_TOO_LARGE: 'The answer does not fit its size even with every list cut.',
  ATLAS_DOOR_TOOLCHAIN: 'A door pins a runtime version the tool it runs does not accept.',
  ATLAS_DOOR_LOCKFILE_PLATFORM: "A lockfile a door installs from holds no native binding for the job's platform.",
  ATLAS_DOOR_UNPARSED: 'A workflow file does not parse, so GitHub will not run it.',
  ATLAS_MAP_ENGINE_OLDER: 'The map was made by an older Atlas than the one running.',
  ATLAS_MAP_UNTRACKED: 'The working tree holds files git does not track, which the map leaves out.',
  ATLAS_MAP_UNASSIGNED_FOLDER: 'A top-level folder holds tracked files in no part, so check fails on each new file there.',
};

/**
 * A notice: the error shape without an exit line, since a notice does not
 * change the exit code (atlas check --strict makes any notice fail).
 */
export function formatNotice(code, details, whatToDo) {
  const lines = [`${code}  ${ERRORS[code]}`];
  lines.push(`  what changed:   ${details[0] ?? '(none listed)'}`);
  for (const extra of details.slice(1)) lines.push(`                  ${extra}`);
  lines.push(`  what to do:     ${whatToDo}`);
  return `${lines.join('\n')}\n`;
}

export function formatFailure(code, details, { exitCode = 1, whatToDo } = {}) {
  const sentence = ERRORS[code];
  // A map made before new files are staged leaves them out (AM-3).
  const action = whatToDo ?? 'stage any new files, run atlas map and commit atlas/; or revert the change';
  const lines = [`${code}  ${sentence}`];
  if (details.length > 0) {
    lines.push(`  what changed:   ${details[0]}`);
    for (const extra of details.slice(1)) lines.push(`                  ${extra}`);
  } else {
    lines.push('  what changed:   (none listed)');
  }
  lines.push(`  what to do:     ${action}`);
  lines.push(`exit ${exitCode}`);
  return `${lines.join('\n')}\n`;
}
