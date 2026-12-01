import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { buildArtifact } from './artifact.js';
import { testGaps } from './test-gaps.js';
import { mapRepository } from '../core/index.js';
import { makeRepo } from '../core/fixture-repo.js';

// testing-os#161: a Python test file pytest collects by its own naming and
// collection convention (test_*.py or *_test.py with a def test_...
// function) stays a G2 gap even with no import of its own, and an
// unguarded module-level main() that fails is read the same as one a
// __main__ guard protects (fixtures/atlas/pytest-convention, see README).

const FIXTURES = resolve(import.meta.dirname, '../../../fixtures/atlas');
const roots = [];

after(() => {
  while (roots.length > 0) rmSync(roots.pop(), { recursive: true, force: true });
});

function gapsOf(fixture, parts) {
  const root = makeRepo(resolve(FIXTURES, fixture));
  roots.push(root);
  const artifact = buildArtifact(mapRepository({ repoPath: root, boundaries: parts }), '0'.repeat(40));
  return { artifact, gaps: testGaps(artifact, {}) };
}

describe('a pytest-convention test file with no CI Python runner at all', () => {
  const { artifact, gaps } = gapsOf('pytest-convention', [
    { name: 'nocoverage', globs: ['nocoverage/**'], role: 'code' },
    { name: 'selfrun', globs: ['selfrun/**'], role: 'code' },
    { name: 'config', globs: ['README.md', '.github/**'], role: 'config' },
  ]);
  const g2 = gaps.hygiene.filter((entry) => entry.rule === 'G2');
  const g2Of = (path) => g2.find((entry) => entry.facts.files.includes(path));

  it('is read for pytest, by its name and a def test_... function alone, with no import', () => {
    const files = new Map(artifact.boundaries.flatMap((boundary) => boundary.files).map((file) => [file.path, file]));
    assert.equal(files.get('nocoverage/test_assert.py').pytestStyle, true);
    assert.equal(files.get('nocoverage/test_assert.py').testFramework, undefined);
  });

  it('is named a gap that needs pytest in CI, since nothing else explains it', () => {
    const own = g2Of('nocoverage/test_assert.py');
    assert.ok(own, gaps.hygiene.map((entry) => entry.facts).join('\n'));
    assert.deepEqual(own.facts.files, ['nocoverage/test_assert.py']);
    assert.equal(own.suggest.runner, 'pytest');
    assert.match(own.suggest.text, /run them in CI with pytest, the runner they are written for/);
    assert.match(own.source.text, /def test_\.\.\. function/);
  });

  it('runs the unguarded module-level main() the same as a __main__-guarded one, from its own folder', () => {
    const own = g2Of('selfrun/test_main_call.py');
    assert.ok(own);
    assert.deepEqual(own.facts.files, ['selfrun/test_main_call.py']);
    assert.equal(own.suggest.runner, 'python');
    assert.match(own.suggest.text, /working-directory: selfrun, run: python test_main_call\.py/);
  });

  it('stays silent on a bare top-level assert with no def test_... function: a stated limit', () => {
    assert.equal(g2Of('nocoverage/test_bare_only.py'), undefined);
  });

  it('stays silent on a plain helper not named test_*.py or *_test.py', () => {
    assert.equal(g2Of('nocoverage/helper.py'), undefined);
  });

  it('is not read for the convention when a def test_... function sits in a file not named test_*.py or *_test.py (precision)', () => {
    const files = new Map(artifact.boundaries.flatMap((boundary) => boundary.files).map((file) => [file.path, file]));
    assert.equal(files.get('nocoverage/utils.py').pytestStyle, undefined);
    assert.equal(g2Of('nocoverage/utils.py'), undefined);
  });
});

describe('a pytest-convention test file with a CI Python runner elsewhere', () => {
  const { gaps } = gapsOf('pytest-convention-ci', [
    { name: 'covered', globs: ['covered/**'], role: 'code' },
    { name: 'convention', globs: ['convention/**'], role: 'code' },
    { name: 'config', globs: ['README.md', '.github/**'], role: 'config' },
  ]);
  const g2 = gaps.hygiene.filter((entry) => entry.rule === 'G2');
  const g2Of = (path) => g2.find((entry) => entry.facts.files.includes(path));

  it('stays silent for the file CI\'s explicit pytest step names', () => {
    assert.equal(g2Of('covered/test_listed.py'), undefined);
  });

  it('is still named a gap for the convention file the step does not name, by pytest\'s own discovery', () => {
    const own = g2Of('convention/test_missing.py');
    assert.ok(own, gaps.hygiene.map((entry) => entry.facts).join('\n'));
    assert.equal(own.suggest.runner, 'pytest');
    assert.match(own.suggest.text, /pytest's discovery/);
  });
});
