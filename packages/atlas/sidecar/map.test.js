import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { readCommittedMap, readCommittedMapAsync, readExportedMap } from './map.js';

/**
 * Issue #170, item 1: readExportedMap reads atlas/ in a directory that is
 * not a git repository, so there is no history to vouch for what it holds.
 * A symbolic link (a junction, on Windows) in its place may lead anywhere,
 * including outside root; it is refused, never read through.
 */

const WINDOWS = process.platform === 'win32';
const scratch = [];

after(() => {
  while (scratch.length > 0) rmSync(scratch.pop(), { recursive: true, force: true });
});

function tmp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  scratch.push(dir);
  return dir;
}

// A directory link: a junction on Windows, which needs no privilege, and a
// symbolic link elsewhere.
function dirLink(target, path) {
  symlinkSync(target, path, WINDOWS ? 'junction' : 'dir');
  return path;
}

const COMMIT = 'a'.repeat(40);

function validStructure() {
  return JSON.stringify({ boundaries: [], edges: [], doors: [], landings: [], generatedFrom: { commit: COMMIT } });
}

describe('readExportedMap', () => {
  it('reads a regular exported map cleanly', () => {
    const root = tmp('atlas-exported-regular-');
    mkdirSync(join(root, 'atlas'));
    writeFileSync(join(root, 'atlas', 'structure.json'), validStructure());
    const read = readExportedMap(root);
    assert.equal(read.ok, true, JSON.stringify(read));
    assert.equal(read.snapshot.exported, true);
    assert.equal(read.snapshot.commit, COMMIT);
  });

  it('refuses a symlinked structure.json pointing outside root, and never reads through it', (t) => {
    const outside = tmp('atlas-exported-outside-file-');
    const secret = join(outside, 'secret.json');
    // What the link leads to parses as a map from a different commit; if it
    // were ever read, the snapshot below would say so.
    writeFileSync(secret, JSON.stringify({ boundaries: [], edges: [], doors: [], landings: [], generatedFrom: { commit: 'b'.repeat(40) } }));
    const root = tmp('atlas-exported-linked-file-');
    mkdirSync(join(root, 'atlas'));
    try {
      symlinkSync(secret, join(root, 'atlas', 'structure.json'), 'file');
    } catch (err) {
      if (err.code === 'EPERM') return t.skip('this machine makes no symbolic link to a file without a privilege; Linux CI runs it');
      throw err;
    }
    const read = readExportedMap(root);
    assert.equal(read.ok, false);
    assert.equal(read.error.code, 'ATLAS_SIDECAR_MAP_UNREADABLE');
    assert.match(read.error.details[0], /structure\.json is a symbolic link, not a file, and is never read through/);
  });

  it('refuses a symlinked atlas/ directory pointing outside root, and never reads through it', () => {
    const outside = tmp('atlas-exported-outside-dir-');
    mkdirSync(join(outside, 'atlas'));
    // A valid map at the far end, from a different commit; reading through
    // the link would make this snapshot's, not a refusal.
    writeFileSync(join(outside, 'atlas', 'structure.json'), JSON.stringify({ boundaries: [], edges: [], doors: [], landings: [], generatedFrom: { commit: 'c'.repeat(40) } }));
    const root = tmp('atlas-exported-linked-dir-');
    dirLink(outside, join(root, 'atlas'));
    const read = readExportedMap(root);
    assert.equal(read.ok, false);
    assert.equal(read.error.code, 'ATLAS_SIDECAR_MAP_UNREADABLE');
    assert.match(read.error.details[0], /atlas is a symbolic link, not a directory, and is never read through/);
  });
});

function gitIn(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Atlas Test',
      GIT_AUTHOR_EMAIL: 'atlas-test@example.invalid',
      GIT_COMMITTER_NAME: 'Atlas Test',
      GIT_COMMITTER_EMAIL: 'atlas-test@example.invalid',
    },
  }).trim();
}

function structureFor(commit, extra = {}) {
  return JSON.stringify({ boundaries: [], edges: [], doors: [], landings: [], generatedFrom: { commit }, ...extra });
}

describe('snapshot cache', () => {
  it('reuses cached exported snapshots and ctx across warm calls and freezes the snapshot', () => {
    const root = tmp('atlas-cache-exported-');
    mkdirSync(join(root, 'atlas'));
    writeFileSync(join(root, 'atlas', 'structure.json'), structureFor(COMMIT));
    writeFileSync(join(root, 'atlas', 'statistics.json'), JSON.stringify({ generatedAt: '2026-12-01T00:00:00Z' }));
    writeFileSync(join(root, 'atlas', 'page.json'), JSON.stringify({ generatedAt: '2026-12-01T00:00:00Z' }));

    const first = readExportedMap(root);
    assert.equal(first.ok, true);
    assert.equal(Object.isFrozen(first.snapshot), true);
    const firstCtx = first.snapshot.ctx;

    const second = readExportedMap(root);
    assert.equal(second.ok, true);
    assert.equal(second.snapshot, first.snapshot);
    assert.equal(second.snapshot.ctx, firstCtx);
  });

  it('invalidates cached exported maps when structure, statistics, or page changes, is corrupted, or is deleted', () => {
    const root = tmp('atlas-cache-invalidate-');
    const atlas = join(root, 'atlas');
    mkdirSync(atlas);
    writeFileSync(join(atlas, 'structure.json'), structureFor(COMMIT, { engine: '1.0.0' }));
    writeFileSync(join(atlas, 'statistics.json'), JSON.stringify({ generatedAt: '2026-12-01T00:00:00Z' }));
    writeFileSync(join(atlas, 'page.json'), JSON.stringify({ generatedAt: '2026-12-01T00:00:00Z', repo: 'first' }));

    const initial = readExportedMap(root);
    assert.equal(initial.ok, true);
    assert.equal(initial.snapshot.engine, '1.0.0');
    assert.equal(initial.snapshot.page.repo, 'first');

    writeFileSync(join(atlas, 'page.json'), JSON.stringify({ generatedAt: '2026-12-02T00:00:00Z', repo: 'second' }));
    const afterPage = readExportedMap(root);
    assert.equal(afterPage.ok, true);
    assert.notEqual(afterPage.snapshot, initial.snapshot);
    assert.equal(afterPage.snapshot.page.repo, 'second');

    writeFileSync(join(atlas, 'statistics.json'), JSON.stringify({ generatedAt: '2026-12-03T00:00:00Z', extra: 1 }));
    const afterStats = readExportedMap(root);
    assert.equal(afterStats.ok, true);
    assert.notEqual(afterStats.snapshot, afterPage.snapshot);
    assert.equal(afterStats.snapshot.statistics.extra, 1);

    writeFileSync(join(atlas, 'structure.json'), '{not-json');
    const corrupted = readExportedMap(root);
    assert.equal(corrupted.ok, false);
    assert.equal(corrupted.error.code, 'ATLAS_SIDECAR_MAP_UNREADABLE');

    // Failed reads are never cached: restoring valid JSON recovers on the next call.
    writeFileSync(join(atlas, 'structure.json'), structureFor(COMMIT, { engine: '2.0.0' }));
    const recovered = readExportedMap(root);
    assert.equal(recovered.ok, true);
    assert.equal(recovered.snapshot.engine, '2.0.0');

    rmSync(join(atlas, 'structure.json'));
    const deleted = readExportedMap(root);
    assert.equal(deleted.ok, false);
    assert.equal(deleted.error.code, 'ATLAS_SIDECAR_NO_MAP');
  });

  it('refuses a symlink replacing a previously cached exported map file or directory', (t) => {
    const outside = tmp('atlas-cache-outside-');
    const secret = join(outside, 'secret.json');
    writeFileSync(secret, structureFor('d'.repeat(40)));

    const root = tmp('atlas-cache-symlink-after-hit-');
    const atlas = join(root, 'atlas');
    mkdirSync(atlas);
    writeFileSync(join(atlas, 'structure.json'), structureFor(COMMIT));

    const warm = readExportedMap(root);
    assert.equal(warm.ok, true);
    assert.equal(warm.snapshot.commit, COMMIT);

    rmSync(join(atlas, 'structure.json'));
    try {
      symlinkSync(secret, join(atlas, 'structure.json'), 'file');
    } catch (err) {
      if (err.code === 'EPERM') return t.skip('this machine makes no symbolic link to a file without a privilege; Linux CI runs it');
      throw err;
    }
    const linkedFile = readExportedMap(root);
    assert.equal(linkedFile.ok, false);
    assert.equal(linkedFile.error.code, 'ATLAS_SIDECAR_MAP_UNREADABLE');

    rmSync(atlas, { recursive: true, force: true });
    mkdirSync(join(outside, 'atlas'));
    writeFileSync(join(outside, 'atlas', 'structure.json'), structureFor('e'.repeat(40)));
    dirLink(join(outside, 'atlas'), atlas);
    const linkedDir = readExportedMap(root);
    assert.equal(linkedDir.ok, false);
    assert.equal(linkedDir.error.code, 'ATLAS_SIDECAR_MAP_UNREADABLE');
  });

  it('reuses cached committed maps, preserves reuse across child commits, and detects ATLAS_SIDECAR_MAP_FOREIGN after HEAD switches', () => {
    const repo = tmp('atlas-cache-git-');
    gitIn(repo, ['init', '-b', 'main']);
    writeFileSync(join(repo, 'README.md'), 'init\n');
    gitIn(repo, ['add', 'README.md']);
    gitIn(repo, ['commit', '-m', 'first']);
    const firstCommit = gitIn(repo, ['rev-parse', 'HEAD']);

    writeFileSync(join(repo, 'README.md'), 'second\n');
    gitIn(repo, ['add', 'README.md']);
    gitIn(repo, ['commit', '-m', 'second']);
    const secondCommit = gitIn(repo, ['rev-parse', 'HEAD']);

    mkdirSync(join(repo, 'atlas'));
    writeFileSync(join(repo, 'atlas', 'structure.json'), structureFor(secondCommit));

    const first = readCommittedMap(repo);
    assert.equal(first.ok, true);
    assert.equal(first.snapshot.commit, secondCommit);
    const firstCtx = first.snapshot.ctx;

    // Warm hit on unchanged HEAD and unchanged atlas/.
    const second = readCommittedMap(repo);
    assert.equal(second.ok, true);
    assert.equal(second.snapshot, first.snapshot);
    assert.equal(second.snapshot.ctx, firstCtx);

    // Advancing HEAD keeps secondCommit in history; snapshot is still valid and reused.
    writeFileSync(join(repo, 'README.md'), 'third\n');
    gitIn(repo, ['add', 'README.md']);
    gitIn(repo, ['commit', '-m', 'third']);
    const afterChild = readCommittedMap(repo);
    assert.equal(afterChild.ok, true);
    assert.equal(afterChild.snapshot, first.snapshot);

    // Resetting HEAD to firstCommit removes secondCommit from HEAD's history while
    // leaving untracked atlas/structure.json untouched on disk.
    gitIn(repo, ['reset', '--hard', firstCommit]);
    const foreign = readCommittedMap(repo);
    assert.equal(foreign.ok, false);
    assert.equal(foreign.error.code, 'ATLAS_SIDECAR_MAP_FOREIGN');
  });

  it('reuses cached committed maps in readCommittedMapAsync, invalidates on file change, preserves reuse across child commits, and detects ATLAS_SIDECAR_MAP_FOREIGN after HEAD switches', async () => {
    const repo = tmp('atlas-cache-git-async-');
    gitIn(repo, ['init', '-b', 'main']);
    writeFileSync(join(repo, 'README.md'), 'init\n');
    gitIn(repo, ['add', 'README.md']);
    gitIn(repo, ['commit', '-m', 'first']);
    const firstCommit = gitIn(repo, ['rev-parse', 'HEAD']);

    writeFileSync(join(repo, 'README.md'), 'second\n');
    gitIn(repo, ['add', 'README.md']);
    gitIn(repo, ['commit', '-m', 'second']);
    const secondCommit = gitIn(repo, ['rev-parse', 'HEAD']);

    const atlas = join(repo, 'atlas');
    mkdirSync(atlas);
    writeFileSync(join(atlas, 'structure.json'), structureFor(secondCommit));
    writeFileSync(join(atlas, 'page.json'), JSON.stringify({ generatedAt: '2026-12-01T00:00:00Z', repo: 'initial' }));

    const first = await readCommittedMapAsync(repo);
    assert.equal(first.ok, true);
    assert.equal(Object.isFrozen(first.snapshot), true);
    assert.equal(first.snapshot.commit, secondCommit);
    const firstCtx = first.snapshot.ctx;

    // Warm async hit on unchanged HEAD and unchanged atlas/.
    const second = await readCommittedMapAsync(repo);
    assert.equal(second.ok, true);
    assert.equal(second.snapshot, first.snapshot);
    assert.equal(second.snapshot.ctx, firstCtx);

    // Sync reader shares the exact same validated cache entry.
    const syncHit = readCommittedMap(repo);
    assert.equal(syncHit.ok, true);
    assert.equal(syncHit.snapshot, first.snapshot);

    // Editing a map file invalidates the cached snapshot on the next async read.
    writeFileSync(join(atlas, 'page.json'), JSON.stringify({ generatedAt: '2026-12-02T00:00:00Z', repo: 'updated' }));
    const afterEdit = await readCommittedMapAsync(repo);
    assert.equal(afterEdit.ok, true);
    assert.notEqual(afterEdit.snapshot, first.snapshot);
    assert.equal(afterEdit.snapshot.page.repo, 'updated');

    // Advancing HEAD keeps secondCommit in history; snapshot is still valid and reused.
    writeFileSync(join(repo, 'README.md'), 'third\n');
    gitIn(repo, ['add', 'README.md']);
    gitIn(repo, ['commit', '-m', 'third']);
    const afterChild = await readCommittedMapAsync(repo);
    assert.equal(afterChild.ok, true);
    assert.equal(afterChild.snapshot, afterEdit.snapshot);

    // Resetting HEAD to firstCommit removes secondCommit from HEAD's history while
    // leaving untracked atlas/ untouched on disk.
    gitIn(repo, ['reset', '--hard', firstCommit]);
    const foreign = await readCommittedMapAsync(repo);
    assert.equal(foreign.ok, false);
    assert.equal(foreign.error.code, 'ATLAS_SIDECAR_MAP_FOREIGN');
  });

  it('returns ATLAS_SIDECAR_NO_MAP in readCommittedMapAsync when atlas is a regular file (ENOTDIR/ENOENT parity)', async () => {
    const repo = tmp('atlas-enotdir-async-');
    gitIn(repo, ['init', '-b', 'main']);
    writeFileSync(join(repo, 'README.md'), 'init\n');
    gitIn(repo, ['add', 'README.md']);
    gitIn(repo, ['commit', '-m', 'first']);
    writeFileSync(join(repo, 'atlas'), 'not a directory\n');

    const syncRead = readCommittedMap(repo);
    assert.equal(syncRead.ok, false);
    assert.equal(syncRead.error.code, 'ATLAS_SIDECAR_NO_MAP');

    const asyncRead = await readCommittedMapAsync(repo);
    assert.equal(asyncRead.ok, false);
    assert.equal(asyncRead.error.code, 'ATLAS_SIDECAR_NO_MAP');
  });

  it('evicts least-recently-used entries when exceeding the cache cap', () => {
    const roots = [];
    for (let i = 0; i < 34; i += 1) {
      const root = tmp(`atlas-cache-lru-${i}-`);
      mkdirSync(join(root, 'atlas'));
      writeFileSync(join(root, 'atlas', 'structure.json'), structureFor(COMMIT, { engine: `1.0.${i}` }));
      roots.push(root);
    }

    const first0 = readExportedMap(roots[0]);
    const first1 = readExportedMap(roots[1]);
    assert.equal(first0.ok, true);
    assert.equal(first1.ok, true);

    // Touch roots[0] so roots[1] becomes the least-recently-used entry.
    assert.equal(readExportedMap(roots[0]).snapshot, first0.snapshot);

    // Fill cache beyond SNAPSHOT_CACHE_MAX (32) entries.
    for (let i = 2; i < 34; i += 1) {
      assert.equal(readExportedMap(roots[i]).ok, true);
    }

    // roots[1] was evicted (fresh snapshot object), while the newest entry remains cached.
    const reloaded1 = readExportedMap(roots[1]);
    assert.equal(reloaded1.ok, true);
    assert.notEqual(reloaded1.snapshot, first1.snapshot);

    const latest = readExportedMap(roots[33]);
    assert.equal(latest.ok, true);
    assert.equal(readExportedMap(roots[33]).snapshot, latest.snapshot);
  });
});
