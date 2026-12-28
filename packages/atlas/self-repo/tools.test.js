import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { makeThisRepository } from '../core/fixture-repo.js';
import { assertInventsNothing, committedMap, explainJson } from '../sidecar/test-oracle.js';

/**
 * Self-repository verification for the four committed-map MCP tools on this
 * repository's own tree and committed map.
 */

const CLI = fileURLToPath(new URL('../cli.js', import.meta.url));
const scratch = [];

function git(cwd, args) {
  // This repository's map is a few megabytes, past spawnSync's default buffer.
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${args.join(' ')}\n${result.stderr || String(result.error ?? '')}`);
  return result.stdout.trim();
}

after(() => {
  while (scratch.length > 0) rmSync(scratch.pop(), { recursive: true, force: true });
});

async function connect(cwd) {
  const client = new Client({ name: 'atlas-tools-self-repo-test', version: '0.0.0' }, { capabilities: {} });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [CLI, 'mcp'], cwd, stderr: 'pipe' }));
  await client.listTools();
  return client;
}

async function call(client, name, args) {
  const result = await client.callTool({ name, arguments: args });
  assert.equal(result.isError, undefined, JSON.stringify(result.structuredContent));
  assert.equal(result.content.length, 1);
  return result.structuredContent;
}

describe('the tools on this repository committed map', () => {
  // This repository's tree with a history of its own, so the test runs the
  // same in a shallow clone: the map committed at HEAD, then made again.
  it('answer on this repository from its committed map', async () => {
    const own = makeThisRepository({ prefix: 'atlas-tools-this-' });
    scratch.push(own);
    const source = committedMap(own);
    const client = await connect(own);
    try {
      const path = 'packages/ingest/persist.js';
      assertInventsNothing('atlas_explain', (await call(client, 'atlas_explain', { path })).answer, source, { explained: explainJson(own, path) });
      assertInventsNothing('atlas_overview', (await call(client, 'atlas_overview', {})).answer, source);
      assertInventsNothing('atlas_reach', (await call(client, 'atlas_reach', { paths: ['packages/verify/index.js'] })).answer, source);
      const [, earlier] = git(own, ['log', '--format=%H', '-n', '2', '--', 'atlas/structure.json']).split('\n');
      assert.ok(earlier, 'the map as HEAD committed it, before it was made again');
      const base = JSON.parse(git(own, ['show', `${earlier}:atlas/structure.json`]));
      assertInventsNothing('atlas_changes', (await call(client, 'atlas_changes', { since: earlier })).answer, source, { base });
    } finally {
      await client.close();
    }
  });
});
