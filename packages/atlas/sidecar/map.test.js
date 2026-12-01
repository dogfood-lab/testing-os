import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { readExportedMap } from './map.js';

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
