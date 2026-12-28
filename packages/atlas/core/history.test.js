import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { withoutGitLocation } from './git-env.js';
import { analyzeHistory, decideFloor, loadHistory, readAuthorship, readCommits } from './history.js';

const roots = [];
const params = {
  windowDays: 180,
  pinnedStart: null,
  changeset: 50,
  changesetFraction: 0.25,
  shared: 10,
  fallenShared: 3,
  qualifyingMinimum: 30,
  strength: 0.5,
  revisions: 5,
};

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop(), { recursive: true, force: true });
});

function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: withoutGitLocation(process.env) });
  if (result.status !== 0) throw new Error(`${args.join(' ')}\n${result.stderr || result.stdout}`);
  return result.stdout.trim();
}

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-history-'));
  roots.push(root);
  git(root, ['init']);
  git(root, ['config', 'core.autocrlf', 'false']);
  return root;
}

function write(root, path, text) {
  const full = join(root, path);
  mkdirSync(join(full, '..'), { recursive: true });
  writeFileSync(full, text);
}

function reachDepth(root) {
  for (let rev = 0; rev < 10; rev += 1) {
    for (let file = 0; file < 20; file += 1) commit(root, { [`keep${file}.js`]: `v${rev}\n` });
  }
}

function commit(root, paths) {
  for (const [path, text] of Object.entries(paths)) write(root, path, text);
  git(root, ['add', '-A']);
  git(root, ['-c', 'user.email=atlas@example.com', '-c', 'user.name=atlas', 'commit', '-m', 'change']);
  return git(root, ['rev-parse', 'HEAD']);
}

describe('git history', () => {
  it('names the trigger that drops the floor', () => {
    assert.equal(decideFloor(29, 20).floorTrigger, 'thin-history');
    assert.match(decideFloor(29, 20).confidenceReason, /fewer than 30 qualifying commits/);
    assert.equal(decideFloor(40, 19).floor, 'fallen');
    assert.equal(decideFloor(40, 19).floorTrigger, 'revision-depth');
    assert.match(decideFloor(40, 19).confidenceReason, /fewer than 20 source files reach 10 revisions/);
    assert.equal(decideFloor(40, 20).floor, 'strong');
    assert.equal(decideFloor(10, 0).floorTrigger, 'both');
  });

  it('moves the floor with hysteresis on the source-file count, from the floor the previous map used', () => {
    // No previous map: the floor falls below twenty, as it always has.
    assert.equal(decideFloor(40, 22).floor, 'strong');
    assert.equal(decideFloor(40, 19).floor, 'fallen');
    // From the strong floor it falls only below twenty.
    assert.equal(decideFloor(40, 20, { priorFloor: 'strong' }).floor, 'strong');
    assert.equal(decideFloor(40, 19, { priorFloor: 'strong' }).floor, 'fallen');
    // From the fallen floor it rises only at twenty-five, and says the band held it.
    const held = decideFloor(40, 22, { priorFloor: 'fallen' });
    assert.deepEqual([held.floor, held.floorTrigger, held.floorHeld, held.sharedFloorUsed], ['fallen', 'revision-depth', true, 3]);
    assert.match(held.confidenceReason, /^fewer than 25 source files reach 10 revisions in the window$/);
    assert.equal(decideFloor(40, 24, { priorFloor: 'fallen' }).floor, 'fallen');
    const risen = decideFloor(40, 25, { priorFloor: 'fallen' });
    assert.deepEqual([risen.floor, risen.floorHeld, risen.sharedFloorUsed], ['strong', false, 10]);
    assert.equal(risen.confidenceReason, 'at least 30 qualifying commits, and at least 25 source files reach 10 revisions');
    // Below twenty the count moved the floor by itself, so the band held nothing.
    assert.equal(decideFloor(40, 12, { priorFloor: 'fallen' }).floorHeld, false);
    // Thin history has no band.
    assert.equal(decideFloor(29, 40, { priorFloor: 'strong' }).floor, 'fallen');
    assert.equal(decideFloor(30, 40, { priorFloor: 'fallen' }).floor, 'strong');
  });

  it('counts every commit toward churn and drops a merge from coupling', () => {
    const root = repo();
    commit(root, { 'a.txt': 'a\n' });
    const branch = git(root, ['branch', '--show-current']);
    git(root, ['checkout', '-b', 'side']);
    commit(root, { 'a.txt': 'a\nmore\n' });
    git(root, ['checkout', branch]);
    const side = git(root, ['rev-parse', 'side']);
    commit(root, { 'b.txt': 'b\n' });
    git(root, ['-c', 'user.email=atlas@example.com', '-c', 'user.name=atlas', 'merge', '--no-ff', side, '-m', 'merge']);
    const merge = git(root, ['rev-parse', 'HEAD']);
    const history = loadHistory(root, params);
    const churn = history.churn.find((file) => file.path === 'a.txt');
    assert.ok(churn.commits >= 3);
    assert.ok(churn.lines >= 2);
    assert.equal(history.qualifyingHashes.includes(merge), false);
  });

  it('drops a commit that touches more files than the cutoff', () => {
    const root = repo();
    const first = {};
    for (let i = 0; i < 200; i += 1) first[`f${i}.txt`] = 'x\n';
    commit(root, first);
    const many = {};
    for (let i = 0; i < 60; i += 1) many[`f${i}.txt`] = 'y\n';
    const big = commit(root, many);
    const history = loadHistory(root, params);
    assert.equal(history.qualifyingHashes.includes(big), false);
    assert.equal(history.appliedChangesetLimit, 50);
  });

  it('drops a commit that touches more than a quarter of a small tree', () => {
    const root = repo();
    for (let i = 0; i < 8; i += 1) commit(root, { [`f${i}.txt`]: 'x\n' });
    const wide = commit(root, { 'f0.txt': 'a\n', 'f1.txt': 'b\n', 'f2.txt': 'c\n' });
    const history = loadHistory(root, params);
    assert.equal(history.qualifyingHashes.includes(wide), false);
    assert.ok(history.appliedChangesetLimit <= 2);
  });

  it('omits a twice-touched file and drops a pair the larger-count measure would keep', () => {
    const fallen = repo();
    const filler = {};
    for (let i = 0; i < 8; i += 1) filler[`pad${i}.txt`] = 'p\n';
    commit(fallen, filler);
    commit(fallen, { 'once.txt': '1\n' });
    commit(fallen, { 'once.txt': '2\n' });
    // a and b each have 5 qualifying commits, 3 of them shared.
    // Dividing by the larger count gives 3/5. The union is 7, so 3/7 is under half.
    for (let i = 0; i < 3; i += 1) commit(fallen, { 'a.txt': `a${i}\n`, 'b.txt': `b${i}\n` });
    commit(fallen, { 'a.txt': 'a-extra\n' });
    commit(fallen, { 'a.txt': 'a-extra-2\n' });
    commit(fallen, { 'b.txt': 'b-extra\n' });
    commit(fallen, { 'b.txt': 'b-extra-2\n' });
    for (let i = 0; i < 4; i += 1) commit(fallen, { 'c.txt': `c${i}\n`, 'd.txt': `d${i}\n` });
    commit(fallen, { 'c.txt': 'c-extra\n' });
    commit(fallen, { 'd.txt': 'd-extra\n' });
    const thin = loadHistory(fallen, params);
    assert.equal(thin.floor, 'fallen');
    assert.equal(thin.sharedFloorUsed, 3);
    assert.equal(thin.pairs.some((pair) => pair.a === 'a.txt' && pair.b === 'b.txt'), false);
    const kept = thin.pairs.find((pair) => pair.a === 'c.txt' && pair.b === 'd.txt');
    assert.equal(kept.either, 6);
    assert.equal(kept.shared, 4);
    assert.equal(thin.pairs.some((pair) => pair.a === 'once.txt' || pair.b === 'once.txt'), false);

    const rich = repo();
    reachDepth(rich);
    const pad = {};
    for (let i = 0; i < 8; i += 1) pad[`pad${i}.txt`] = 'p\n';
    commit(rich, pad);
    for (let i = 0; i < 3; i += 1) commit(rich, { 'a.txt': `a${i}\n`, 'b.txt': `b${i}\n` });
    commit(rich, { 'a.txt': 'a-extra\n' });
    commit(rich, { 'a.txt': 'a-extra-2\n' });
    commit(rich, { 'b.txt': 'b-extra\n' });
    commit(rich, { 'b.txt': 'b-extra-2\n' });
    const strong = loadHistory(rich, params);
    assert.equal(strong.floor, 'strong');
    assert.equal(strong.pairs.some((pair) => pair.a === 'a.txt' && pair.b === 'b.txt'), false);
    assert.equal(strong.confidence ?? strong.floor, 'strong');
  });

  it('stays on the strong floor when a long history has no repeated pairs', () => {
    const root = repo();
    reachDepth(root);
    const history = loadHistory(root, params);
    assert.equal(history.floor, 'strong');
    assert.equal(history.pairs.length, 0);
    assert.ok(history.qualifyingCommits >= 30);
  });

  it('gives a renamed file the history of its old path', () => {
    const root = repo();
    commit(root, { 'a.txt': 'one\n' });
    commit(root, { 'a.txt': 'one\ntwo\n' });
    git(root, ['mv', 'a.txt', 'b.txt']);
    git(root, ['-c', 'user.email=atlas@example.com', '-c', 'user.name=atlas', 'commit', '-m', 'rename']);
    commit(root, { 'b.txt': 'one\ntwo\nthree\n' });
    const history = loadHistory(root, params);
    const churn = history.churn.find((file) => file.path === 'b.txt');
    assert.ok(churn.commits >= 4);
    assert.equal(history.churn.some((file) => file.path === 'a.txt'), false);
  });

  /** @pins F-3025a052 */
  it('sorts churn deterministically across equal and distinct paths', () => {
    const analyzed = analyzeHistory(
      [
        { hash: '1', parents: [], files: [{ path: 'z.js', added: 1, deleted: 0 }, { path: 'a.js', added: 1, deleted: 0 }] },
        { hash: '2', parents: [], files: [{ path: 'm.js', added: 2, deleted: 1 }, { path: 'a.js', added: 1, deleted: 0 }] },
      ],
      { ...params, inScope: 3 },
    );
    assert.deepEqual(analyzed.churn.map((entry) => entry.path), ['a.js', 'm.js', 'z.js']);
  });

  /** @pins F-06ad92de */
  it('rejects option-like or malformed start values in readCommits and readAuthorship without writing files', () => {
    const root = repo();
    commit(root, { 'a.js': 'v1\n' });
    commit(root, { 'b.js': 'v2\n' });
    const commits = readCommits(root, { start: 'HEAD~1' });
    assert.equal(commits.length, 1);
    assert.equal(commits[0].files[0].path, 'b.js');
    const authored = readAuthorship(root, { start: 'HEAD~1' });
    assert.equal(authored.commits.length, 1);
    assert.deepEqual(authored.commits[0].paths, ['b.js']);

    const injected = join(root, 'injected.txt');
    for (const badStart of [`--output=${injected}`, '-n1', ' --output=evil', 'HEAD --output=evil', 'HEAD\n--output=evil', 'a..b']) {
      assert.equal(readCommits(root, { start: badStart }), null, JSON.stringify(badStart));
      assert.equal(readAuthorship(root, { start: badStart }), null, JSON.stringify(badStart));
      assert.equal(existsSync(injected), false, `git log must not write ${injected}`);
    }
  });

  it('matches reference all-pairs coupling across varied commit sizes, ties, renames, custom thresholds, duplicate hashes, and non-positive floors', () => {
    function referencePairs(commits, options) {
      const changeset = options.changeset ?? 50;
      const fraction = options.changesetFraction ?? 0.25;
      const sharedFloor = options.shared ?? 10;
      const strengthFloor = options.strength ?? 0.5;
      const revisionFloor = options.revisions ?? 5;
      const limit = Math.min(changeset, options.inScope * fraction);
      const qualifying = commits.filter((c) => c.parents.length <= 1 && c.files.length <= limit);
      const touches = new Map();
      for (const commit of qualifying) {
        for (const file of commit.files) {
          if (!touches.has(file.path)) touches.set(file.path, new Set());
          touches.get(file.path).add(commit.hash);
        }
      }
      const sourceExt = ['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.mts', '.cts', '.py', '.rs', '.gd'];
      let sourceFilesReachingStrongFloor = 0;
      for (const [path, set] of touches) {
        const base = String(path).slice(Math.max(String(path).lastIndexOf('/'), String(path).lastIndexOf('\\')) + 1).toLowerCase();
        if (sourceExt.some((ext) => base.endsWith(ext)) && set.size >= sharedFloor) sourceFilesReachingStrongFloor += 1;
      }
      const floorUsed = decideFloor(qualifying.length, sourceFilesReachingStrongFloor, options).sharedFloorUsed;
      const eligible = [...touches.entries()].filter(([, set]) => set.size >= revisionFloor);
      const expected = [];
      for (let i = 0; i < eligible.length; i += 1) {
        for (let j = i + 1; j < eligible.length; j += 1) {
          const [left, leftSet] = eligible[i];
          const [right, rightSet] = eligible[j];
          let shared = 0;
          for (const hash of leftSet) if (rightSet.has(hash)) shared += 1;
          const denominator = leftSet.size + rightSet.size - shared;
          const strength = denominator === 0 ? 0 : shared / denominator;
          if (shared < floorUsed || strength < strengthFloor) continue;
          const a = left < right ? left : right;
          const b = left < right ? right : left;
          expected.push({ a, b, shared, either: denominator, strength: Math.round(strength * 1e6) / 1e6 });
        }
      }
      expected.sort((a, b) => (a.a < b.a ? -1 : a.a > b.a ? 1 : a.b < b.b ? -1 : a.b > b.b ? 1 : 0));
      return expected;
    }

    const mkFiles = (paths) => paths.map((path) => ({ path, added: 1, deleted: 0 }));

    // Varied commit sizes (0, 1, 2, 4, >limit), merges, ties, non-source files,
    // delimiter-bearing paths, duplicate commit hashes (identical and split file sets),
    // and duplicate file paths within a commit.
    const synthetic = [
      { hash: 'empty', parents: [], files: [] },
      { hash: 'merge', parents: ['p1', 'p2'], files: mkFiles(['a.js', 'b.js']) },
      { hash: 'too-wide', parents: [], files: mkFiles(['a.js', 'b.js', 'c.js', 'd.js', 'e.js', 'f.js', 'g.js']) },
      // Duplicate hash with identical files + duplicate path within commit.
      { hash: 'dup-same', parents: [], files: mkFiles(['a.js', 'a.js', 'b.js', 'doc|1.md']) },
      { hash: 'dup-same', parents: [], files: mkFiles(['a.js', 'b.js', 'doc|1.md']) },
      // Duplicate hash with disjoint/overlapping files.
      { hash: 'dup-split', parents: [], files: mkFiles(['a.js', 'dir/x\0y.js']) },
      { hash: 'dup-split', parents: [], files: mkFiles(['b.js', 'dir/x\0y.js', 'z:1.txt']) },
      // Regular commits producing ties and varied strengths.
      { hash: 'c1', parents: [], files: mkFiles(['a.js', 'b.js', 'doc|1.md']) },
      { hash: 'c2', parents: [], files: mkFiles(['a.js', 'b.js', 'dir/x\0y.js']) },
      { hash: 'c3', parents: [], files: mkFiles(['a.js', 'b.js', 'z:1.txt']) },
      { hash: 'c4', parents: [], files: mkFiles(['a.js', 'doc|1.md', 'z:1.txt']) },
      { hash: 'c5', parents: [], files: mkFiles(['b.js', 'doc|1.md', 'z:1.txt']) },
      { hash: 'c6', parents: [], files: mkFiles(['dir/x\0y.js', 'z:1.txt']) },
      { hash: 'c7', parents: [], files: mkFiles(['solo.js']) },
      { hash: 'c8', parents: [], files: mkFiles(['dir/x\0y.js', 'doc|1.md']) },
    ];

    const optionSets = [
      { ...params, inScope: 24, revisions: 3, fallenShared: 2, strength: 0.4 },
      { ...params, inScope: 24, revisions: 2, fallenShared: 1, strength: 0.25 },
      { ...params, inScope: 24, revisions: 3, fallenShared: 3, strength: 0.5 },
      // Degenerate floorUsed <= 0 cases that allow shared === 0.
      { ...params, inScope: 24, revisions: 2, fallenShared: 0, strength: 0 },
      { ...params, inScope: 24, revisions: 2, fallenShared: -1, strength: -0.5 },
      { ...params, inScope: 24, revisions: 2, fallenShared: 0, strength: 0.5 },
    ];

    for (const opts of optionSets) {
      const actual = analyzeHistory(synthetic, opts);
      const expected = referencePairs(synthetic, opts);
      assert.deepEqual(actual.pairs, expected, `mismatch for options ${JSON.stringify(opts)}`);
    }

    // Rename tracking via real git repo: verify renamed file coupling matches reference.
    const root = repo();
    const pad = {};
    for (let i = 0; i < 12; i += 1) pad[`pad${i}.txt`] = 'p\n';
    commit(root, pad);
    for (let i = 0; i < 3; i += 1) commit(root, { 'old.js': `v${i}\n`, 'peer.js': `p${i}\n` });
    git(root, ['mv', 'old.js', 'new.js']);
    git(root, ['-c', 'user.email=atlas@example.com', '-c', 'user.name=atlas', 'commit', '-m', 'rename']);
    for (let i = 0; i < 3; i += 1) commit(root, { 'new.js': `nv${i}\n`, 'peer.js': `np${i}\n` });
    const repoCommits = readCommits(root);
    const repoOpts = { ...params, inScope: 20, revisions: 5, fallenShared: 3, strength: 0.5 };
    const renamedActual = analyzeHistory(repoCommits, repoOpts);
    const renamedExpected = referencePairs(repoCommits, repoOpts);
    assert.deepEqual(renamedActual.pairs, renamedExpected);
    assert.ok(renamedActual.pairs.some((pair) => pair.a === 'new.js' && pair.b === 'peer.js' && pair.shared === 6));
  });

  it('scales linearly on 3000 eligible files with 4 files per commit', () => {
    const fileCount = 3000;
    const filesPerCommit = 4;
    const commitsPerFile = 8;
    const commitCount = (fileCount * commitsPerFile) / filesPerCommit;
    const commits = [];
    for (let k = 0; k < commitCount; k += 1) {
      const base = (k * filesPerCommit) % fileCount;
      const files = [];
      for (let j = 0; j < filesPerCommit; j += 1) {
        const idx = (base + j) % fileCount;
        files.push({ path: `src/file-${String(idx).padStart(4, '0')}.js`, added: 1, deleted: 0 });
      }
      commits.push({ hash: `commit-${k}`, parents: [], files });
    }
    const opts = { ...params, inScope: fileCount };
    const start = performance.now();
    const result = analyzeHistory(commits, opts);
    const elapsedMs = performance.now() - start;

    assert.equal(result.qualifyingCommits, commitCount);
    assert.equal(result.pairs.length, (fileCount / filesPerCommit) * ((filesPerCommit * (filesPerCommit - 1)) / 2));
    assert.ok(elapsedMs < 500, `expected analyzeHistory on F=${fileCount} to complete under 500ms, took ${elapsedMs.toFixed(1)}ms`);
  });
});
