import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadWorkspaces,
  findProductionCycles,
  topoSortPublishable,
  findUndeclaredImports,
  checkWorkspaceGraph,
} from './check-workspace-graph.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');

function writeWorkspace(root, dirName, pkg, files = {}) {
  const dir = join(root, 'packages', dirName);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
}

test('live repository has zero production cycles and zero undeclared imports', () => {
  const result = checkWorkspaceGraph(repoRoot);
  assert.deepEqual(result.cycles, []);
  assert.deepEqual(result.undeclared, []);
  assert.equal(result.ok, true);
});

test('live repository topological publish order places leaf packages first', () => {
  const workspaces = loadWorkspaces(repoRoot);
  const ordered = topoSortPublishable(workspaces);
  const names = ordered.map((w) => w.name);

  assert.ok(names.includes('@dogfood-lab/shared'));
  assert.ok(names.includes('@dogfood-lab/schemas'));
  assert.ok(!names.includes('@dogfood-lab/portfolio'), 'private workspace must not be in publish order');

  const idx = (name) => names.indexOf(name);
  assert.ok(idx('@dogfood-lab/shared') < idx('@dogfood-lab/findings'));
  assert.ok(idx('@dogfood-lab/shared') < idx('@dogfood-lab/ingest'));
  assert.ok(idx('@dogfood-lab/shared') < idx('@dogfood-lab/dogfood-swarm'));
  assert.ok(idx('@dogfood-lab/schemas') < idx('@dogfood-lab/verify'));
  assert.ok(idx('@dogfood-lab/schemas') < idx('@dogfood-lab/report'));
  assert.ok(idx('@dogfood-lab/verify') < idx('@dogfood-lab/findings'));
  assert.ok(idx('@dogfood-lab/verify') < idx('@dogfood-lab/ingest'));
  assert.ok(idx('@dogfood-lab/report') < idx('@dogfood-lab/dogfood-swarm'));
});

test('detects circular production dependencies and refuses topological sort', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ws-graph-cycle-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  writeWorkspace(root, 'a', {
    name: '@scope/a',
    version: '1.0.0',
    dependencies: { '@scope/b': '^1.0.0' },
  });
  writeWorkspace(root, 'b', {
    name: '@scope/b',
    version: '1.0.0',
    dependencies: { '@scope/c': '^1.0.0' },
  });
  writeWorkspace(root, 'c', {
    name: '@scope/c',
    version: '1.0.0',
    dependencies: { '@scope/a': '^1.0.0' },
  });

  const workspaces = loadWorkspaces(root);
  const cycles = findProductionCycles(workspaces);
  assert.equal(cycles.length, 1);
  assert.deepEqual(cycles[0], ['@scope/a', '@scope/b', '@scope/c', '@scope/a']);
  assert.throws(() => topoSortPublishable(workspaces), /cycle/);
});

test('detects undeclared imports in source and test files while allowing devDependencies in tests and try-guarded dynamic imports', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ws-graph-imports-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  writeWorkspace(
    root,
    'alpha',
    {
      name: '@scope/alpha',
      version: '1.0.0',
      dependencies: { yaml: '^2.0.0' },
      devDependencies: { ajv: '^8.0.0' },
    },
    {
      'index.js': [
        "import yaml from 'yaml';",
        "import fs from 'node:fs';",
        "import missing from 'undeclared-src-pkg';",
        "export async function opt() { try { return await import('optional-lazy'); } catch { return null; } }",
        'export { yaml, fs, missing };',
      ].join('\n'),
      'alpha.test.js': [
        "import Ajv from 'ajv/dist/2020.js';",
        "import nope from '@scope/undeclared-test-pkg/sub.js';",
        'export { Ajv, nope };',
      ].join('\n'),
    }
  );

  const workspaces = loadWorkspaces(root);
  const undeclared = findUndeclaredImports(root, workspaces);
  assert.equal(undeclared.length, 2);
  const srcViolation = undeclared.find((u) => !u.isTest);
  const testViolation = undeclared.find((u) => u.isTest);
  assert.equal(srcViolation?.packageName, 'undeclared-src-pkg');
  assert.equal(testViolation?.packageName, '@scope/undeclared-test-pkg');
});

test('CLI enforces strict parseArgs (--help exits 0, --topo-publish exits 0, unknown flag exits 2)', () => {
  const cliPath = resolve(here, 'check-workspace-graph.mjs');

  const helpOut = execFileSync(process.execPath, [cliPath, '--help'], { encoding: 'utf8' });
  assert.match(helpOut, /Usage:/);
  assert.match(helpOut, /--topo-publish/);

  const topoOut = execFileSync(process.execPath, [cliPath, '--topo-publish'], { encoding: 'utf8' });
  const lines = topoOut.trim().split(/\r?\n/);
  assert.equal(lines.length, 8);
  assert.ok(lines.some((line) => line.startsWith('@dogfood-lab/shared\t')));

  assert.throws(
    () => execFileSync(process.execPath, [cliPath, '--bogus-flag'], { encoding: 'utf8', stdio: 'pipe' }),
    (err) => err.status === 2 && /Unknown option '--bogus-flag'/.test(err.stderr),
  );
});
