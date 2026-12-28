import { appendFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { makeThisRepository } from '../core/fixture-repo.js';
import { modernMeta, startServer } from '../sidecar/test-client.js';

/**
 * Self-repository verification for atlas_check_change: measures and validates
 * scoped checking over 20 changed source files of this repository.
 */

const scratch = [];

after(() => {
  while (scratch.length > 0) rmSync(scratch.pop(), { recursive: true, force: true });
});

async function check(root, args = {}) {
  const server = startServer({ cwd: root });
  const response = await server.request('tools/call', { name: 'atlas_check_change', arguments: args, _meta: modernMeta() });
  await server.close();
  assert.ok(response.result, JSON.stringify(response));
  assert.equal(response.result.isError, undefined, JSON.stringify(response.result.structuredContent));
  return response.result;
}

describe('the time atlas_check_change takes on 20 changed files of this repository', () => {
  it('is measured and reported', async (t) => {
    // This repository's tree with a history of its own, mapped, so a shallow
    // clone runs the timing as a full one does.
    const clone = makeThisRepository({ prefix: 'atlas-check-speed-' });
    scratch.push(clone);
    const structure = JSON.parse(readFileSync(join(clone, 'atlas', 'structure.json'), 'utf8'));
    // Twenty source files the map holds, spread over the packages, each
    // changed by a line.
    const candidates = structure.boundaries.filter((boundary) => boundary.role === 'code')
      .flatMap((boundary) => boundary.files.map((file) => file.path))
      .filter((path) => path.startsWith('packages/') && /\.(js|mjs|ts)$/.test(path) && !/\.test\.|\/fixtures\//.test(path)).sort();
    const step = Math.floor(candidates.length / 20);
    const files = Array.from({ length: 20 }, (_, i) => candidates[i * step]);
    for (const path of files) appendFileSync(join(clone, path), '\n// changed for the timing\n');
    const started = Date.now();
    const result = await check(clone, { files });
    const elapsed = Date.now() - started;
    t.diagnostic(`atlas_check_change on 20 changed files of this repository: ${elapsed} ms, server start and exit included`);
    // The answer is cut to its size, so the count stands beside the list.
    const { answer } = result.structuredContent;
    assert.equal(answer.changedTotal ?? answer.changed.length, 20);
    assert.equal(answer.verdict.fullRefresh.needed, false);
  });
});
