/**
 * Regression tests for policy YAML loading in `packages/ingest/load-context.js`:
 *   - Explicit `{ schema: yaml.CORE_SCHEMA }` keeps unquoted ISO dates in
 *     `enforcement.review_after` as strings (matching `policy.schema.json` and
 *     sibling loaders in verify/portfolio/findings).
 *   - YAML 1.1 merge keys (`<<`) are not expanded under `CORE_SCHEMA`.
 *   - Files larger than 8 MiB (`MAX_YAML_BYTES`) are rejected via `statSync`
 *     before `readFileSync` buffers them, preserving existing error contracts
 *     for both `loadGlobalPolicy` (throws with path + size limit) and
 *     `loadRepoPolicy` (logs `repo_policy_unreadable` warning and returns
 *     `{ __torn: true, reason, path }`).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';

import { validatePayload } from '@dogfood-lab/schemas';
import {
  loadGlobalPolicy,
  loadRepoPolicy,
  MAX_YAML_BYTES,
} from './load-context.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function makeTempRoot() {
  return mkdtempSync(join(tmpdir(), 'ingest-policy-core-schema-'));
}

function writeGlobalPolicy(root, content) {
  const dir = join(root, 'policies');
  mkdirSync(dir, { recursive: true });
  const filePath = join(dir, 'global-policy.yaml');
  writeFileSync(filePath, content, 'utf-8');
  return filePath;
}

function writeRepoPolicy(root, slug, content) {
  const [org, repo] = slug.split('/');
  const dir = join(root, 'policies', 'repos', org);
  mkdirSync(dir, { recursive: true });
  const filePath = join(dir, `${repo}.yaml`);
  writeFileSync(filePath, content, 'utf-8');
  return filePath;
}

function captureStderr(fn) {
  const captured = [];
  const orig = process.stderr.write.bind(process.stderr);
  process.stderr.write = (chunk) => {
    captured.push(chunk.toString());
    return true;
  };
  try {
    return { result: fn(), captured };
  } finally {
    process.stderr.write = orig;
  }
}

function parseStageEvents(captured) {
  const events = [];
  for (const chunk of captured) {
    for (const line of chunk.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('{')) continue;
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.stage) events.push(parsed);
      } catch { /* ignore non-JSON stderr */ }
    }
  }
  return events;
}

const UNQUOTED_DATE_GLOBAL_POLICY = [
  'policy_version: "1.0.0"',
  'enforcement:',
  '  mode: exempt',
  '  reason: "Temporary exemption pending harness upgrade"',
  '  review_after: 2026-06-01',
  '',
].join('\n');

const UNQUOTED_DATE_REPO_POLICY = [
  'repo: mcp-tool-shop-org/test-repo',
  'policy_version: "1.0.0"',
  'enforcement:',
  '  mode: exempt',
  '  reason: "Temporary exemption pending harness upgrade"',
  '  review_after: 2026-06-01',
  '',
].join('\n');

const MERGE_KEY_GLOBAL_POLICY = [
  '<<: { policy_version: "1.0.0" }',
  '',
].join('\n');

const MERGE_KEY_REPO_POLICY = [
  'repo: mcp-tool-shop-org/test-repo',
  '<<: { policy_version: "1.0.0" }',
  '',
].join('\n');

describe('ingest policy loaders — CORE_SCHEMA and 8 MiB size cap', () => {
  it('exports MAX_YAML_BYTES as 8 MiB (8 * 1024 * 1024)', () => {
    assert.equal(MAX_YAML_BYTES, 8 * 1024 * 1024);
  });

  it('explicitly passes { schema: yaml.CORE_SCHEMA } at every yaml.load call in load-context.js', () => {
    const src = readFileSync(resolve(__dirname, 'load-context.js'), 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '');
    const yamlLoadLines = src
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.includes('yaml.load('));
    assert.equal(yamlLoadLines.length, 3,
      `expected 3 yaml.load calls in load-context.js; found ${yamlLoadLines.length}: ${yamlLoadLines.join(' | ')}`);
    for (const line of yamlLoadLines) {
      assert.match(line, /schema:\s*yaml\.CORE_SCHEMA/,
        `yaml.load call must explicitly specify { schema: yaml.CORE_SCHEMA }: ${line}`);
    }
  });

  describe('unquoted ISO dates in enforcement.review_after', () => {
    it('PRECONDITION: YAML11_SCHEMA coerces unquoted review_after to a Date that fails policy.schema.json', () => {
      const coerced = yaml.load(UNQUOTED_DATE_GLOBAL_POLICY, { schema: yaml.YAML11_SCHEMA });
      assert.ok(coerced.enforcement.review_after instanceof Date,
        'YAML11_SCHEMA must coerce unquoted ISO date to a Date instance');
      const validation = validatePayload('policy', coerced);
      assert.equal(validation.valid, false,
        'Date instance in enforcement.review_after must fail policy.schema.json');
    });

    it('loadGlobalPolicy parses unquoted enforcement.review_after as a string and passes schema validation', (t) => {
      const root = makeTempRoot();
      t.after(() => rmSync(root, { recursive: true, force: true }));
      writeGlobalPolicy(root, UNQUOTED_DATE_GLOBAL_POLICY);

      const parsed = loadGlobalPolicy(root);
      assert.equal(typeof parsed.enforcement.review_after, 'string');
      assert.equal(parsed.enforcement.review_after, '2026-06-01');
      assert.equal(validatePayload('policy', parsed).valid, true);
    });

    it('loadRepoPolicy parses unquoted enforcement.review_after as a string and passes schema validation', (t) => {
      const root = makeTempRoot();
      t.after(() => rmSync(root, { recursive: true, force: true }));
      writeRepoPolicy(root, 'mcp-tool-shop-org/test-repo', UNQUOTED_DATE_REPO_POLICY);

      const parsed = loadRepoPolicy('mcp-tool-shop-org/test-repo', root);
      assert.notEqual(parsed, null);
      assert.notEqual(parsed.__torn, true,
        `expected valid repo policy, got __torn: ${parsed?.reason}`);
      assert.equal(typeof parsed.enforcement.review_after, 'string');
      assert.equal(parsed.enforcement.review_after, '2026-06-01');
      assert.equal(validatePayload('policy', parsed).valid, true);
    });
  });

  describe('YAML 1.1 merge keys (<<) are not expanded', () => {
    it('PRECONDITION: YAML11_SCHEMA expands << so both probe policies become schema-valid', () => {
      const globalMerged = yaml.load(MERGE_KEY_GLOBAL_POLICY, { schema: yaml.YAML11_SCHEMA });
      assert.equal(globalMerged.policy_version, '1.0.0');
      assert.equal(validatePayload('policy', globalMerged).valid, true);

      const repoMerged = yaml.load(MERGE_KEY_REPO_POLICY, { schema: yaml.YAML11_SCHEMA });
      assert.equal(repoMerged.policy_version, '1.0.0');
      assert.equal(validatePayload('policy', repoMerged).valid, true);
    });

    it('loadGlobalPolicy rejects a policy that relies on << merge keys', (t) => {
      const root = makeTempRoot();
      t.after(() => rmSync(root, { recursive: true, force: true }));
      writeGlobalPolicy(root, MERGE_KEY_GLOBAL_POLICY);

      assert.throws(
        () => loadGlobalPolicy(root),
        /Global policy schema-invalid:.*global-policy\.yaml/,
        'loadGlobalPolicy must not expand << merge keys and must fail schema validation',
      );
    });

    it('loadRepoPolicy logs repo_policy_unreadable and returns __torn for a policy using << merge keys', (t) => {
      const root = makeTempRoot();
      t.after(() => rmSync(root, { recursive: true, force: true }));
      const policyPath = writeRepoPolicy(root, 'mcp-tool-shop-org/test-repo', MERGE_KEY_REPO_POLICY);

      const { result, captured } = captureStderr(() =>
        loadRepoPolicy('mcp-tool-shop-org/test-repo', root)
      );

      assert.equal(result.__torn, true);
      assert.equal(result.path, policyPath);
      assert.match(result.reason, /schema-invalid/i);

      const events = parseStageEvents(captured);
      const warn = events.find(e => e.stage === 'warn' && e.kind === 'repo_policy_unreadable');
      assert.ok(warn, 'expected repo_policy_unreadable warn event');
      assert.equal(warn.repo, 'mcp-tool-shop-org/test-repo');
      assert.equal(warn.path, policyPath);
    });
  });

  describe('8 MiB file-size cap enforced before buffering', () => {
    it('loadGlobalPolicy throws with path and size limit when global policy exceeds 8 MiB', (t) => {
      const root = makeTempRoot();
      t.after(() => rmSync(root, { recursive: true, force: true }));
      const policyPath = writeGlobalPolicy(root, 'policy_version: "1.0.0"\n');
      truncateSync(policyPath, MAX_YAML_BYTES + 1);

      try {
        loadGlobalPolicy(root);
        assert.fail('expected loadGlobalPolicy to throw for oversized file');
      } catch (e) {
        assert.match(e.message, /Global policy unreadable:/);
        assert.ok(e.message.includes(policyPath), 'error must include the file path');
        assert.ok(e.message.includes(String(MAX_YAML_BYTES)),
          `error must mention the ${MAX_YAML_BYTES}-byte cap; got: ${e.message}`);
      }
    });

    it('loadRepoPolicy logs repo_policy_unreadable and returns __torn when repo policy exceeds 8 MiB', (t) => {
      const root = makeTempRoot();
      t.after(() => rmSync(root, { recursive: true, force: true }));
      const policyPath = writeRepoPolicy(
        root,
        'mcp-tool-shop-org/test-repo',
        'repo: mcp-tool-shop-org/test-repo\npolicy_version: "1.0.0"\n',
      );
      truncateSync(policyPath, MAX_YAML_BYTES + 1);

      const { result, captured } = captureStderr(() =>
        loadRepoPolicy('mcp-tool-shop-org/test-repo', root)
      );

      assert.equal(result.__torn, true);
      assert.equal(result.path, policyPath);
      assert.ok(result.reason.includes(String(MAX_YAML_BYTES)),
        `__torn reason must mention the ${MAX_YAML_BYTES}-byte cap; got: ${result.reason}`);

      const events = parseStageEvents(captured);
      const warn = events.find(e => e.stage === 'warn' && e.kind === 'repo_policy_unreadable');
      assert.ok(warn, 'expected repo_policy_unreadable warn event for oversized repo policy');
      assert.equal(warn.repo, 'mcp-tool-shop-org/test-repo');
      assert.equal(warn.path, policyPath);
      assert.ok(String(warn.error).includes(String(MAX_YAML_BYTES)),
        `warn error must mention the ${MAX_YAML_BYTES}-byte cap; got: ${warn.error}`);
    });
  });
});
