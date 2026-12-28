import { appendFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { mapRepository } from './index.js';
import { RESOLVE_JS, makeRepo } from './fixture-repo.js';

const roots = [];

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop(), { recursive: true, force: true });
});

function resolved(result, path) {
  const files = [
    ...result.boundaries.flatMap((boundary) => boundary.files),
    ...result.unassigned,
  ];
  const file = files.find((entry) => entry.path === path);
  assert.ok(file, path);
  return Object.fromEntries(file.imports.map((site) => [site.specifier, site.resolved]));
}

describe('javascript resolution', () => {
  it('resolves relative files, index files, export wildcards, aliases, builtins and third-party packages', () => {
    const root = makeRepo(RESOLVE_JS);
    roots.push(root);
    const result = mapRepository({ repoPath: root, boundaries: [{ name: 'all', globs: ['**'] }] });
    const sites = resolved(result, 'app/main.js');
    assert.deepEqual(sites['./plain'], { outcome: 'file', path: 'app/plain.js' });
    assert.deepEqual(sites['./plain.js'], { outcome: 'file', path: 'app/plain.js' });
    assert.deepEqual(sites['./dir'], { outcome: 'file', path: 'app/dir/index.js' });
    assert.deepEqual(sites['@example/pkg/lib/util.js'], { outcome: 'file', path: 'pkg/lib/util.js' });
    assert.deepEqual(sites['@alias/alias-target'], { outcome: 'file', path: 'app/alias-target.js' });
    assert.deepEqual(sites.express, { outcome: 'external' });
    assert.deepEqual(sites['node:fs'], { outcome: 'external' });
  });

  it('resolves a .js specifier in TypeScript to the .ts source, even when a .js file is also present', () => {
    const root = makeRepo(RESOLVE_JS);
    roots.push(root);
    const result = mapRepository({ repoPath: root, boundaries: [{ name: 'all', globs: ['**'] }] });
    const onlyTs = resolved(result, 'app/a.ts');
    const both = resolved(result, 'app/c.ts');
    assert.deepEqual(onlyTs['./b.js'], { outcome: 'file', path: 'app/b.ts' });
    assert.deepEqual(both['./d.js'], { outcome: 'file', path: 'app/d.ts' });
  });

  it('resolves workspace package root and subpath imports without node_modules', () => {
    const root = makeRepo(RESOLVE_JS);
    roots.push(root);
    assert.equal(existsSync(join(root, 'node_modules')), false);
    appendFileSync(join(root, 'app', 'main.js'), "import '@example/pkg';\n");
    const result = mapRepository({ repoPath: root, boundaries: [{ name: 'all', globs: ['**'] }] });
    const sites = resolved(result, 'app/main.js');
    assert.deepEqual(sites['@example/pkg'], { outcome: 'file', path: 'pkg/index.js' });
    assert.deepEqual(sites['@example/pkg/lib/util.js'], { outcome: 'file', path: 'pkg/lib/util.js' });
    const files = result.boundaries.flatMap((boundary) => boundary.files);
    const notFound = files.flatMap((file) => file.imports ?? []).filter((site) => site.resolved?.reason === 'module-not-found');
    assert.deepEqual(notFound, []);
  });
});
