import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { ignoredNotice, parseBoundaryText, readBoundaryFile } from './boundary-file.js';

const CLI = fileURLToPath(new URL('../cli.js', import.meta.url));
const roots = [];

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop(), { recursive: true, force: true });
});

function write(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

function repoWith(boundaries) {
  const root = mkdtempSync(join(tmpdir(), 'atlas-boundary-'));
  roots.push(root);
  write(join(root, 'pkg', 'index.js'), 'export const value = 1;\n');
  write(join(root, 'docs', 'guide.md'), '# Guide\n');
  write(join(root, 'atlas', 'boundaries.yaml'), boundaries);
  for (const args of [['init'], ['config', 'core.autocrlf', 'false'], ['add', '-A'], ['-c', 'user.email=atlas@example.com', '-c', 'user.name=atlas', 'commit', '-m', 'tree']]) {
    const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr);
  }
  return root;
}

// The shape every file had before the page replaced the acceptance ladder.
const LADDER = [
  'summary: ""',
  'machine_budget: 2500',
  'boundaries:',
  '  - name: pkg',
  '    globs:',
  '      - pkg/**',
  '    status: accepted',
  '    role: code',
  '    reason: the package',
  '    why_from: human',
  '    will_break: nothing imports it',
  '    will_break_from: human',
  '    start_here: pkg/index.js',
  '  - name: docs',
  '    globs:',
  '      - docs/**',
  '    status: proposed',
  '',
].join('\n');

describe('atlas boundary file', () => {
  it('reads past the retired ladder fields with one notice, so an older file still maps and checks', () => {
    const root = repoWith(LADDER);
    const doc = readBoundaryFile(root);
    assert.equal(doc.ok, true, doc.details?.join('\n'));
    assert.deepEqual(doc.ignored, ['machine_budget', 'reason', 'start_here', 'status', 'why_from', 'will_break', 'will_break_from']);
    assert.deepEqual(doc.boundaries, [{ name: 'pkg', globs: ['pkg/**'], role: 'code' }, { name: 'docs', globs: ['docs/**'] }]);
    const notice = 'atlas: ignored fields no longer read from atlas/boundaries.yaml: machine_budget, reason, start_here, status, why_from, will_break, will_break_from\n';
    assert.equal(ignoredNotice(doc), notice);
    const mapped = spawnSync(process.execPath, [CLI, 'map'], { cwd: root, encoding: 'utf8' });
    assert.equal(mapped.status, 0, mapped.stdout + mapped.stderr);
    assert.ok(mapped.stdout.startsWith(notice));
    assert.equal(mapped.stdout.split('\n').filter((line) => line.startsWith('atlas: ignored')).length, 1);
    const checked = spawnSync(process.execPath, [CLI, 'check'], { cwd: root, encoding: 'utf8' });
    assert.equal(checked.status, 0, checked.stdout);
    // The map was written but never committed, so there is nothing to compare.
    assert.match(checked.stdout, /no committed map; nothing to check against/);
  });

  it('derives a role the file leaves out, and records no status', () => {
    const root = repoWith(LADDER);
    assert.equal(spawnSync(process.execPath, [CLI, 'map'], { cwd: root, encoding: 'utf8' }).status, 0);
    const structure = JSON.parse(readFileSync(join(root, 'atlas', 'structure.json'), 'utf8'));
    const byName = new Map(structure.boundaries.map((boundary) => [boundary.name, boundary]));
    assert.equal(byName.get('docs').role, 'docs');
    assert.equal(byName.get('pkg').role, 'code');
    for (const boundary of structure.boundaries) assert.equal('status' in boundary, false);
  });

  it('prints no notice for the new shape', () => {
    const root = repoWith('summary: ""\nboundaries:\n  - name: pkg\n    globs:\n      - pkg/**\n  - name: docs\n    globs:\n      - docs/**\n');
    const doc = readBoundaryFile(root);
    assert.deepEqual(doc.ignored, []);
    assert.equal(ignoredNotice(doc), '');
  });

  it('still rejects a field it never knew and a role outside the six', () => {
    const unknown = readBoundaryFile(repoWith('boundaries:\n  - name: pkg\n    globs: [pkg/**]\n    colour: blue\n'));
    assert.equal(unknown.ok, false);
    assert.deepEqual(unknown.details, ['boundaries[0].colour is not a boundary field']);
    const role = readBoundaryFile(repoWith('boundaries:\n  - name: pkg\n    globs: [pkg/**]\n    role: library\n'));
    assert.equal(role.ok, false);
    assert.deepEqual(role.details, ['boundaries[0].role must be code, test, docs, config, site, or data']);
  });

  /** @pins F-c07b1de1 */
  it('rejects non-finite, non-positive, or empty window values instead of crashing atlas map', () => {
    for (const badWindow of ['.nan', '.inf', '-.inf', '0', '-30', '""', 'true']) {
      const root = repoWith(`window: ${badWindow}\nboundaries:\n  - name: pkg\n    globs: [pkg/**]\n`);
      const doc = readBoundaryFile(root);
      assert.equal(doc.ok, false, `window: ${badWindow} should be rejected`);
      assert.deepEqual(doc.details, ['window must be a positive finite number or a non-empty string']);
      const mapped = spawnSync(process.execPath, [CLI, 'map'], { cwd: root, encoding: 'utf8' });
      assert.equal(mapped.status, 2);
      assert.match(mapped.stdout, /ATLAS_BOUNDARY_FILE_INVALID/);
    }
    assert.equal(readBoundaryFile(repoWith('window: 90\nboundaries:\n  - name: pkg\n    globs: [pkg/**]\n')).ok, true);
    assert.equal(readBoundaryFile(repoWith('window: "2026-01-01"\nboundaries:\n  - name: pkg\n    globs: [pkg/**]\n')).ok, true);
  });

  /** @pins F-06ad92de */
  it('rejects string windows with leading dashes, whitespace, control characters, or invalid refs before git log runs', () => {
    for (const badWindow of ['"--output=injected.txt"', '"-n 1"', '" --output=injected.txt"', '"HEAD --output=x"', '"HEAD\\n--output=x"', '"bad$ref"', '"a..b"']) {
      const root = repoWith(`window: ${badWindow}\nboundaries:\n  - name: pkg\n    globs: [pkg/**]\n`);
      const doc = readBoundaryFile(root);
      assert.equal(doc.ok, false, `window: ${badWindow} should be rejected`);
      assert.deepEqual(doc.details, ['window must be a positive finite number or a valid ref or ISO date']);
      const mapped = spawnSync(process.execPath, [CLI, 'map'], { cwd: root, encoding: 'utf8' });
      assert.equal(mapped.status, 2);
      assert.match(mapped.stdout, /ATLAS_BOUNDARY_FILE_INVALID/);
      assert.equal(existsSync(join(root, 'injected.txt')), false);
    }
    for (const goodWindow of ['"v1.0.0"', '"origin/main"', '"HEAD~3"', '"2026-01-01T00:00:00Z"']) {
      assert.equal(readBoundaryFile(repoWith(`window: ${goodWindow}\nboundaries:\n  - name: pkg\n    globs: [pkg/**]\n`)).ok, true, goodWindow);
    }
  });
});

// docs/atlas-buildup.spec.md, slice AP: a consumer names, by hand, the
// repository that produces a package; the manual basis of a link. The sidecar
// reads it from the file at the commit the consumer's map was made from.
describe('producers', () => {
  const FILE = (extra) => `boundaries:\n  - name: pkg\n    globs:\n      - pkg/**\n${extra}`;

  it('are a list of { package, repository } the file may carry, and a file with none carries an empty list', () => {
    const read = parseBoundaryText(FILE('producers:\n  - package: "@acme/lib"\n    repository: prod-lib\n'));
    assert.equal(read.ok, true);
    assert.deepEqual(read.producers, [{ package: '@acme/lib', repository: 'prod-lib' }]);
    assert.deepEqual(parseBoundaryText(FILE('')).producers, []);
  });

  it('are refused when they name no npm package, repeat one, or carry another field', () => {
    for (const [extra, said] of [
      ['producers:\n  - package: "$lib"\n    repository: x\n', /producers\[0\]\.package must be an npm package name/],
      ['producers:\n  - package: "@acme/lib"\n', /producers\[0\]\.repository must be the name of a repository/],
      ['producers:\n  - package: lib\n    repository: a\n  - package: lib\n    repository: b\n', /producers\[1\]\.package duplicates lib/],
      ['producers:\n  - package: lib\n    repository: a\n    note: x\n', /producers\[0\]\.note is not a producer field/],
      ['producers: lib\n', /producers must be an array/],
    ]) {
      const read = parseBoundaryText(FILE(extra));
      assert.equal(read.ok, false, extra);
      assert.match(read.details[0], said, extra);
    }
  });
});
