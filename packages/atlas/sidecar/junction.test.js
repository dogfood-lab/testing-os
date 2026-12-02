import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { checkoutFingerprint } from './refresh.js';
import { changedFiles, checkoutState } from './freshness.js';
import { git as sidecarGit } from './git.js';
import { commitAll, git } from './test-client.js';

/**
 * Issue #170, item 2: an NTFS directory junction (mklink /J) inside a
 * checkout, untracked. Git for Windows is transparent to a junction (unlike
 * a symbolic link, which it stores and reports as one): `git status
 * --untracked-files=all` descends into it and names the files under it on
 * their own, not the junction itself as one entry. That is pinned below by
 * running the real command sidecar/git.js invokes, exactly as it invokes it.
 *
 * A junction may lead outside the checkout; a path it names still reads as
 * a path under root to anything that does not check where it really leads.
 * freshness.js and refresh.js are checked here never to read through one.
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

function repo() {
  const root = tmp('atlas-junction-repo-');
  git(root, ['init', '-q']);
  writeFileSync(join(root, 'tracked.txt'), 'tracked\n');
  commitAll(root, 'first');
  return root;
}

describe('git status --untracked-files=all on an NTFS directory junction', () => {
  it('descends into an untracked junction and names each file under it, not the junction as one entry', () => {
    const root = repo();
    const outside = tmp('atlas-junction-outside-status-');
    writeFileSync(join(outside, 'secret.txt'), 'one\n');
    dirLink(outside, join(root, 'link'));
    const status = sidecarGit(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames']);
    assert.equal(status.ok, true, status.stderr);
    const entries = String(status.stdout).split('\0').filter(Boolean);
    // Pinned observed behaviour: on Windows (Git for Windows 2.54.0.windows.1),
    // an NTFS directory junction is transparent to `git status --untracked-files=all`,
    // which descends into it and lists each file on its own ("link/secret.txt")
    // rather than the junction as one entry. On POSIX, a directory symlink is a
    // symlink object and git reports it as one entry ("link").
    assert.deepEqual(entries, WINDOWS ? ['?? link/secret.txt'] : ['?? link']);
  });
});

describe('freshness.js never follows a junction outside root', () => {
  it('never keeps a path reached through a junction as part of the checkout', () => {
    const root = repo();
    const commit = git(root, ['rev-parse', 'HEAD']);
    const outside = tmp('atlas-junction-outside-state-');
    writeFileSync(join(outside, 'secret.txt'), 'one\n');
    dirLink(outside, join(root, 'link'));
    const state = checkoutState(root, commit);
    assert.equal(state.uncommitted.has('link/secret.txt'), false, 'a path a junction leads outside root to is never treated as part of the checkout');
    assert.equal(state.uncommitted.has('link'), false, 'a symlink leading outside root is never treated as part of the checkout');
    // A plain untracked file still inside root is unaffected by the check.
    writeFileSync(join(root, 'plain.txt'), 'plain\n');
    const plain = checkoutState(root, commit);
    assert.equal(plain.uncommitted.has('plain.txt'), true);
  });

  /** @pins F-90613bd2 */
  it('never reads through a junction in changedFiles hashAt when a file has a committed change', () => {
    const root = tmp('atlas-junction-hashat-');
    git(root, ['init', '-q']);
    mkdirSync(join(root, 'sub'));
    const mapBytes = 'original-map-bytes\n';
    writeFileSync(join(root, 'sub', 'data.txt'), mapBytes);
    commitAll(root, 'map-commit');
    const mapCommit = git(root, ['rev-parse', 'HEAD']);
    const mapHash = createHash('sha256').update(mapBytes).digest('hex');

    writeFileSync(join(root, 'sub', 'data.txt'), 'committed-change\n');
    commitAll(root, 'after-map');

    const outside = tmp('atlas-junction-outside-hashat-');
    writeFileSync(join(outside, 'data.txt'), mapBytes);
    rmSync(join(root, 'sub'), { recursive: true, force: true });
    dirLink(outside, join(root, 'sub'));

    const state = checkoutState(root, mapCommit);
    assert.equal(state.committed.has('sub/data.txt'), true);
    assert.equal(state.uncommitted.has('sub/data.txt'), false);
    const snapshot = { structure: { boundaries: [{ name: 'sub', files: [{ path: 'sub/data.txt', hash: mapHash }] }] } };
    assert.deepEqual(changedFiles(root, snapshot, state, ['sub/data.txt']), [
      { path: 'sub/data.txt', committed: true, uncommitted: false },
    ]);
  });
});

describe('refresh.js never follows a junction outside root', () => {
  it('never reads what a junction leads to, so a change there never changes the fingerprint', () => {
    const root = repo();
    const outside = tmp('atlas-junction-outside-fingerprint-');
    writeFileSync(join(outside, 'secret.txt'), 'one\n');
    dirLink(outside, join(root, 'link'));
    const before = checkoutFingerprint(root);
    writeFileSync(join(outside, 'secret.txt'), 'two\n');
    assert.equal(checkoutFingerprint(root), before, 'editing what the junction leads to does not change the fingerprint');
    // A genuine change inside root still changes it.
    writeFileSync(join(root, 'plain.txt'), 'plain\n');
    assert.notEqual(checkoutFingerprint(root), before, 'a file added inside root does change the fingerprint');
  });
});
