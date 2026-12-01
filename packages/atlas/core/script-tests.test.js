import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { mapRepository } from './index.js';
import { makeRepo } from './fixture-repo.js';

// testing-os#161: a Python file fails by itself (selfFails/selfRun) when a
// function it defines ends with sys.exit, called by a bare statement at
// the module's own top level with no __main__ guard at all, the same as
// one a guard protects; and a Python file is read for pytest's own naming
// and collection convention (pytestStyle) when it is named test_*.py or
// *_test.py and defines at least one def test_... function, with no
// import of its own needed (fixtures/atlas/pytest-convention, see README).

const FIXTURE = resolve(import.meta.dirname, '../../../fixtures/atlas/pytest-convention');
const PARTS = [
  { name: 'nocoverage', globs: ['nocoverage/**'], role: 'code' },
  { name: 'selfrun', globs: ['selfrun/**'], role: 'code' },
  { name: 'config', globs: ['README.md', '.github/**'], role: 'config' },
];
const roots = [];

after(() => {
  while (roots.length > 0) rmSync(roots.pop(), { recursive: true, force: true });
});

const root = makeRepo(FIXTURE);
roots.push(root);
const mapped = mapRepository({ repoPath: root, boundaries: PARTS });
const files = new Map([...mapped.boundaries.flatMap((boundary) => boundary.files), ...mapped.unassigned].map((file) => [file.path, file]));
const file = (path) => {
  const found = files.get(path);
  assert.ok(found, path);
  return found;
};

describe('a Python file that fails by itself (selfFails, selfRun)', () => {
  it('fails by itself when main() exits and a bare statement calls it at the module\'s own top level, with no __main__ guard', () => {
    const main = file('selfrun/test_main_call.py');
    assert.equal(main.selfFails, true);
    assert.deepEqual(main.selfRun, { in: 'selfrun', run: 'python test_main_call.py' });
  });

  it('does not fail by itself on a bare top-level assert with no sys.exit', () => {
    const bare = file('nocoverage/test_bare_only.py');
    assert.equal(bare.selfFails, undefined);
    assert.equal(bare.selfRun, undefined);
  });
});

describe('a Python file read for pytest\'s own naming and collection convention (pytestStyle)', () => {
  it('is read when it is named test_*.py and defines a def test_... function, with no import of its own', () => {
    assert.equal(file('nocoverage/test_assert.py').pytestStyle, true);
  });

  it('is not read for a bare top-level assert with no def test_... function', () => {
    assert.equal(file('nocoverage/test_bare_only.py').pytestStyle, undefined);
  });

  it('is not read for a plain helper, named for nothing a runner discovers', () => {
    assert.equal(file('nocoverage/helper.py').pytestStyle, undefined);
  });

  it('is not read for a def test_... function in a file not named test_*.py or *_test.py (precision)', () => {
    assert.equal(file('nocoverage/utils.py').pytestStyle, undefined);
  });

  it('is not read for main(), which pytest\'s own naming does not name a test', () => {
    assert.equal(file('selfrun/test_main_call.py').pytestStyle, undefined);
  });
});
