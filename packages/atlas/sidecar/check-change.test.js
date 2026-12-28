import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { git, mappedRepository, modernMeta, startServer } from './test-client.js';

/**
 * atlas_check_change: the tests and doors a change reaches, what it does to
 * the structure, and whether the map must be regenerated, checked against
 * what atlas check itself says of the same tree; "a full refresh is needed"
 * and nothing else for a change a scoped reading cannot settle; and 20-file
 * truncation on a fixture.
 */

const CLI = fileURLToPath(new URL('../cli.js', import.meta.url));
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const FIXTURE = resolve(REPO_ROOT, 'fixtures/atlas/sidecar-reach');
const scratch = [];

after(() => {
  while (scratch.length > 0) rmSync(scratch.pop(), { recursive: true, force: true });
});

function fresh() {
  const root = mappedRepository(FIXTURE, { together: ['lib/core.js', 'lib/other.js'], prefix: 'atlas-check-change-' });
  scratch.push(root);
  return root;
}

async function check(root, args = {}) {
  const server = startServer({ cwd: root });
  const response = await server.request('tools/call', { name: 'atlas_check_change', arguments: args, _meta: modernMeta() });
  await server.close();
  assert.ok(response.result, JSON.stringify(response));
  assert.equal(response.result.isError, undefined, JSON.stringify(response.result.structuredContent));
  return response.result;
}

function atlasCheck(root) {
  const result = spawnSync(process.execPath, [CLI, 'check'], { cwd: root, encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout };
}

function items(answer, fact) {
  return answer.facts.filter((entry) => entry.fact === fact).flatMap((entry) => entry.items);
}

describe('a change the scoped reading settles', () => {
  it('names a new import between parts and a file in no part, and says the map must be regenerated, as atlas check does', async () => {
    const root = fresh();
    appendFileSync(join(root, 'tools', 'report.js'), "import { label } from '../lib/other.js';\nexport const labelled = label;\n");
    mkdirSync(join(root, 'misc'));
    writeFileSync(join(root, 'misc', 'stray.js'), 'export const stray = 1;\n');
    git(root, ['add', 'misc/stray.js']);
    const { structuredContent } = await check(root);
    const { answer } = structuredContent;
    assert.deepEqual(answer.changed.map((entry) => [entry.path, entry.status]), [['misc/stray.js', 'added'], ['tools/report.js', 'modified']]);
    assert.deepEqual(items(answer, 'partImportsAdded'), [{ from: 'tools', to: 'lib' }]);
    assert.deepEqual(items(answer, 'importsAdded'), [{ path: 'tools/report.js', imports: 'lib/other.js' }]);
    assert.deepEqual(items(answer, 'inNoPart'), ['misc/stray.js']);
    assert.equal(answer.verdict.fullRefresh.needed, false);
    assert.equal(answer.verdict.regenerate.needed, true);
    const checked = atlasCheck(root);
    assert.equal(checked.status, 1, 'atlas check fails on the same tree');
    assert.match(checked.stdout, /^ATLAS_STRUCTURE_DRIFT /m);
    assert.ok(answer.verdict.regenerate.because.some((reason) => reason.includes('ATLAS_STRUCTURE_DRIFT')));
  });

  it('says a change that keeps the structure passes atlas check, and names the tests and doors it reaches', async () => {
    const root = fresh();
    appendFileSync(join(root, 'lib', 'core.js'), 'export const version = 2;\n');
    const { structuredContent, content } = await check(root);
    const { answer } = structuredContent;
    assert.equal(answer.verdict.regenerate.needed, false);
    assert.equal(atlasCheck(root).status, 0, 'atlas check passes on the same tree');
    assert.deepEqual(items(answer, 'tests'), ['app/main.test.js']);
    assert.deepEqual(items(answer, 'reachedThrough'), [{ door: 'CI', through: 'app/main.js' }]);
    assert.deepEqual(items(answer, 'partImportsAdded'), []);
    assert.match(content[0].text, /^Atlas: atlas check passes on this change as it stands; regenerating the map keeps the hashes of the changed files current\.$/m);
  });

  it('carries what reaches each changed code file, as atlas_test_gaps reads it from the map', async () => {
    const root = fresh();
    appendFileSync(join(root, 'lib', 'core.js'), 'export const version = 2;\n');
    const { structuredContent } = await check(root);
    const reach = structuredContent.answer.facts.find((entry) => entry.fact === 'testReach');
    assert.equal(reach.basis, 'parsed');
    assert.deepEqual(reach.items.map((item) => [item.path, item.kind, item.test]), [['lib/core.js', 'imports', 'app/main.test.js']]);
  });

  it('names the failure paths a changed file no test reaches holds as it is now', async () => {
    const root = fresh();
    appendFileSync(join(root, 'tools', 'report.js'), "export function safe(text) {\n  try {\n    return JSON.parse(text);\n  } catch {\n    throw new Error('not JSON');\n  }\n}\n");
    const { structuredContent, content } = await check(root);
    const [entry] = items(structuredContent.answer, 'noTestReaches');
    assert.equal(entry.path, 'tools/report.js');
    assert.deepEqual(entry.failurePaths.map((site) => [site.kind, site.in]), [['catch', 'safe'], ['throw', 'safe']]);
    assert.match(content[0].text, /^Atlas: no test imports or runs tools\/report\.js; it holds 2 failure paths as it is now\.$/m);
  });

  it('finds a writer or reader gained, read from the file as it is and as the map read it', async () => {
    const root = fresh();
    appendFileSync(join(root, 'app', 'main.js'), "import { readFileSync } from 'node:fs';\nexport const state = () => readFileSync('data/state.json', 'utf8');\n");
    const { structuredContent } = await check(root);
    const added = structuredContent.answer.facts.filter((entry) => entry.fact === 'readsAdded');
    assert.deepEqual(added.map((entry) => [entry.basis, entry.source, entry.items]), [['parsed', 're-read', [{ path: 'app/main.js', place: 'data/state.json' }]]]);
    assert.equal(structuredContent.answer.facts.some((entry) => entry.fact === 'writesAdded'), false, 'what did not change is not reported as a change');
  });

  it('takes the files given, changed or not, and follows them to their tests and doors', async () => {
    const root = fresh();
    const { structuredContent } = await check(root, { files: ['lib/core.js'] });
    const { answer } = structuredContent;
    assert.deepEqual(answer.question, { files: ['lib/core.js'], from: 'given' });
    assert.deepEqual(answer.changed, [{ path: 'lib/core.js', status: 'unchanged', committed: false, uncommitted: false, part: 'lib' }]);
    assert.deepEqual(items(answer, 'tests'), ['app/main.test.js']);
    assert.equal(answer.verdict.regenerate.needed, false);
  });
});

describe('a change the scoped reading cannot settle', () => {
  const cases = [
    ['a changed manifest', (root) => appendFileSync(join(root, 'package.json'), '\n'), 'package.json', 'a manifest'],
    ['a changed workflow', (root) => appendFileSync(join(root, '.github', 'workflows', 'ci.yml'), '# note\n'), '.github/workflows/ci.yml', 'a workflow'],
    ['a changed boundary file', (root) => appendFileSync(join(root, 'atlas', 'boundaries.yaml'), '# note\n'), 'atlas/boundaries.yaml', 'the boundary file'],
    ['a deleted file others import', (root) => rmSync(join(root, 'lib', 'core.js')), 'lib/core.js', 'a deleted file'],
    ['a configuration file the engine reads', (root) => writeFileSync(join(root, 'tsconfig.json'), '{}\n'), 'tsconfig.json', 'a configuration file the engine reads'],
  ];
  for (const [name, change, path, why] of cases) {
    it(`says a full refresh is needed for ${name}, and answers nothing else`, async () => {
      const root = fresh();
      change(root);
      appendFileSync(join(root, 'lib', 'other.js'), 'export const also = 1;\n');
      const { structuredContent, content } = await check(root);
      const { answer } = structuredContent;
      assert.equal(answer.verdict.fullRefresh.needed, true);
      assert.deepEqual(answer.verdict.fullRefresh.because, [{ path, why }]);
      assert.deepEqual(answer.facts, [], 'no partial answer passed off as whole');
      assert.match(content[0].text, /^Atlas: a full refresh is needed to answer for this change: /m);
    });
  }
});

describe('20 changed files in a fixture', () => {
  it('cuts the changed list to fit the answer cap and reports changedTotal as 20', async () => {
    const root = fresh();
    const files = Array.from({ length: 20 }, (_, i) => `lib/module-${String(i + 1).padStart(2, '0')}.js`);
    for (const path of files) {
      writeFileSync(join(root, path), "import { run } from './core.js';\nexport function step(value) {\n  if (!value) throw new Error('missing');\n  return run(value);\n}\n");
    }
    git(root, ['add', '-A']);
    git(root, ['-c', 'user.email=atlas@example.com', '-c', 'user.name=atlas', 'commit', '-q', '-m', 'add twenty modules']);
    const mapped = spawnSync(process.execPath, [CLI, 'map'], { cwd: root, encoding: 'utf8' });
    assert.equal(mapped.status, 0, mapped.stdout + mapped.stderr);
    git(root, ['add', '-A']);
    git(root, ['-c', 'user.email=atlas@example.com', '-c', 'user.name=atlas', 'commit', '-q', '-m', 'map twenty modules']);

    for (const path of files) appendFileSync(join(root, path), '\n// changed\n');
    const result = await check(root, { files });
    const { answer } = result.structuredContent;
    assert.equal(answer.changedTotal, 20);
    assert.equal(answer.changedComplete, false);
    assert.ok(answer.changed.length > 0 && answer.changed.length < 20, `expected truncated changed list, got ${answer.changed.length}`);
    assert.equal(answer.verdict.fullRefresh.needed, false);
  });
});

// fixtures/atlas/reach-names: a changed file a test names in a string is
// given with the test that names it, by text, and never as one no test
// reaches.
describe('a change to a file a test names in a string', () => {
  it('gives the named reach, and no failure paths no test reaches', async () => {
    const root = mappedRepository(resolve(REPO_ROOT, 'fixtures/atlas/reach-names'), { prefix: 'atlas-check-named-' });
    scratch.push(root);
    appendFileSync(join(root, 'tools', 'tool_a.py'), "\n\ndef strict(value):\n    if value is None:\n        raise ValueError('no value')\n    return value\n");
    const { structuredContent, content } = await check(root);
    const reach = structuredContent.answer.facts.find((entry) => entry.fact === 'testReach');
    assert.equal(reach.basis, 'text');
    assert.deepEqual(reach.items.map((item) => [item.path, item.kind, item.test]), [['tools/tool_a.py', 'names', 'tests/test_tools.py']]);
    assert.deepEqual(items(structuredContent.answer, 'noTestReaches'), []);
    assert.doesNotMatch(content[0].text, /no test imports or runs tools\/tool_a\.py/);
  });

  /** @pins F-62920ed2 */
  it('never reads or reports files inside a junction or symlink escaping the repository root', async () => {
    const root = fresh();
    const outside = mkdtempSync(join(dirname(root), 'atlas-outside-'));
    scratch.push(outside);
    writeFileSync(join(outside, 'secret.js'), 'export function leaked() { throw new Error("secret-leak"); }\n');
    symlinkSync(outside, join(root, 'link'), process.platform === 'win32' ? 'junction' : 'dir');

    const { structuredContent, content } = await check(root);
    assert.equal(structuredContent.answer.changed.some((entry) => entry.path.startsWith('link')), false);
    assert.doesNotMatch(content[0].text, /secret\.js/);

    const server = startServer({ cwd: root });
    const explicit = await server.request('tools/call', { name: 'atlas_check_change', arguments: { files: ['link/secret.js'] }, _meta: modernMeta() });
    await server.close();
    assert.equal(explicit.result.isError, true);
    assert.equal(explicit.result.structuredContent.error.code, 'ATLAS_EXPLAIN_UNKNOWN_PATH');
  });
});
