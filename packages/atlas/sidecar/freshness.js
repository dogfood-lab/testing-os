import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { escapesRoot, escapesRootAsync, storedBytes, textAttributes, textAttributesAsync } from '../core/text.js';
import { git, gitAsync, head, headAsync } from './git.js';

/**
 * Whether the files an answer names changed after the map it was read from:
 * committed since the map's commit (git diff --name-only <commit> HEAD),
 * uncommitted in the working tree or the index (git status), or both.
 *
 * A map is often made on a working tree and committed with the change it
 * describes, so a file git lists as changed since the map's commit may be
 * exactly what the map recorded. The map keeps each file's hash as git
 * stores it; a committed change whose bytes the map already holds is not a
 * change after the map.
 *
 * Every git command here only reads, with GIT_OPTIONAL_LOCKS=0 (sidecar/git.js):
 * a git status that refreshed .git/index would write the checkout it reads.
 */

function inAtlas(path) {
  return path === 'atlas' || path.startsWith('atlas/');
}

// F-62920ed2: escapesRoot now lives in ../core/text.js so freshness, check-change, and core share it.

// Keep Windows CreateProcess command lines well under the 32 KB limit;
// answers naming more distinct paths than this fall back to an unscoped scan.
const SCOPED_PATH_LIMIT = 128;
const SCOPED_CHAR_LIMIT = 8192;

function isCleanRelativePath(path) {
  if (typeof path !== 'string' || path.length === 0) return false;
  if (path.startsWith('/') || path.includes('\\') || path.includes('\0')) return false;
  const parts = path.split('/');
  return !parts.some((part) => part === '' || part === '.' || part === '..');
}

/**
 * Turns a list of repository-relative paths into git `:(literal)` pathspecs,
 * collapsing child paths covered by an ancestor directory. Returns:
 * - `{ empty: true, pathspecs: null }` when no paths need scanning,
 * - `{ empty: false, pathspecs: string[] }` when safe to pass after `--`,
 * - `{ empty: false, pathspecs: null }` when caller should fall back to unscoped.
 *
 * @param {string[] | null | undefined} paths
 * @param {{ excludeAtlas?: boolean, keepBoundaryFile?: boolean }} [options]
 */
export function scopePathspecs(paths, { excludeAtlas = true, keepBoundaryFile = false } = {}) {
  if (paths == null) return { empty: false, pathspecs: null };
  const normalized = [];
  for (const raw of paths) {
    if (typeof raw !== 'string') return { empty: false, pathspecs: null };
    const clean = raw.endsWith('/') ? raw.slice(0, -1) : raw;
    if (clean === '') continue;
    if (excludeAtlas && inAtlas(clean) && !(keepBoundaryFile && clean === 'atlas/boundaries.yaml')) continue;
    if (!isCleanRelativePath(clean)) return { empty: false, pathspecs: null };
    normalized.push(clean);
  }
  if (normalized.length === 0) return { empty: true, pathspecs: null };
  const sorted = [...new Set(normalized)].sort();
  const kept = [];
  const keptSet = new Set();
  let chars = 0;
  for (const path of sorted) {
    let covered = false;
    for (let slash = path.indexOf('/'); slash !== -1; slash = path.indexOf('/', slash + 1)) {
      if (keptSet.has(path.slice(0, slash))) {
        covered = true;
        break;
      }
    }
    if (covered) continue;
    kept.push(path);
    keptSet.add(path);
    chars += path.length + 12;
    if (kept.length > SCOPED_PATH_LIMIT || chars > SCOPED_CHAR_LIMIT) {
      return { empty: false, pathspecs: null };
    }
  }
  return { empty: false, pathspecs: kept.map((path) => `:(literal)${path}`) };
}

function parseDiffPaths(diff) {
  const committed = new Set();
  if (diff?.ok) for (const path of String(diff.stdout).split('\0')) if (path && !inAtlas(path)) committed.add(path);
  return committed;
}

function parseStatusPaths(root, status) {
  const uncommitted = new Map();
  if (status?.ok) {
    for (const entry of String(status.stdout).split('\0')) {
      if (entry.length < 4) continue;
      const path = entry.slice(3);
      if (!inAtlas(path) && !escapesRoot(root, path)) uncommitted.set(path, entry.slice(0, 2));
    }
  }
  return uncommitted;
}

async function parseStatusPathsAsync(root, status) {
  const uncommitted = new Map();
  if (!status?.ok) return uncommitted;
  const entries = [];
  for (const entry of String(status.stdout).split('\0')) {
    if (entry.length < 4) continue;
    const path = entry.slice(3);
    if (!inAtlas(path)) entries.push([path, entry.slice(0, 2)]);
  }
  if (entries.length === 0) return uncommitted;
  let baseReal;
  try {
    baseReal = await realpath(root);
  } catch {
    baseReal = resolve(root);
  }
  const escaped = await Promise.all(entries.map(([path]) => escapesRootAsync(root, path, baseReal)));
  for (let i = 0; i < entries.length; i += 1) {
    if (!escaped[i]) uncommitted.set(entries[i][0], entries[i][1]);
  }
  return uncommitted;
}

/**
 * @param {string} root
 * @param {string} commit the commit the map was made from
 * @returns {{ head: string|null, committed: Set<string>, uncommitted: Map<string, string> }}
 *   uncommitted maps a path to its two-letter git status (' M', 'A ', 'D ', '??')
 */
export function checkoutState(root, commit) {
  const at = head(root);
  const committed = at && at !== commit ? parseDiffPaths(git(root, ['diff', '--name-only', '-z', '--no-renames', commit, at, '--'])) : new Set();
  const uncommitted = parseStatusPaths(root, git(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames']));
  return { head: at, committed, uncommitted };
}

/**
 * Non-blocking counterpart to checkoutState(), running head and status in
 * parallel. When `paths` is given, scopes git status and git diff to those
 * paths (skipping both commands entirely when no non-atlas paths remain).
 */
export async function checkoutStateAsync(root, commit, { paths = null } = {}) {
  const scoped = scopePathspecs(paths, { excludeAtlas: true });
  if (scoped.empty) {
    return { head: await headAsync(root), committed: new Set(), uncommitted: new Map() };
  }
  const statusArgs = ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames', ...(scoped.pathspecs ? ['--', ...scoped.pathspecs] : [])];
  const [at, status] = await Promise.all([
    headAsync(root),
    gitAsync(root, statusArgs),
  ]);
  const diffArgs = ['diff', '--name-only', '-z', '--no-renames', commit, at, '--', ...(scoped.pathspecs ?? [])];
  const [committed, uncommitted] = await Promise.all([
    at && at !== commit ? gitAsync(root, diffArgs).then(parseDiffPaths) : Promise.resolve(new Set()),
    parseStatusPathsAsync(root, status),
  ]);
  return { head: at, committed, uncommitted };
}

/**
 * The same, for a map read at a ref: what changed after the map is judged
 * between the map's commit and the commit the ref names, and the working tree
 * is not compared, so nothing is uncommitted. Files are read at that commit.
 *
 * @param {string} root
 * @param {string} commit the commit the map was made from
 * @param {string} at the commit the ref names
 */
export function stateAt(root, commit, at) {
  const committed = at !== commit ? parseDiffPaths(git(root, ['diff', '--name-only', '-z', '--no-renames', commit, at, '--'])) : new Set();
  return { head: head(root), committed, uncommitted: new Map(), at };
}

/** Non-blocking counterpart to stateAt(), optionally scoped to `paths`. */
export async function stateAtAsync(root, commit, at, { paths = null } = {}) {
  const scoped = scopePathspecs(paths, { excludeAtlas: true });
  if (scoped.empty || at === commit) {
    return { head: await headAsync(root), committed: new Set(), uncommitted: new Map(), at };
  }
  const diffArgs = ['diff', '--name-only', '-z', '--no-renames', commit, at, '--', ...(scoped.pathspecs ?? [])];
  const [currentHead, diff] = await Promise.all([
    headAsync(root),
    gitAsync(root, diffArgs),
  ]);
  return { head: currentHead, committed: parseDiffPaths(diff), uncommitted: new Map(), at };
}

/** Every tracked file of a map with the hash it recorded. */
export function mapHashes(structure) {
  const out = new Map();
  for (const boundary of structure.boundaries ?? []) for (const file of boundary.files ?? []) out.set(file.path, file.hash);
  for (const file of [...(structure.unassigned ?? []), ...(structure.overlaps ?? [])]) out.set(file.path, file.hash);
  return out;
}

function readWorkingTreeBytes(root, path) {
  // F-90613bd2: never follow a symlink or junction outside the repository root.
  if (escapesRoot(root, path)) return null;
  if (existsSync(join(root, path))) {
    try {
      return readFileSync(join(root, path));
    } catch {
      return null;
    }
  }
  return null;
}

async function readWorkingTreeBytesAsync(root, path, baseReal = null) {
  // F-90613bd2: never follow a symlink or junction outside the repository root.
  if (await escapesRootAsync(root, path, baseReal)) return null;
  try {
    return await readFile(join(root, path));
  } catch {
    return null;
  }
}

function digestStored(bytes, path, attributes) {
  return bytes == null ? null : createHash('sha256').update(storedBytes(bytes, attributes.get(path))).digest('hex');
}

/**
 * A file's bytes hashed as the map hashes a file (as git stores it), read
 * from the working tree, or from HEAD when the working tree holds an edit on
 * top of it; null when there is no such file.
 */
function hashAt(root, path, attributes, rev) {
  let bytes = null;
  if (rev) {
    const shown = git(root, ['show', `${rev}:${path}`], { encoding: 'buffer' });
    if (shown.ok) bytes = shown.stdout;
  } else {
    bytes = readWorkingTreeBytes(root, path);
  }
  return digestStored(bytes, path, attributes);
}

async function hashAtAsync(root, path, attributesPromise, rev, baseReal = null) {
  let bytes = null;
  if (rev) {
    const shown = await gitAsync(root, ['show', `${rev}:${path}`], { encoding: 'buffer' });
    if (shown.ok) bytes = shown.stdout;
  } else {
    bytes = await readWorkingTreeBytesAsync(root, path, baseReal);
  }
  return digestStored(bytes, path, await attributesPromise);
}

/**
 * The paths among those given that changed after the map, in the order
 * given, each with whether the change is committed, uncommitted, or both.
 *
 * @param {string} root
 * @param {{ structure: object }} snapshot
 * @param {{ committed: Set<string>, uncommitted: Map<string, string> }} state from checkoutState
 * @param {string[]} paths
 * @returns {Array<{ path: string, committed: boolean, uncommitted: boolean }>}
 */
/**
 * Build a prefix index mapping every exact key and every parent directory
 * prefix of a key to the matching keys, in O(total depth) time so per-path
 * queries are O(1) instead of rescanning all keys linearly.
 */
function indexByPrefix(keys) {
  const index = new Map();
  const add = (prefix, key) => {
    let bucket = index.get(prefix);
    if (!bucket) {
      bucket = [];
      index.set(prefix, bucket);
    }
    bucket.push(key);
  };
  for (const key of keys) {
    add(key, key);
    let slash = key.indexOf('/');
    while (slash !== -1) {
      add(key.slice(0, slash), key);
      slash = key.indexOf('/', slash + 1);
    }
  }
  return index;
}

export function changedFiles(root, snapshot, state, paths) {
  const hashes = mapHashes(snapshot.structure);
  let cached = null;
  const attributes = () => {
    cached ??= textAttributes(root, [...hashes.keys()].filter((path) => path === '.gitattributes' || path.endsWith('/.gitattributes') || state.committed.has(path) || state.uncommitted.has(path)));
    return cached;
  };
  // Whether the map holds a file's bytes as they are in the working tree, or
  // at HEAD: a map made on a working tree, committed or refreshed, recorded
  // the edit it was made with, and that edit is no change after it.
  const held = new Map();
  const heldAt = (path, fromHead) => {
    // A map read at a ref is compared with the files at that ref alone.
    const rev = state.at ?? (fromHead ? 'HEAD' : null);
    const key = `${rev ?? 'tree'}\0${path}`;
    if (!held.has(key)) held.set(key, hashes.has(path) && hashAt(root, path, attributes(), rev) === hashes.get(path));
    return held.get(key);
  };
  // A directory changed when a file under it did.
  const uncommittedIndex = indexByPrefix(state.uncommitted.keys());
  const committedIndex = indexByPrefix(state.committed);
  const out = [];
  for (const path of [...new Set(paths)].filter((item) => !inAtlas(item))) {
    const dirty = (uncommittedIndex.get(path) ?? []).filter((key) => !heldAt(key, false));
    const since = (committedIndex.get(path) ?? []).filter((key) => !heldAt(key, state.uncommitted.has(key)));
    const uncommitted = dirty.length > 0;
    const committed = since.length > 0;
    if (committed || uncommitted) out.push({ path, committed, uncommitted });
  }
  return out;
}

/** Non-blocking counterpart to changedFiles(). */
export async function changedFilesAsync(root, snapshot, state, paths) {
  const hashes = mapHashes(snapshot.structure);
  let cached = null;
  const attributesAsync = () => {
    cached ??= textAttributesAsync(root, [...hashes.keys()].filter((path) => path === '.gitattributes' || path.endsWith('/.gitattributes') || state.committed.has(path) || state.uncommitted.has(path)));
    return cached;
  };
  let baseRealPromise = null;
  const getBaseReal = () => {
    baseRealPromise ??= realpath(root).catch(() => resolve(root));
    return baseRealPromise;
  };
  const held = new Map();
  const heldAtAsync = (path, fromHead) => {
    const rev = state.at ?? (fromHead ? 'HEAD' : null);
    const key = `${rev ?? 'tree'}\0${path}`;
    if (!held.has(key)) {
      held.set(key, !hashes.has(path)
        ? Promise.resolve(false)
        : (rev ? Promise.resolve(null) : getBaseReal())
          .then((baseReal) => hashAtAsync(root, path, attributesAsync(), rev, baseReal))
          .then((digest) => digest === hashes.get(path)));
    }
    return held.get(key);
  };
  const uncommittedIndex = indexByPrefix(state.uncommitted.keys());
  const committedIndex = indexByPrefix(state.committed);
  const uniquePaths = [...new Set(paths)].filter((item) => !inAtlas(item));
  const checks = uniquePaths.map((path) => ({
    path,
    dirtyKeys: uncommittedIndex.get(path) ?? [],
    sinceKeys: committedIndex.get(path) ?? [],
  }));
  const pending = [];
  for (const { dirtyKeys, sinceKeys } of checks) {
    for (const key of dirtyKeys) pending.push(heldAtAsync(key, false));
    for (const key of sinceKeys) pending.push(heldAtAsync(key, state.uncommitted.has(key)));
  }
  await Promise.all(pending);
  const out = [];
  for (const { path, dirtyKeys, sinceKeys } of checks) {
    let uncommitted = false;
    for (const key of dirtyKeys) {
      if (!(await heldAtAsync(key, false))) {
        uncommitted = true;
        break;
      }
    }
    let committed = false;
    for (const key of sinceKeys) {
      if (!(await heldAtAsync(key, state.uncommitted.has(key)))) {
        committed = true;
        break;
      }
    }
    if (committed || uncommitted) out.push({ path, committed, uncommitted });
  }
  return out;
}
