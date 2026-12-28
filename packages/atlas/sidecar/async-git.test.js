import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { gitAsync, upstreamOf, upstreamOfAsync, upstreamsOf, upstreamsOfAsync } from './git.js';
import { fixRoots } from './roots.js';
import { mappedRepository, staleClone } from './test-client.js';
import { createTools } from './tools.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const FIXTURE = resolve(REPO_ROOT, 'fixtures/atlas/sidecar-reach');
const GIT_MODULE = new URL('./git.js', import.meta.url).href;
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
});
