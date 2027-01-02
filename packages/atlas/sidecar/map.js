import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { access, lstat, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pageFacts } from '../adapter/page.js';
import {
  blobAt,
  blobAtAsync,
  commitOf,
  commitOfAsync,
  distanceFromHead,
  distanceFromHeadAsync,
  filesAt,
  filesAtAsync,
  head,
  headAsync,
  inHistory,
  inHistoryAsync,
  isShallow,
  isShallowAsync,
  upstreamOf,
  upstreamOfAsync,
  upstreamsOf,
  upstreamsOfAsync,
} from './git.js';

/**
 * The map an answer is read from, checked before any answer is given: each
 * map file that is there parses, the structure has the shape this engine
 * reads, and the commit it was made from is in the history it is read from
 * (this checkout's for atlas/ on disk, the ref's for a map read at a ref). A
 * map that fails any of these halts the answer with the reason; the sidecar
 * never answers from a map it cannot vouch for.
 *
 * A snapshot is read once and kept whole: every answer uses one snapshot,
 * and a refresh replaces the snapshot, never the files under an answer.
 */

const FILES = ['structure.json', 'statistics.json', 'page.json'];

/** What an answer from a tree exported without its history says of itself. */
export const EXPORTED = 'an exported tree: history and freshness not checked';
const COMMIT = /^[0-9a-f]{40}$/;

// Bounded LRU cache of validated snapshots keyed by resolved map directory.
const SNAPSHOT_CACHE_MAX = 32;
const snapshotCache = new Map();

function cacheGet(key) {
  const entry = snapshotCache.get(key);
  if (!entry) return null;
  snapshotCache.delete(key);
  snapshotCache.set(key, entry);
  return entry;
}

function cacheSet(key, entry) {
  snapshotCache.delete(key);
  snapshotCache.set(key, entry);
  while (snapshotCache.size > SNAPSHOT_CACHE_MAX) {
    snapshotCache.delete(snapshotCache.keys().next().value);
  }
}

// BigInt stats preserve nanosecond mtime/ctime precision so rapid back-to-back
// writes within the same millisecond still produce distinct stamps.
function statToken(path) {
  try {
    const st = lstatSync(path, { bigint: true });
    return `1:${st.isSymbolicLink() ? 1 : 0}:${st.isDirectory() ? 1 : 0}:${st.dev}:${st.ino}:${st.size}:${st.mtimeNs}:${st.ctimeNs}`;
  } catch (err) {
    return `0:${err?.code ?? 'ERR'}`;
  }
}

function dirStamp(dir) {
  return [statToken(dir), ...FILES.map((file) => statToken(join(dir, file)))].join('|');
}

async function statTokenAsync(path) {
  try {
    const st = await lstat(path, { bigint: true });
    return `1:${st.isSymbolicLink() ? 1 : 0}:${st.isDirectory() ? 1 : 0}:${st.dev}:${st.ino}:${st.size}:${st.mtimeNs}:${st.ctimeNs}`;
  } catch (err) {
    return `0:${err?.code ?? 'ERR'}`;
  }
}

async function dirStampAsync(dir) {
  const tokens = await Promise.all([statTokenAsync(dir), ...FILES.map((file) => statTokenAsync(join(dir, file)))]);
  return tokens.join('|');
}

function readPackedRef(commonDir, ref) {
  try {
    const text = readFileSync(join(commonDir, 'packed-refs'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      if (line.length > 41 && line[40] === ' ' && line.slice(41) === ref && COMMIT.test(line.slice(0, 40))) {
        return line.slice(0, 40);
      }
    }
  } catch {
    // No packed-refs file or unreadable; caller falls back to git.
  }
  return null;
}

// Reads HEAD and shallow-file metadata directly from .git to avoid spawning git
// on warm cache hits; falls back to git rev-parse for non-standard layouts.
function gitHeadState(root) {
  try {
    const dotGit = join(root, '.git');
    const st = lstatSync(dotGit);
    let gitDir = null;
    if (st.isDirectory()) {
      gitDir = dotGit;
    } else if (st.isFile()) {
      const match = /^gitdir:\s*(.+)$/m.exec(readFileSync(dotGit, 'utf8'));
      if (match) gitDir = resolve(root, match[1].trim());
    }
    if (!gitDir) return { head: head(root), shallow: null };

    let commonDir = gitDir;
    const commonFile = join(gitDir, 'commondir');
    if (existsSync(commonFile)) {
      const rel = readFileSync(commonFile, 'utf8').trim();
      if (rel) commonDir = resolve(gitDir, rel);
    }

    const shallow = statToken(join(commonDir, 'shallow'));
    const headText = readFileSync(join(gitDir, 'HEAD'), 'utf8').trim();
    if (COMMIT.test(headText)) return { head: headText, shallow };
    if (headText.startsWith('ref: ')) {
      const ref = headText.slice(5).trim();
      if (ref.startsWith('refs/') && !ref.includes('..') && !ref.includes('\0')) {
        for (const base of commonDir === gitDir ? [gitDir] : [gitDir, commonDir]) {
          const refPath = join(base, ref);
          if (existsSync(refPath)) {
            const sha = readFileSync(refPath, 'utf8').trim();
            if (COMMIT.test(sha)) return { head: sha, shallow };
          }
        }
        const packed = readPackedRef(commonDir, ref);
        if (packed) return { head: packed, shallow };
      }
    }
    return { head: head(root), shallow };
  } catch {
    return { head: head(root), shallow: null };
  }
}

async function readPackedRefAsync(commonDir, ref) {
  try {
    const text = await readFile(join(commonDir, 'packed-refs'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      if (line.length > 41 && line[40] === ' ' && line.slice(41) === ref && COMMIT.test(line.slice(0, 40))) {
        return line.slice(0, 40);
      }
    }
  } catch {
    // No packed-refs file or unreadable; caller falls back to git.
  }
  return null;
}

async function gitHeadStateAsync(root) {
  try {
    const dotGit = join(root, '.git');
    const st = await lstat(dotGit);
    let gitDir = null;
    if (st.isDirectory()) {
      gitDir = dotGit;
    } else if (st.isFile()) {
      const match = /^gitdir:\s*(.+)$/m.exec(await readFile(dotGit, 'utf8'));
      if (match) gitDir = resolve(root, match[1].trim());
    }
    if (!gitDir) return { head: await headAsync(root), shallow: null };

    let commonDir = gitDir;
    try {
      const rel = (await readFile(join(gitDir, 'commondir'), 'utf8')).trim();
      if (rel) commonDir = resolve(gitDir, rel);
    } catch {
      // No commondir file; commonDir stays gitDir.
    }

    const [shallow, headRaw] = await Promise.all([
      statTokenAsync(join(commonDir, 'shallow')),
      readFile(join(gitDir, 'HEAD'), 'utf8'),
    ]);
    const headText = headRaw.trim();
    if (COMMIT.test(headText)) return { head: headText, shallow };
    if (headText.startsWith('ref: ')) {
      const ref = headText.slice(5).trim();
      if (ref.startsWith('refs/') && !ref.includes('..') && !ref.includes('\0')) {
        for (const base of commonDir === gitDir ? [gitDir] : [gitDir, commonDir]) {
          try {
            const sha = (await readFile(join(base, ref), 'utf8')).trim();
            if (COMMIT.test(sha)) return { head: sha, shallow };
          } catch {
            // Loose ref not present under base.
          }
        }
        const packed = await readPackedRefAsync(commonDir, ref);
        if (packed) return { head: packed, shallow };
      }
    }
    return { head: await headAsync(root), shallow };
  } catch {
    return { head: await headAsync(root), shallow: null };
  }
}

function parsed(text) {
  if (text == null) return { absent: true };
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { invalid: true };
  }
}

function readJson(path) {
  return parsed(existsSync(path) ? readFileSync(path, 'utf8') : null);
}

async function readJsonAsync(path) {
  try {
    return parsed(await readFile(path, 'utf8'));
  } catch (err) {
    if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') return parsed(null);
    throw err;
  }
}

// Whether path is itself a symbolic link (a junction, on Windows): checked
// with lstat, which never follows it, before a map file or the atlas/
// directory holding it is read. Absent is not linked; it is absent.
function isLink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

function isObject(value) {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * What is wrong with a structure's shape, or null when this engine reads it.
 * Only what every answer leans on is required; a field an older engine did
 * not write is read as absent, not as a broken map.
 */
export function formatProblem(structure) {
  if (!isObject(structure)) return 'structure.json is not an object';
  for (const field of ['boundaries', 'edges', 'doors', 'landings']) {
    if (!Array.isArray(structure[field])) return `structure.json has no ${field} list`;
  }
  if (!isObject(structure.generatedFrom) || !COMMIT.test(String(structure.generatedFrom.commit ?? ''))) {
    return 'structure.json names no commit it was made from';
  }
  for (const boundary of structure.boundaries) {
    if (!isObject(boundary) || typeof boundary.name !== 'string' || !Array.isArray(boundary.files)) return 'a part in structure.json has no name or no file list';
  }
  if (structure.engine != null && typeof structure.engine !== 'string') return 'structure.json names its engine in a form this engine does not read';
  return null;
}

/**
 * The map files as read, checked for what every answer leans on; the history
 * check is the caller's, since where a map was read from decides whose
 * history must hold its commit.
 *
 * @param {Record<string, { absent?: true, invalid?: true, value?: unknown }>} read each map file by name
 * @param {{ id: string, label: string }} identity
 * @param {{ noMap: string }} advice what to do when there is no structure
 */
function checked(read, identity, advice) {
  for (const file of FILES) {
    if (read[file].invalid) {
      return { ok: false, error: { code: 'ATLAS_SIDECAR_MAP_UNREADABLE', details: [`${identity.label}: ${file} is not valid JSON`], whatToDo: 'run atlas map and commit atlas/' } };
    }
  }
  if (read['structure.json'].absent) {
    return { ok: false, error: { code: 'ATLAS_SIDECAR_NO_MAP', details: [`${identity.label}: structure.json is absent`], whatToDo: advice.noMap } };
  }
  const structure = read['structure.json'].value;
  const problem = formatProblem(structure);
  if (problem) {
    return { ok: false, error: { code: 'ATLAS_SIDECAR_MAP_FORMAT', details: [`${identity.label}: ${problem}`], whatToDo: 'run atlas map with this engine and commit atlas/' } };
  }
  return { ok: true, structure };
}

function snapshotOf(read, identity, structure, extra = {}) {
  const statistics = read['statistics.json'].value ?? null;
  const page = read['page.json'].value ?? null;
  const generatedAt = String(page?.generatedAt ?? statistics?.generatedAt ?? '');
  let ctx = null;
  return Object.freeze({
    id: identity.id,
    label: identity.label,
    structure,
    statistics: statistics ?? {},
    page,
    commit: structure.generatedFrom.commit,
    date: generatedAt.slice(0, 10),
    engine: typeof structure.engine === 'string' ? structure.engine : null,
    ...extra,
    // The page's reading of the artifacts, made on first use and kept with
    // the snapshot it was made from.
    get ctx() {
      ctx ??= pageFacts({ structure, statistics: statistics ?? {} });
      return ctx;
    },
  });
}

function foreignErrorFrom(identity, commit, shallow) {
  return {
    ok: false,
    error: {
      code: 'ATLAS_SIDECAR_MAP_FOREIGN',
      details: [shallow
        ? `${identity.label} was made from ${commit.slice(0, 7)}, which this shallow clone does not hold`
        : `${identity.label} was made from ${commit.slice(0, 7)}, which is not in this checkout's history`],
      whatToDo: shallow ? 'fetch the history (git fetch --unshallow), or run atlas map and commit atlas/' : 'run atlas map and commit atlas/',
    },
  };
}

function foreignError(root, identity, commit) {
  return foreignErrorFrom(identity, commit, isShallow(root));
}

async function foreignErrorAsync(root, identity, commit) {
  return foreignErrorFrom(identity, commit, await isShallowAsync(root));
}

/**
 * Reads and checks a map held in a directory: atlas/ in the checkout, or a
 * refresh's snapshot in the cache.
 *
 * @param {string} root the repository root, for the history check
 * @param {string} dir the directory holding the map files
 * @param {{ id: string, label: string }} identity how answers name this snapshot
 * @returns {{ ok: true, snapshot: object } | { ok: false, error: { code: string, details: string[], whatToDo: string } }}
 */
export function readSnapshot(root, dir, identity) {
  const key = `snapshot\0${resolve(root)}\0${resolve(dir)}\0${identity.id}\0${identity.label}`;
  const stamp = dirStamp(dir);
  const gitState = gitHeadState(root);
  const cached = cacheGet(key);
  if (cached && cached.stamp === stamp) {
    if (cached.head !== null && cached.shallow !== null && cached.head === gitState.head && cached.shallow === gitState.shallow) {
      return { ok: true, snapshot: cached.snapshot };
    }
    if (!inHistory(root, cached.snapshot.commit)) {
      snapshotCache.delete(key);
      return foreignError(root, identity, cached.snapshot.commit);
    }
    cached.head = gitState.head;
    cached.shallow = gitState.shallow;
    return { ok: true, snapshot: cached.snapshot };
  }
  snapshotCache.delete(key);
  const read = Object.fromEntries(FILES.map((file) => [file, readJson(join(dir, file))]));
  const map = checked(read, identity, { noMap: 'run atlas init, then atlas map, and commit atlas/' });
  if (!map.ok) return map;
  const commit = map.structure.generatedFrom.commit;
  if (!inHistory(root, commit)) return foreignError(root, identity, commit);
  const snapshot = snapshotOf(read, identity, map.structure);
  cacheSet(key, { stamp, head: gitState.head, shallow: gitState.shallow, snapshot });
  return { ok: true, snapshot };
}

/** Non-blocking counterpart to readSnapshot(). */
export async function readSnapshotAsync(root, dir, identity) {
  const key = `snapshot\0${resolve(root)}\0${resolve(dir)}\0${identity.id}\0${identity.label}`;
  const [stamp, gitState] = await Promise.all([dirStampAsync(dir), gitHeadStateAsync(root)]);
  const cached = cacheGet(key);
  if (cached && cached.stamp === stamp) {
    if (cached.head !== null && cached.shallow !== null && cached.head === gitState.head && cached.shallow === gitState.shallow) {
      return { ok: true, snapshot: cached.snapshot };
    }
    if (!(await inHistoryAsync(root, cached.snapshot.commit))) {
      if (snapshotCache.get(key) === cached) snapshotCache.delete(key);
      return foreignErrorAsync(root, identity, cached.snapshot.commit);
    }
    cached.head = gitState.head;
    cached.shallow = gitState.shallow;
    return { ok: true, snapshot: cached.snapshot };
  }
  snapshotCache.delete(key);
  const entries = await Promise.all(FILES.map(async (file) => [file, await readJsonAsync(join(dir, file))]));
  const read = Object.fromEntries(entries);
  const map = checked(read, identity, { noMap: 'run atlas init, then atlas map, and commit atlas/' });
  if (!map.ok) return map;
  const commit = map.structure.generatedFrom.commit;
  if (!(await inHistoryAsync(root, commit))) return foreignErrorAsync(root, identity, commit);
  const snapshot = snapshotOf(read, identity, map.structure);
  cacheSet(key, { stamp, head: gitState.head, shallow: gitState.shallow, snapshot });
  return { ok: true, snapshot };
}

function commits(n) {
  return n === 1 ? '1 commit' : `${n} commits`;
}

/**
 * How far a ref is from this checkout, in words: "4 commits ahead of this
 * checkout", "2 commits behind this checkout", both, or "at this checkout's
 * commit".
 *
 * @param {{ ahead: number|null, behind: number|null }} ref
 */
export function distanceWords({ ahead, behind }) {
  if (ahead == null || behind == null) return 'at a distance from this checkout git could not count';
  if (ahead === 0 && behind === 0) return "at this checkout's commit";
  if (behind === 0) return `${commits(ahead)} ahead of this checkout`;
  if (ahead === 0) return `${commits(behind)} behind this checkout`;
  return `${commits(ahead)} ahead of this checkout and ${behind} behind it`;
}

/**
 * The map on this checkout's fetched upstream (sidecar/git.js upstreamOf),
 * set against the one committed at HEAD by the ids git keeps them under, not
 * by their contents. Null when the checkout has no upstream.
 *
 * @returns {{ name: string, commit: string, ahead: number|null, behind: number|null, holdsMap: boolean, differs: boolean } | null}
 */
export function upstreamMap(root) {
  const upstream = upstreamOf(root);
  if (!upstream) return null;
  const theirs = blobAt(root, upstream.commit, 'atlas/structure.json');
  const ours = blobAt(root, 'HEAD', 'atlas/structure.json');
  const distance = distanceFromHead(root, upstream.commit);
  return {
    name: upstream.name,
    commit: upstream.commit,
    ahead: distance?.ahead ?? null,
    behind: distance?.behind ?? null,
    holdsMap: theirs != null,
    differs: theirs != null && theirs !== ours,
  };
}

/** Non-blocking counterpart to upstreamMap(), running blob and distance checks in parallel. */
export async function upstreamMapAsync(root) {
  const upstream = await upstreamOfAsync(root);
  if (!upstream) return null;
  const [theirs, ours, distance] = await Promise.all([
    blobAtAsync(root, upstream.commit, 'atlas/structure.json'),
    blobAtAsync(root, 'HEAD', 'atlas/structure.json'),
    distanceFromHeadAsync(root, upstream.commit),
  ]);
  return {
    name: upstream.name,
    commit: upstream.commit,
    ahead: distance?.ahead ?? null,
    behind: distance?.behind ?? null,
    holdsMap: theirs != null,
    differs: theirs != null && theirs !== ours,
  };
}

/**
 * Whether an answer should say that the upstream holds another map: it holds
 * one that is not the checkout's, and commits the checkout does not have, so
 * its map may be the newer. Atlas never switches to it by itself.
 */
export function newerUpstream(upstream) {
  return upstream != null && upstream.differs && (upstream.ahead ?? 0) > 0;
}

/**
 * What to do when the checkout has no map, in order: a fetched upstream that
 * holds one, with the ref to pass and how far behind it the checkout is;
 * then, for the sidecar, atlas_refresh, which writes only its cache and maps
 * only a checkout with a boundary file (without one it fails, so it is not
 * offered); last, the boundary file and a map committed here.
 *
 * @param {string} root
 * @param {{ passRef: (name: string) => string, refresh: boolean }} how passRef words passing a ref
 *   ("ask with ref origin/main", "run it again with --ref origin/main"); refresh offers atlas_refresh
 * @returns {{ steps: string[], offered: object|null }}
 */
export function noMapAdvice(root, { passRef, refresh }) {
  const steps = [];
  let offered = null;
  for (const upstream of upstreamsOf(root)) {
    if (!blobAt(root, upstream.commit, 'atlas/structure.json')) continue;
    const distance = distanceFromHead(root, upstream.commit);
    offered = { ...upstream, ahead: distance?.ahead ?? null, behind: distance?.behind ?? null };
    steps.push(`${passRef(upstream.name)}, which holds a map; this checkout is ${behindWords(offered)}`);
    break;
  }
  const bounded = existsSync(join(root, 'atlas', 'boundaries.yaml'));
  if (refresh && bounded) steps.push('call atlas_refresh, which maps this checkout into a cache outside it and writes nothing here');
  steps.push(bounded ? 'run atlas map and commit atlas/' : 'run atlas init, then atlas map, and commit atlas/');
  return { steps, offered };
}

/** Non-blocking counterpart to noMapAdvice(). */
export async function noMapAdviceAsync(root, { passRef, refresh }) {
  const steps = [];
  let offered = null;
  for (const upstream of await upstreamsOfAsync(root)) {
    if (!(await blobAtAsync(root, upstream.commit, 'atlas/structure.json'))) continue;
    const distance = await distanceFromHeadAsync(root, upstream.commit);
    offered = { ...upstream, ahead: distance?.ahead ?? null, behind: distance?.behind ?? null };
    steps.push(`${passRef(upstream.name)}, which holds a map; this checkout is ${behindWords(offered)}`);
    break;
  }
  const bounded = await access(join(root, 'atlas', 'boundaries.yaml')).then(() => true, () => false);
  if (refresh && bounded) steps.push('call atlas_refresh, which maps this checkout into a cache outside it and writes nothing here');
  steps.push(bounded ? 'run atlas map and commit atlas/' : 'run atlas init, then atlas map, and commit atlas/');
  return { steps, offered };
}

// How far this checkout is behind a ref: "3 commits behind it".
function behindWords({ ahead, behind }) {
  if (ahead == null || behind == null) return 'at a distance from it git could not count';
  if (ahead === 0 && behind === 0) return 'at its commit';
  if (behind === 0) return `${commits(ahead)} behind it`;
  if (ahead === 0) return `${commits(behind)} ahead of it`;
  return `${commits(ahead)} behind it and ${behind} ahead`;
}

/**
 * The directory at or above dir that holds atlas/structure.json, for a tree
 * exported without its git history; null when there is none.
 */
export function exportedRoot(dir) {
  let at = resolve(dir);
  for (;;) {
    if (existsSync(join(at, 'atlas', 'structure.json'))) return at;
    const up = dirname(at);
    if (up === at) return null;
    at = up;
  }
}

/**
 * The map of an exported tree: atlas/ in a directory that is not a git
 * repository. It is checked as any map is, except that there is no history
 * to hold its commit, so neither history nor freshness is checked, and the
 * snapshot says so.
 *
 * An exported tree has no git history to vouch for what it holds, so a map
 * file reached through a link is never read: a symbolic link (a junction, on
 * Windows) may lead anywhere, including outside root, and would be read as
 * though it were the map (issue #170). Neither the atlas/ directory itself
 * nor any file read from it may be one; each is checked with lstat, which
 * never follows a link, before it is opened.
 */
export function readExportedMap(root) {
  const identity = { id: 'exported', label: 'the exported map' };
  const atlasDir = join(root, 'atlas');
  const key = `exported\0${resolve(atlasDir)}`;
  const unreadable = (detail) => ({ ok: false, error: { code: 'ATLAS_SIDECAR_MAP_UNREADABLE', details: [`${identity.label}: ${detail}`], whatToDo: 'run atlas map and commit atlas/' } });
  if (isLink(atlasDir)) {
    snapshotCache.delete(key);
    return unreadable('atlas is a symbolic link, not a directory, and is never read through');
  }
  const linkedFile = FILES.find((file) => isLink(join(atlasDir, file)));
  if (linkedFile) {
    snapshotCache.delete(key);
    return unreadable(`${linkedFile} is a symbolic link, not a file, and is never read through`);
  }
  const stamp = dirStamp(atlasDir);
  const cached = cacheGet(key);
  if (cached && cached.stamp === stamp) {
    return { ok: true, snapshot: cached.snapshot };
  }
  snapshotCache.delete(key);
  const read = Object.fromEntries(FILES.map((file) => [file, readJson(join(atlasDir, file))]));
  const map = checked(read, identity, { noMap: 'run Atlas in a git repository, or in a directory holding atlas/structure.json' });
  if (!map.ok) return map;
  const snapshot = snapshotOf(read, identity, map.structure, { exported: true });
  cacheSet(key, { stamp, snapshot });
  return { ok: true, snapshot };
}

/** The map committed in the checkout, atlas/ in the working tree. */
export function readCommittedMap(root) {
  return readSnapshot(root, join(root, 'atlas'), { id: 'committed', label: 'the committed map' });
}

/** Non-blocking counterpart to readCommittedMap(). */
export function readCommittedMapAsync(root) {
  return readSnapshotAsync(root, join(root, 'atlas'), { id: 'committed', label: 'the committed map' });
}

/**
 * The map a ref holds, read with git and never checked out: atlas/ at the
 * commit the ref names, whose history must hold the commit the map was made
 * from. The snapshot names the ref, its commit, and how far it is from this
 * checkout. Nothing is fetched: a ref is what this clone already holds.
 *
 * @param {string} root
 * @param {string} ref
 * @returns {{ ok: true, snapshot: object } | { ok: false, error: { code: string, details: string[], whatToDo: string } }}
 */
export function readSnapshotAt(root, ref) {
  const commit = commitOf(root, ref);
  if (!commit) {
    return { ok: false, error: { code: 'ATLAS_REF_UNKNOWN', details: [`${ref} names no commit in this clone`], whatToDo: 'name a branch, tag or commit this clone holds, such as origin/main; Atlas never fetches' } };
  }
  const identity = { id: `ref:${commit}`, label: `the map at ${ref}` };
  const bytes = filesAt(root, commit, FILES.map((file) => `atlas/${file}`));
  const read = Object.fromEntries(FILES.map((file) => [file, parsed(bytes.has(`atlas/${file}`) ? bytes.get(`atlas/${file}`).toString('utf8') : null)]));
  const map = checked(read, identity, { noMap: `name a ref whose tree holds atlas/structure.json, or ask without a ref` });
  if (!map.ok) {
    if (map.error.code === 'ATLAS_SIDECAR_NO_MAP') map.error.details = [`${ref} (${commit.slice(0, 7)}) holds no atlas/structure.json`];
    return map;
  }
  const made = map.structure.generatedFrom.commit;
  if (!inHistory(root, made, commit)) {
    return {
      ok: false,
      error: {
        code: 'ATLAS_REF_MAP_FOREIGN',
        details: [`the map at ${ref} (${commit.slice(0, 7)}) was made from ${made.slice(0, 7)}, which is not in the history of ${ref}${isShallow(root) ? ' this shallow clone holds' : ''}`],
        whatToDo: `name a ref whose map was made from its own history, or ask without a ref`,
      },
    };
  }
  const distance = distanceFromHead(root, commit);
  return {
    ok: true,
    snapshot: snapshotOf(read, identity, map.structure, {
      ref: { name: ref, commit, ahead: distance?.ahead ?? null, behind: distance?.behind ?? null },
    }),
  };
}

/** Non-blocking counterpart to readSnapshotAt(). */
export async function readSnapshotAtAsync(root, ref) {
  const commit = await commitOfAsync(root, ref);
  if (!commit) {
    return { ok: false, error: { code: 'ATLAS_REF_UNKNOWN', details: [`${ref} names no commit in this clone`], whatToDo: 'name a branch, tag or commit this clone holds, such as origin/main; Atlas never fetches' } };
  }
  const identity = { id: `ref:${commit}`, label: `the map at ${ref}` };
  const bytes = await filesAtAsync(root, commit, FILES.map((file) => `atlas/${file}`));
  const read = Object.fromEntries(FILES.map((file) => [file, parsed(bytes.has(`atlas/${file}`) ? bytes.get(`atlas/${file}`).toString('utf8') : null)]));
  const map = checked(read, identity, { noMap: `name a ref whose tree holds atlas/structure.json, or ask without a ref` });
  if (!map.ok) {
    if (map.error.code === 'ATLAS_SIDECAR_NO_MAP') map.error.details = [`${ref} (${commit.slice(0, 7)}) holds no atlas/structure.json`];
    return map;
  }
  const made = map.structure.generatedFrom.commit;
  const [inHist, distance] = await Promise.all([
    inHistoryAsync(root, made, commit),
    distanceFromHeadAsync(root, commit),
  ]);
  if (!inHist) {
    const shallow = await isShallowAsync(root);
    return {
      ok: false,
      error: {
        code: 'ATLAS_REF_MAP_FOREIGN',
        details: [`the map at ${ref} (${commit.slice(0, 7)}) was made from ${made.slice(0, 7)}, which is not in the history of ${ref}${shallow ? ' this shallow clone holds' : ''}`],
        whatToDo: `name a ref whose map was made from its own history, or ask without a ref`,
      },
    };
  }
  return {
    ok: true,
    snapshot: snapshotOf(read, identity, map.structure, {
      ref: { name: ref, commit, ahead: distance?.ahead ?? null, behind: distance?.behind ?? null },
    }),
  };
}
