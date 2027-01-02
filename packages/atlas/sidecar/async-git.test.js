import { spawnSync } from 'node:child_process';
import { appendFileSync, chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { escapesRootAsync, textAttributes, textAttributesAsync } from '../core/text.js';
import { changedAgainstMapAsync } from './check-change-tool.js';
import { changedFilesAsync, checkoutStateAsync, scopePathspecs, stateAtAsync } from './freshness.js';
import { gitAsync, headAsync, trackedAt, trackedAtAsync, upstreamOf, upstreamOfAsync, upstreamsOf, upstreamsOfAsync } from './git.js';
import { readCommittedMapAsync } from './map.js';
import { checkoutFingerprint, checkoutFingerprintAsync, createRefresher } from './refresh.js';
import { fixRoots } from './roots.js';
import { commitAll, mappedRepository, staleClone } from './test-client.js';
import { createTools } from './tools.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const FIXTURE = resolve(REPO_ROOT, 'fixtures/atlas/sidecar-reach');
const GIT_MODULE = new URL('./git.js', import.meta.url).href;
const TOOLS_MODULE = new URL('./tools.js', import.meta.url).href;
const ROOTS_MODULE = new URL('./roots.js', import.meta.url).href;
const scratch = [];

after(() => {
  while (scratch.length > 0) rmSync(scratch.pop(), { recursive: true, force: true });
});

function resolveRealGit() {
  const probe = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['git'], { encoding: 'utf8' });
  assert.equal(probe.status, 0, 'git must be on PATH');
  return probe.stdout.trim().split(/\r?\n/)[0];
}

describe('async sidecar git reads', () => {
  it('refuses non-read git commands in gitAsync just like git()', async () => {
    for (const command of ['commit', 'add', 'checkout', 'reset', 'fetch', 'gc', 'update-index', 'config']) {
      await assert.rejects(() => gitAsync(REPO_ROOT, [command]), /is not a read command/, `gitAsync ${command} is refused`);
    }
  });

  it('keeps the event loop responsive so a 1 ms timer fires during callTool', async () => {
    const repo = mappedRepository(FIXTURE, { prefix: 'atlas-async-timer-' });
    scratch.push(repo);
    const tools = createTools();
    try {
      const fixed = fixRoots({ cwd: repo, clientDirs: [], repos: null });
      let timerFiredAt = null;
      const startedAt = performance.now();
      const timer = new Promise((done) => {
        setTimeout(() => {
          timerFiredAt = performance.now();
          done();
        }, 1);
      });
      const result = await tools.callTool('atlas_overview', {}, { fixed, cwd: repo });
      const finishedAt = performance.now();
      await timer;
      assert.notEqual(result.isError, true, result.content[0].text);
      assert.ok(timerFiredAt != null, '1 ms timer fired');
      assert.ok(timerFiredAt < finishedAt, `expected 1 ms timer (${(timerFiredAt - startedAt).toFixed(1)} ms) to fire before callTool finished (${(finishedAt - startedAt).toFixed(1)} ms)`);
    } finally {
      await tools.stop();
    }
  });

  it('short-circuits upstreamOf and upstreamOfAsync after @{u} resolves without probing origin/HEAD', async (t) => {
    const stale = staleClone(FIXTURE);
    scratch.push(stale.base);
    // Verify sync and async agree on the resolved upstream.
    assert.deepEqual(await upstreamOfAsync(stale.clone), upstreamOf(stale.clone));
    assert.deepEqual(await upstreamsOfAsync(stale.clone), upstreamsOf(stale.clone));
    assert.equal((await upstreamOfAsync(stale.clone))?.name, 'origin/main');

    if (process.platform === 'win32') return t.skip('PATH shell shim check runs on POSIX CI');

    const binDir = mkdtempSync(join(tmpdir(), 'atlas-git-shim-'));
    scratch.push(binDir);
    const logFile = join(binDir, 'git-calls.log');
    const realGit = resolveRealGit();
    const shim = join(binDir, 'git');
    writeFileSync(shim, `#!/bin/sh\nprintf '%s\\n' "$*" >> "${logFile}"\nexec "${realGit}" "$@"\n`);
    chmodSync(shim, 0o755);

    const run = (expr) => {
      writeFileSync(logFile, '');
      const child = spawnSync(process.execPath, ['--input-type=module', '-e', `import * as g from ${JSON.stringify(GIT_MODULE)}; ${expr}`], {
        env: { ...process.env, PATH: `${binDir}:${process.env.PATH ?? ''}` },
        encoding: 'utf8',
      });
      assert.equal(child.status, 0, child.stderr);
      return readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean);
    };

    const asyncCalls = run(`await g.upstreamOfAsync(${JSON.stringify(stale.clone)});`);
    assert.ok(asyncCalls.some((line) => line.includes('@{u}')), 'upstreamOfAsync probes @{u}');
    assert.ok(!asyncCalls.some((line) => line.includes('origin/HEAD')), `upstreamOfAsync should skip origin/HEAD when @{u} resolves, got:\n${asyncCalls.join('\n')}`);

    const syncCalls = run(`g.upstreamOf(${JSON.stringify(stale.clone)});`);
    assert.ok(syncCalls.some((line) => line.includes('@{u}')), 'upstreamOf probes @{u}');
    assert.ok(!syncCalls.some((line) => line.includes('origin/HEAD')), `upstreamOf should skip origin/HEAD when @{u} resolves, got:\n${syncCalls.join('\n')}`);

    const allCalls = run(`await g.upstreamsOfAsync(${JSON.stringify(stale.clone)});`);
    assert.ok(allCalls.some((line) => line.includes('@{u}')), 'upstreamsOfAsync probes @{u}');
    assert.ok(allCalls.some((line) => line.includes('origin/HEAD')), 'upstreamsOfAsync still probes origin/HEAD');
  });

  it('preserves exact fixed.roots ordering in atlas_repos when roots complete out of order', async () => {
    const smallA = mappedRepository(FIXTURE, { prefix: 'atlas-order-a-' });
    const smallB = mappedRepository(FIXTURE, { prefix: 'atlas-order-b-' });
    const exported = mkdtempSync(join(tmpdir(), 'atlas-order-exp-'));
    mkdirSync(join(exported, 'atlas'), { recursive: true });
    writeFileSync(join(exported, 'atlas', 'structure.json'), readFileSync(join(smallA, 'atlas', 'structure.json'), 'utf8'));
    scratch.push(smallA, smallB, exported);

    // Interleave the large repository (REPO_ROOT) with small and exported roots so
    // the faster roots settle before the slower ones.
    const orderedPaths = [REPO_ROOT, smallA, exported, smallB];
    const fixed = fixRoots({
      cwd: REPO_ROOT,
      clientDirs: orderedPaths,
      repos: null,
    });
    const tools = createTools();
    try {
      const result = await tools.callTool('atlas_repos', {}, { fixed, cwd: REPO_ROOT });
      assert.notEqual(result.isError, true, result.content[0].text);
      const items = result.structuredContent.answer.facts[0].items;
      assert.deepEqual(
        items.map((item) => item.name),
        fixed.roots.map((root) => root.name),
        'atlas_repos items match fixed.roots order',
      );
      assert.deepEqual(
        items.map((item) => item.path),
        fixed.roots.map((root) => root.real),
        'atlas_repos paths match fixed.roots order',
      );
    } finally {
      await tools.stop();
    }
  });

  it('normalizes, deduplicates, collapses ancestors, and falls back safely in scopePathspecs', () => {
    assert.deepEqual(scopePathspecs(null), { empty: false, pathspecs: null });
    assert.deepEqual(scopePathspecs([]), { empty: true, pathspecs: null });
    assert.deepEqual(scopePathspecs(['atlas/structure.json', 'atlas/page.json']), { empty: true, pathspecs: null });
    assert.deepEqual(scopePathspecs(['atlas/boundaries.yaml'], { keepBoundaryFile: true }), {
      empty: false,
      pathspecs: [':(literal)atlas/boundaries.yaml'],
    });
    assert.deepEqual(scopePathspecs(['lib/', 'lib/core.js', 'lib/other.js', 'lib-extra/a.js']), {
      empty: false,
      pathspecs: [':(literal)lib', ':(literal)lib-extra/a.js'],
    });
    assert.deepEqual(scopePathspecs(['../outside.js']), { empty: false, pathspecs: null });
    assert.deepEqual(scopePathspecs(['/abs/path.js']), { empty: false, pathspecs: null });
    const many = Array.from({ length: 130 }, (_, i) => `dir/file-${i}.js`);
    assert.deepEqual(scopePathspecs(many), { empty: false, pathspecs: null });
  });

  it('scopes checkoutStateAsync and stateAtAsync to the requested paths and skips git when empty', async () => {
    const repo = mappedRepository(FIXTURE, { prefix: 'atlas-scoped-fresh-' });
    scratch.push(repo);
    const read = await readCommittedMapAsync(repo);
    assert.equal(read.ok, true);
    const mapCommit = read.snapshot.commit;

    // Modify two unrelated files: one committed, one uncommitted.
    appendFileSync(join(repo, 'tools', 'report.js'), '// committed edit\n');
    commitAll(repo, 'edit report');
    const headCommit = await headAsync(repo);
    appendFileSync(join(repo, 'lib', 'other.js'), '// uncommitted edit\n');

    // Empty path list skips both status and diff while still returning HEAD.
    const emptyState = await checkoutStateAsync(repo, mapCommit, { paths: [] });
    assert.equal(emptyState.head, headCommit);
    assert.equal(emptyState.committed.size, 0);
    assert.equal(emptyState.uncommitted.size, 0);

    // Scoped to lib/core.js sees neither tools/report.js nor lib/other.js.
    const narrow = await checkoutStateAsync(repo, mapCommit, { paths: ['lib/core.js'] });
    assert.equal(narrow.head, headCommit);
    assert.equal(narrow.committed.size, 0);
    assert.equal(narrow.uncommitted.size, 0);

    // Scoped to lib/other.js sees lib/other.js uncommitted, not tools/report.js.
    const onlyOther = await checkoutStateAsync(repo, mapCommit, { paths: ['lib/other.js'] });
    assert.equal(onlyOther.committed.has('tools/report.js'), false);
    assert.equal(onlyOther.uncommitted.has('lib/other.js'), true);

    // Scoped to tools/ sees committed tools/report.js, not lib/other.js.
    const onlyTools = await checkoutStateAsync(repo, mapCommit, { paths: ['tools'] });
    assert.equal(onlyTools.committed.has('tools/report.js'), true);
    assert.equal(onlyTools.uncommitted.size, 0);

    // stateAtAsync also scopes git diff to the requested paths.
    const atCore = await stateAtAsync(repo, mapCommit, headCommit, { paths: ['lib/core.js'] });
    assert.equal(atCore.committed.size, 0);
    const atReport = await stateAtAsync(repo, mapCommit, headCommit, { paths: ['tools/report.js'] });
    assert.equal(atReport.committed.has('tools/report.js'), true);
    const atEmpty = await stateAtAsync(repo, mapCommit, headCommit, { paths: [] });
    assert.equal(atEmpty.committed.size, 0);
  });

  it('keeps the event loop responsive during atlas_check_change, atlas_refresh, and atlas_changes', async () => {
    const repo = mappedRepository(FIXTURE, { prefix: 'atlas-async-tools-' });
    scratch.push(repo);
    const cache = mkdtempSync(join(tmpdir(), 'atlas-async-cache-'));
    scratch.push(cache);
    appendFileSync(join(repo, 'lib', 'core.js'), '// edit for async check\n');
    const headCommit = await headAsync(repo);

    const refresher = createRefresher({ env: { LOCALAPPDATA: cache, XDG_CACHE_HOME: cache } });
    const tools = createTools({ refresher });
    try {
      const fixed = fixRoots({ cwd: repo, clientDirs: [], repos: null });

      for (const [name, args] of [
        ['atlas_check_change', {}],
        ['atlas_check_change', { files: ['lib/core.js'] }],
        ['atlas_changes', { since: headCommit }],
        ['atlas_refresh', {}],
      ]) {
        let timerFiredAt = null;
        const timer = new Promise((done) => {
          setTimeout(() => {
            timerFiredAt = performance.now();
            done();
          }, 1);
        });
        const result = await tools.callTool(name, args, { fixed, cwd: repo });
        const finishedAt = performance.now();
        await timer;
        assert.notEqual(result.isError, true, `${name}: ${result.content[0].text}`);
        assert.ok(timerFiredAt != null && timerFiredAt <= finishedAt + 5, `1 ms timer fired while ${name} ran`);
      }

      // Concurrent atlas_explain + atlas_check_change settle cleanly together.
      const [explained, checked, failedExplain] = await Promise.all([
        tools.callTool('atlas_explain', { path: 'lib/core.js' }, { fixed, cwd: repo }),
        tools.callTool('atlas_check_change', { files: ['lib/core.js'] }, { fixed, cwd: repo }),
        tools.callTool('atlas_explain', { path: 'does/not/exist.js' }, { fixed, cwd: repo }),
      ]);
      assert.notEqual(explained.isError, true);
      assert.notEqual(checked.isError, true);
      assert.equal(failedExplain.isError, true);
      assert.equal(failedExplain.structuredContent.error.code, 'ATLAS_EXPLAIN_UNKNOWN_PATH');
      assert.deepEqual(explained.structuredContent.atlas.checkout.changed, [{ path: 'lib/core.js', committed: false, uncommitted: true }]);
    } finally {
      await tools.stop();
    }
  });

  it('matches sync and async helpers for fingerprint, attributes, escapesRoot, trackedAt, and changedAgainstMap', async () => {
    const repo = mappedRepository(FIXTURE, { prefix: 'atlas-async-parity-' });
    scratch.push(repo);
    writeFileSync(join(repo, '.gitattributes'), '*.js text eol=lf\n');
    appendFileSync(join(repo, 'lib', 'core.js'), '// parity edit\n');
    const headCommit = await headAsync(repo);
    const read = await readCommittedMapAsync(repo);
    assert.equal(read.ok, true);

    assert.equal(await checkoutFingerprintAsync(repo), checkoutFingerprint(repo));
    assert.equal(await escapesRootAsync(repo, 'lib/core.js'), false);
    assert.equal(await escapesRootAsync(repo, '../outside.js'), true);
    assert.deepEqual(
      await textAttributesAsync(repo, ['.gitattributes', 'lib/core.js']),
      textAttributes(repo, ['.gitattributes', 'lib/core.js']),
    );
    assert.deepEqual(await trackedAtAsync(repo, headCommit), trackedAt(repo, headCommit));

    // changedAgainstMapAsync with explicit files scopes state and ignores unrelated edits.
    appendFileSync(join(repo, 'tools', 'report.js'), '// unrelated dirty file\n');
    const scoped = await changedAgainstMapAsync(repo, read.snapshot, ['lib/core.js']);
    assert.equal(scoped.state.scoped, true);
    assert.equal(scoped.state.uncommitted.has('lib/core.js'), true);
    assert.equal(scoped.state.uncommitted.has('tools/report.js'), false);
    const full = await changedAgainstMapAsync(repo, read.snapshot, null);
    assert.equal(full.state.scoped, false);
    assert.equal(full.state.uncommitted.has('tools/report.js'), true);

    const changed = await changedFilesAsync(repo, read.snapshot, full.state, ['lib/core.js', 'tools/report.js', 'lib', 'tools', 'unrelated']);
    assert.deepEqual(changed, [
      { path: 'lib/core.js', committed: false, uncommitted: true },
      { path: 'tools/report.js', committed: false, uncommitted: true },
      { path: 'lib', committed: false, uncommitted: true },
      { path: 'tools', committed: false, uncommitted: true },
    ]);

    // [f20cba36] Linear prefix index scales cleanly for large path/change sets (no quadratic scan).
    const bigUncommitted = new Map();
    for (let i = 0; i < 2000; i += 1) bigUncommitted.set(`pkg${i % 40}/dir${i % 10}/file_${i}.js`, 'M');
    const bigPaths = Array.from({ length: 1500 }, (_, i) => `pkg${i % 40}/dir${i % 10}/missing_${i}.js`);
    bigPaths.push('pkg0/dir0');
    const bigState = { ...full.state, committed: new Set(), uncommitted: bigUncommitted };
    const t0 = performance.now();
    const bigOut = await changedFilesAsync(repo, read.snapshot, bigState, bigPaths);
    const elapsedMs = performance.now() - t0;
    assert.deepEqual(bigOut, [{ path: 'pkg0/dir0', committed: false, uncommitted: true }]);
    assert.ok(elapsedMs < 250, `expected indexed changedFilesAsync < 250ms, got ${elapsedMs.toFixed(1)}ms`);
  });

  it('avoids unscoped git status on explain/failed calls and runs only one git status on atlas_check_change', (t) => {
    if (process.platform === 'win32') return t.skip('PATH shell shim check runs on POSIX CI');

    const repo = mappedRepository(FIXTURE, { prefix: 'atlas-git-counts-' });
    scratch.push(repo);
    appendFileSync(join(repo, 'lib', 'core.js'), '// edit\n');

    const binDir = mkdtempSync(join(tmpdir(), 'atlas-git-count-shim-'));
    scratch.push(binDir);
    const logFile = join(binDir, 'git-calls.log');
    const realGit = resolveRealGit();
    const shim = join(binDir, 'git');
    writeFileSync(shim, `#!/bin/sh\nprintf '%s\\n' "$*" >> "${logFile}"\nexec "${realGit}" "$@"\n`);
    chmodSync(shim, 0o755);

    const runCall = (name, args) => {
      writeFileSync(logFile, '');
      const script = [
        `import { createTools } from ${JSON.stringify(TOOLS_MODULE)};`,
        `import { fixRoots } from ${JSON.stringify(ROOTS_MODULE)};`,
        `const tools = createTools();`,
        `const fixed = fixRoots({ cwd: ${JSON.stringify(repo)}, clientDirs: [], repos: null });`,
        `await tools.callTool(${JSON.stringify(name)}, ${JSON.stringify(args)}, { fixed, cwd: ${JSON.stringify(repo)} });`,
        `await tools.stop();`,
      ].join(' ');
      const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
        env: { ...process.env, PATH: `${binDir}:${process.env.PATH ?? ''}` },
        encoding: 'utf8',
      });
      assert.equal(child.status, 0, child.stderr);
      return readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean);
    };

    const statusCalls = (lines) => lines.filter((line) => line.includes(' status --porcelain=v1 '));

    // Failed tool call: zero git status calls.
    const failedCalls = statusCalls(runCall('atlas_explain', { path: 'no/such/file.js' }));
    assert.equal(failedCalls.length, 0, `failed atlas_explain should not run git status, got:\n${failedCalls.join('\n')}`);

    // Narrow atlas_explain: git status is path-scoped with -- :(literal).
    const explainCalls = statusCalls(runCall('atlas_explain', { path: 'lib/core.js' }));
    assert.equal(explainCalls.length, 1, `expected 1 scoped git status, got:\n${explainCalls.join('\n')}`);
    assert.ok(explainCalls[0].includes(' -- :(literal)'), `expected path-scoped git status, got: ${explainCalls[0]}`);

    // atlas_check_change without files: single git status pass (no duplicate scan).
    const checkAllCalls = statusCalls(runCall('atlas_check_change', {}));
    assert.equal(checkAllCalls.length, 1, `expected single git status on atlas_check_change, got:\n${checkAllCalls.join('\n')}`);

    // atlas_check_change with explicit files: never runs unscoped git status.
    const checkScopedCalls = statusCalls(runCall('atlas_check_change', { files: ['lib/core.js'] }));
    assert.ok(checkScopedCalls.length >= 1 && checkScopedCalls.every((line) => line.includes(' -- :(literal)')),
      `expected only path-scoped git status calls, got:\n${checkScopedCalls.join('\n')}`);
  });
});
