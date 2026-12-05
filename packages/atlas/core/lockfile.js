import { posix } from 'node:path';
import { parse as parseYaml } from 'yaml';

/**
 * A tracked package-lock.json or pnpm-lock.yaml, read as git stores it, for
 * the two questions the door checks ask of it (docs/atlas-production.spec.md,
 * Part 3): what a package a directory installs declares (its engines and its
 * bins), and, for each entry that lists optional dependencies, which of those
 * children the lock holds, with the systems each is for. Only lockfileVersion
 * 2 and 3 of npm, and 6 and 9 of pnpm, carry the sections read here; any other
 * version, or a file that does not parse, is unresolved, with why, and is
 * never a finding.
 *
 * In an npm lock package paths are the lock's own keys: node_modules/astro, or
 * site/node_modules/astro under a workspace member, relative to the lock's
 * directory. A package is looked up the way Node resolves it from a
 * directory: its own node_modules first, then each directory above.
 *
 * A pnpm lock has no node_modules tree: its store is flat, keyed by
 * name@version, so what a bin resolves to is not in the lock and D1 by bin
 * leaves a pnpm repository unresolved. What is in it, and read the same way
 * for both managers, is each package's engines and, for an entry that lists
 * optional dependencies, the children it holds with their os and cpu, so D1
 * under engine-strict and D2 judge a pnpm lock as they judge an npm one. The
 * two normalised locks carry a `kind` so the readers of those two facts,
 * optionalBindings and lockPackages, take the right path.
 */

const LOCK = 'package-lock.json';
const PNPM_LOCK = 'pnpm-lock.yaml';
// Each lock is read once per view of a repository.
const READ = new WeakMap();

/**
 * @param {string} text the lock as git stores it
 * @returns {{ ok: true, kind: 'npm', version: number, packages: Map<string, object>, lines: Map<string, number> }
 *   | { ok: false, unresolved: string }}
 */
export function readLock(text) {
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    return { ok: false, unresolved: 'does not parse' };
  }
  if (!isMapping(doc)) return { ok: false, unresolved: 'does not parse' };
  const version = doc.lockfileVersion;
  if (version !== 2 && version !== 3) return { ok: false, unresolved: `lockfileVersion ${version ?? 'missing'}` };
  if (!isMapping(doc.packages)) return { ok: false, unresolved: 'no packages section' };
  const packages = new Map();
  for (const [key, entry] of Object.entries(doc.packages)) if (isMapping(entry)) packages.set(key, entry);
  return { ok: true, kind: 'npm', version, packages, lines: keyLines(text) };
}

/**
 * A tracked pnpm-lock.yaml, read for the same two facts the npm reader gives:
 * what each resolved package declares (its engines) and, for an entry that
 * lists optional dependencies, which children the lock holds with their os
 * and cpu. lockfileVersion 6 lists a package's metadata and its dependency
 * graph together under `packages:`, keyed by /name@version; version 9 splits
 * them, the metadata under `packages:` keyed by name@version and the graph,
 * with the optional marker, under `snapshots:`. Either way the two are merged
 * into one entry per key. A pnpm lock has no node_modules tree and no bins, so
 * a package is held iff the lock has an entry for it, and nothing is looked up
 * by the command it links; D1 by bin stays unresolved on a pnpm repository.
 * Any other version, or a file that does not parse, is unresolved, with why.
 *
 * @param {string} text the lock as git stores it
 * @returns {{ ok: true, kind: 'pnpm', version: string, packages: Map<string, object>,
 *   importers: Set<string>, lines: Map<string, number> }
 *   | { ok: false, unresolved: string }}
 */
export function readPnpmLock(text) {
  let doc;
  try {
    doc = parseYaml(text);
  } catch {
    return { ok: false, unresolved: 'does not parse' };
  }
  if (!isMapping(doc)) return { ok: false, unresolved: 'does not parse' };
  const version = String(doc.lockfileVersion ?? 'missing');
  if (!/^(6|9)(\.\d+)?$/.test(version)) return { ok: false, unresolved: `lockfileVersion ${version}` };
  const meta = isMapping(doc.packages) ? doc.packages : {};
  // Version 9 carries the dependency graph and the optional marker apart, in
  // snapshots; version 6 carries them in packages, so it is its own graph.
  const graph = isMapping(doc.snapshots) ? doc.snapshots : meta;
  const packages = new Map();
  for (const [rawKey, entry] of Object.entries(meta)) {
    if (!isMapping(entry)) continue;
    const key = pnpmKey(rawKey);
    const snapshot = graph[rawKey] ?? graph[`/${rawKey}`] ?? graph[key] ?? graph[`/${key}`];
    const depends = isMapping(snapshot) ? snapshot : entry;
    packages.set(key, {
      name: pnpmName(key),
      version: pnpmVersion(key),
      ...(isMapping(entry.engines) ? { engines: entry.engines } : {}),
      ...(entry.os !== undefined ? { os: entry.os } : {}),
      ...(entry.cpu !== undefined ? { cpu: entry.cpu } : {}),
      ...(entry.optional === true || depends.optional === true ? { optional: true } : {}),
      ...(isMapping(depends.optionalDependencies) ? { optionalDependencies: depends.optionalDependencies } : {}),
    });
  }
  const importers = new Set(isMapping(doc.importers) ? Object.keys(doc.importers).map((path) => (path === '' ? '.' : path)) : ['.']);
  return { ok: true, kind: 'pnpm', version, packages, importers, lines: pnpmKeyLines(text) };
}

// A pnpm store key without the version-6 leading slash: /name@version and
// name@version both come to name@version, scoped names kept whole.
function pnpmKey(raw) {
  return raw.startsWith('/') ? raw.slice(1) : raw;
}

// The package name in a name@version key: everything before the last @ that
// starts the version, a scope's leading @ kept (@scope/name@1.2.3 is
// @scope/name). A key with a peer suffix, name@1.2.3(peer@4), keeps the name.
function pnpmName(key) {
  const at = key.lastIndexOf('@');
  return at <= 0 ? key : key.slice(0, at);
}

function pnpmVersion(key) {
  const at = key.lastIndexOf('@');
  const rest = at <= 0 ? '' : key.slice(at + 1);
  const version = rest.replace(/\(.*$/, '').trim();
  return version === '' ? null : version;
}

/**
 * The lock a command run in `dir` installs from: the tracked
 * package-lock.json or pnpm-lock.yaml in that directory or the nearest one
 * above it, with the directory relative to the lock's. In a directory that
 * holds both, npm's lock is taken, as npm ci and pnpm install each read their
 * own; the reader is chosen by the file read, and the normalised lock carries
 * a `kind` of 'npm' or 'pnpm'.
 *
 * @param {{ tracked: Set<string>, text: (path: string) => string|null }} repo
 * @param {string} dir a repository directory, '' for the root
 * @returns {{ path: string, dir: string, within: string, lock: object } | null}
 */
export function lockFor(repo, dir) {
  if (!READ.has(repo)) READ.set(repo, new Map());
  const read = READ.get(repo);
  let at = dir;
  for (;;) {
    const npmPath = at === '' ? LOCK : `${at}/${LOCK}`;
    const pnpmPath = at === '' ? PNPM_LOCK : `${at}/${PNPM_LOCK}`;
    const path = repo.tracked.has(npmPath) ? npmPath : repo.tracked.has(pnpmPath) ? pnpmPath : null;
    if (path != null) {
      if (!read.has(path)) {
        const text = repo.text(path);
        const reader = path === pnpmPath ? readPnpmLock : readLock;
        read.set(path, text == null ? { ok: false, unresolved: 'unreadable' } : reader(text));
      }
      return { path, dir: at, within: at === '' ? dir : dir.slice(at.length + 1), lock: read.get(path) };
    }
    if (at === '') return null;
    at = at.includes('/') ? at.slice(0, at.lastIndexOf('/')) : '';
  }
}

/**
 * The package a directory under the lock resolves a name to, with what it
 * declares, or null when the lock holds none.
 *
 * @param {object} lock from readLock, ok
 * @param {string} within the directory relative to the lock's, '' for its own
 * @param {string} name
 */
export function packageByName(lock, within, name) {
  for (const base of lookupDirs(within)) {
    const key = `${base === '' ? '' : `${base}/`}node_modules/${name}`;
    const entry = resolvedEntry(lock, key);
    if (entry) return describe(lock, key, entry.entry, entry.key);
  }
  return null;
}

/**
 * The package whose bin a command of that name runs from a directory under
 * the lock: the nearest node_modules that holds a package declaring it, as
 * npm links it into node_modules/.bin. Null when no package does. A pnpm lock
 * records no bins and no node_modules tree, so it resolves none: D1 by the bin
 * a step runs leaves a pnpm repository unresolved, never a finding.
 */
export function packageByBin(lock, within, bin) {
  if (lock.kind === 'pnpm') return null;
  for (const base of lookupDirs(within)) {
    const prefix = `${base === '' ? '' : `${base}/`}node_modules/`;
    const found = [...lock.packages.keys()]
      .filter((key) => key.startsWith(prefix) && isTopLevel(key.slice(prefix.length)))
      .sort()
      .map((key) => ({ key, resolved: resolvedEntry(lock, key) }))
      .find(({ resolved }) => resolved && binsOf(resolved.entry, nameOf(resolved.key, resolved.entry)).includes(bin));
    if (found) return describe(lock, found.key, found.resolved.entry, found.resolved.key);
  }
  return null;
}

/**
 * Every lock entry that lists optional dependencies, with each listed child
 * the lock resolves for it, as Node would from the entry, and the systems a
 * present child declares; a child the lock does not hold is missing.
 *
 * @returns {Array<{ key: string, name: string, version: string|null, line: number|null,
 *   children: Array<{ name: string, present: boolean, key?: string, os?: string[], cpu?: string[] }> }>}
 */
export function optionalBindings(lock) {
  if (lock.kind === 'pnpm') return pnpmOptionalBindings(lock);
  const out = [];
  for (const key of [...lock.packages.keys()].sort()) {
    const entry = lock.packages.get(key);
    if (key === '' || entry.link || !isMapping(entry.optionalDependencies)) continue;
    const children = Object.keys(entry.optionalDependencies).sort().map((child) => {
      const found = childOf(lock, key, child);
      if (!found) return { name: child, present: false };
      return {
        name: child,
        present: true,
        key: found.key,
        ...(listOf(found.entry.os) ? { os: listOf(found.entry.os) } : {}),
        ...(listOf(found.entry.cpu) ? { cpu: listOf(found.entry.cpu) } : {}),
      };
    });
    out.push({ key, name: nameOf(key, entry), version: typeof entry.version === 'string' ? entry.version : null, line: lock.lines.get(key) ?? null, children });
  }
  return out;
}

// The same for a pnpm lock, resolved by the flat store: a child the parent
// lists at a version is present iff the lock holds that name@version, and its
// os and cpu are that entry's. The parent's key, name, version and line are
// its own. A listed child the lock holds under no version is missing, as a
// dropped binding is.
function pnpmOptionalBindings(lock) {
  const out = [];
  for (const key of [...lock.packages.keys()].sort()) {
    const entry = lock.packages.get(key);
    if (!isMapping(entry.optionalDependencies)) continue;
    const children = Object.keys(entry.optionalDependencies).sort().map((child) => {
      const version = String(entry.optionalDependencies[child]).replace(/\(.*$/, '').trim();
      const childKey = `${child}@${version}`;
      const held = lock.packages.has(childKey) ? childKey : [...lock.packages.keys()].find((other) => pnpmName(other) === child);
      if (held == null) return { name: child, present: false };
      const resolved = lock.packages.get(held);
      return {
        name: child,
        present: true,
        key: held,
        ...(listOf(resolved.os) ? { os: listOf(resolved.os) } : {}),
        ...(listOf(resolved.cpu) ? { cpu: listOf(resolved.cpu) } : {}),
      };
    });
    out.push({ key, name: entry.name, version: entry.version, line: lock.lines.get(key) ?? null, children });
  }
  return out;
}

/** Every package entry of the lock but the root, described. */
export function lockPackages(lock) {
  if (lock.kind === 'pnpm') {
    return [...lock.packages.keys()].sort().map((key) => {
      const entry = lock.packages.get(key);
      return {
        key,
        name: entry.name,
        version: entry.version,
        ...(isMapping(entry.engines) ? { engines: { ...entry.engines } } : {}),
        bin: [],
        ...(entry.optional ? { optional: true } : {}),
        line: lock.lines.get(key) ?? null,
      };
    });
  }
  return [...lock.packages.keys()].filter((key) => key !== '' && !lock.packages.get(key).link).sort()
    .map((key) => describe(lock, key, lock.packages.get(key), key));
}

// What a package entry declares, named by the key it was found at.
function describe(lock, key, entry, at) {
  const engines = isMapping(entry.engines) ? { ...entry.engines } : null;
  return {
    key: at,
    name: nameOf(at, entry),
    version: typeof entry.version === 'string' ? entry.version : null,
    ...(engines ? { engines } : {}),
    bin: binsOf(entry, nameOf(at, entry)),
    ...(entry.optional ? { optional: true } : {}),
    line: lock.lines.get(at) ?? lock.lines.get(key) ?? null,
  };
}

// The directories Node looks in from a directory, the nearest first: each
// one up to the lock's own directory, '' last.
function lookupDirs(within) {
  const out = [];
  let at = within;
  for (;;) {
    if (posix.basename(at) !== 'node_modules') out.push(at);
    if (at === '') return out;
    at = at.includes('/') ? at.slice(0, at.lastIndexOf('/')) : '';
  }
}

// A child an entry resolves: under the entry's own node_modules, then in
// each directory above it, as Node looks.
function childOf(lock, key, child) {
  for (const base of lookupDirs(key)) {
    const found = resolvedEntry(lock, `${base === '' ? '' : `${base}/`}node_modules/${child}`);
    if (found) return found;
  }
  return null;
}

// An entry by its key, followed through a link to the workspace it points at.
function resolvedEntry(lock, key) {
  const entry = lock.packages.get(key);
  if (!entry) return null;
  if (entry.link && typeof entry.resolved === 'string') {
    const target = lock.packages.get(entry.resolved);
    return target ? { key: entry.resolved, entry: target } : null;
  }
  return { key, entry };
}

// node_modules/astro and node_modules/@scope/name are top level under a
// node_modules; node_modules/a/node_modules/b is not.
function isTopLevel(rest) {
  const parts = rest.split('/');
  return parts.length === 1 ? parts[0] !== '' && !parts[0].startsWith('@') && !parts[0].startsWith('.') : parts.length === 2 && parts[0].startsWith('@');
}

function nameOf(key, entry) {
  if (typeof entry.name === 'string' && entry.name !== '') return entry.name;
  const at = key.lastIndexOf('node_modules/');
  return at === -1 ? key : key.slice(at + 'node_modules/'.length);
}

// The command names a package links: bin as an object, or a string named
// for the package without its scope.
function binsOf(entry, name) {
  if (typeof entry.bin === 'string') return [name.replace(/^@[^/]+\//, '')];
  if (isMapping(entry.bin)) return Object.keys(entry.bin).sort();
  return [];
}

function listOf(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return [...value];
  return null;
}

// The line each key of the packages section starts on, as npm writes the
// lock (two-space indent, one key per line). A lock written another way
// names no lines, and its findings name none.
function keyLines(text) {
  const out = new Map();
  const lines = text.split('\n');
  const start = lines.findIndex((line) => line === '  "packages": {');
  if (start === -1) return out;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^ {2}\}/.test(lines[i])) break;
    const match = /^ {4}("(?:[^"\\]|\\.)*"): \{/.exec(lines[i]);
    if (match) out.set(JSON.parse(match[1]), i + 1);
  }
  return out;
}

// The line each package key starts on in a pnpm lock's `packages:` section,
// as pnpm writes it: a `packages:` at the left margin, then each package key
// at two-space indent and ending with a colon, quoted when it holds a
// character YAML would read (a scope's @). The key is normalised the way the
// reader keys its map, the version-6 leading slash dropped, so a finding cites
// the line of the entry it names. A lock written another way names no lines.
function pnpmKeyLines(text) {
  const out = new Map();
  const lines = text.split('\n');
  const start = lines.findIndex((line) => line === 'packages:');
  if (start === -1) return out;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '') continue;
    if (/^\S/.test(line)) break;
    const match = /^ {2}('([^']*)'|"([^"]*)"|([^\s:][^:]*)):\s*$/.exec(line);
    if (match) {
      const key = match[2] ?? match[3] ?? match[4];
      if (!out.has(pnpmKey(key))) out.set(pnpmKey(key), i + 1);
    }
  }
  return out;
}

function isMapping(value) {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}
