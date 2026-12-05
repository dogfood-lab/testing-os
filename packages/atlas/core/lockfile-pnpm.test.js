import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lockFor, lockPackages, optionalBindings, packageByBin, readPnpmLock } from './lockfile.js';

/**
 * The pnpm side of the lockfile reader behind the door checks
 * (docs/atlas-production.spec.md, Part 3): a tracked pnpm-lock.yaml of
 * lockfileVersion 6 or 9, read as git stores it, answers what each resolved
 * package declares (engines) and which optional children an entry that lists
 * them holds, with their systems. It records no bins and no node_modules tree,
 * so a package is held iff the lock has an entry for it, and none is found by
 * the command it links. Any other version is unresolved, with why.
 */

// A version-9 lock: metadata under `packages:` keyed by name@version, the
// dependency graph and the optional marker under `snapshots:`. esbuild holds
// only its win32 binding; its darwin and linux ones are listed and missing.
const V9 = `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      esbuild:
        specifier: 0.25.10
        version: 0.25.10

packages:

  '@esbuild/win32-x64@0.25.10':
    resolution: {integrity: sha512-AAAA}
    engines: {node: '>=18'}
    cpu: [x64]
    os: [win32]

  esbuild@0.25.10:
    resolution: {integrity: sha512-BBBB}
    engines: {node: '>=18'}
    hasBin: true

snapshots:

  '@esbuild/win32-x64@0.25.10':
    optional: true

  esbuild@0.25.10:
    optionalDependencies:
      '@esbuild/darwin-arm64': 0.25.10
      '@esbuild/linux-x64': 0.25.10
      '@esbuild/win32-x64': 0.25.10
`;

// A version-6 lock: the metadata and the dependency graph together under
// `packages:`, each key a leading slash, the optional marker inline.
const V6 = `lockfileVersion: '6.0'

dependencies:
  esbuild:
    specifier: 0.25.10
    version: 0.25.10

packages:

  /@esbuild/win32-x64@0.25.10:
    resolution: {integrity: sha512-AAAA}
    engines: {node: '>=18'}
    cpu: [x64]
    os: [win32]
    requiresBuild: true
    dev: false
    optional: true

  /esbuild@0.25.10:
    resolution: {integrity: sha512-BBBB}
    engines: {node: '>=18'}
    hasBin: true
    requiresBuild: true
    optionalDependencies:
      '@esbuild/darwin-arm64': 0.25.10
      '@esbuild/linux-x64': 0.25.10
      '@esbuild/win32-x64': 0.25.10
    dev: false
`;

describe('a pnpm lock read for the door checks', () => {
  it('reads lockfileVersion 9, keying packages by name@version with a kind of pnpm', () => {
    const lock = readPnpmLock(V9);
    assert.equal(lock.ok, true);
    assert.equal(lock.kind, 'pnpm');
    assert.equal(lock.version, '9.0');
    assert.deepEqual([...lock.importers], ['.']);
    assert.deepEqual([...lock.packages.keys()].sort(), ['@esbuild/win32-x64@0.25.10', 'esbuild@0.25.10']);
  });

  it('reads lockfileVersion 6, dropping the leading slash from each key', () => {
    const lock = readPnpmLock(V6);
    assert.equal(lock.ok, true);
    assert.equal(lock.version, '6.0');
    assert.deepEqual([...lock.packages.keys()].sort(), ['@esbuild/win32-x64@0.25.10', 'esbuild@0.25.10']);
  });

  it('is unresolved, with why, for a version it does not read or text that does not parse', () => {
    assert.deepEqual(readPnpmLock("lockfileVersion: 5.4\nspecifiers:\n  a: ^1\n"), { ok: false, unresolved: 'lockfileVersion 5.4' });
    assert.deepEqual(readPnpmLock('lockfileVersion: [unclosed'), { ok: false, unresolved: 'does not parse' });
    assert.deepEqual(readPnpmLock('just a string'), { ok: false, unresolved: 'does not parse' });
  });

  it('names a package\'s engines and version, with no bin, for both versions', () => {
    for (const [version, lock] of [['9', readPnpmLock(V9)], ['6', readPnpmLock(V6)]]) {
      const esbuild = lockPackages(lock).find((entry) => entry.name === 'esbuild');
      assert.deepEqual([esbuild.version, esbuild.engines, esbuild.bin], ['0.25.10', { node: '>=18' }, []], version);
      const win = lockPackages(lock).find((entry) => entry.name === '@esbuild/win32-x64');
      assert.deepEqual(win.optional, true, version);
    }
  });

  it('finds no package by the command it links, since a pnpm lock maps none', () => {
    assert.equal(packageByBin(readPnpmLock(V9), '', 'esbuild'), null);
    assert.equal(packageByBin(readPnpmLock(V6), '', 'esbuild'), null);
  });

  it('says which listed optional children the lock holds, each with its systems, for both versions', () => {
    for (const [version, lock, line] of [['9', readPnpmLock(V9), 19], ['6', readPnpmLock(V6), 19]]) {
      assert.deepEqual(optionalBindings(lock), [
        {
          key: 'esbuild@0.25.10',
          name: 'esbuild',
          version: '0.25.10',
          line,
          children: [
            { name: '@esbuild/darwin-arm64', present: false },
            { name: '@esbuild/linux-x64', present: false },
            { name: '@esbuild/win32-x64', present: true, key: '@esbuild/win32-x64@0.25.10', os: ['win32'], cpu: ['x64'] },
          ],
        },
      ], version);
    }
  });
});

describe('the pnpm lock a directory installs from', () => {
  // A repository as the engine views it, the lock read through lockFor.
  const repoOf = (files) => ({ tracked: new Set(Object.keys(files)), text: (path) => files[path] ?? null });

  it('is the nearest tracked pnpm-lock.yaml at or above it, with the kind set', () => {
    const repo = repoOf({ 'pnpm-lock.yaml': V9, 'site/package.json': '{}' });
    const found = lockFor(repo, 'site');
    assert.equal(found.path, 'pnpm-lock.yaml');
    assert.equal(found.within, 'site');
    assert.equal(found.lock.kind, 'pnpm');
    assert.equal(found.lock.version, '9.0');
  });

  it('prefers npm\'s lock when a directory holds both, as the two installers read their own', () => {
    const npm = JSON.stringify({ lockfileVersion: 3, packages: { '': {} } });
    const repo = repoOf({ 'package-lock.json': npm, 'pnpm-lock.yaml': V9 });
    const found = lockFor(repo, '');
    assert.equal(found.path, 'package-lock.json');
    assert.equal(found.lock.kind, 'npm');
  });

  it('carries why a pnpm lock it cannot read is unresolved', () => {
    const repo = repoOf({ 'pnpm-lock.yaml': 'lockfileVersion: 5.4\n' });
    assert.deepEqual(lockFor(repo, '').lock, { ok: false, unresolved: 'lockfileVersion 5.4' });
  });
});
