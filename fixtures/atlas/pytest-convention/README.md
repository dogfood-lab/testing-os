# pytest-convention

An Atlas fixture for testing-os#161: a Python test file pytest collects by
its own naming and collection convention, `test_*.py` or `*_test.py` with a
`def test_...` function, needs no `import pytest` of its own (pytest
rewrites a bare `assert` at collection time whether or not the file imports
it). The repository's CI runs nothing of Python's family at all, so every
one of these files is a test no workflow runs.

- `nocoverage/test_assert.py` has `def test_total(): assert ...` and no
  import: a pytest-style test all the same, named with its suggestion to
  add pytest to CI.
- `nocoverage/test_bare_only.py` has a bare top-level `assert` and no
  `def test_...` function: a name is not enough, so it stays a stated limit
  (the same one `scripts/test_bare.py` in fixtures/atlas/test-scripts is).
- `nocoverage/helper.py` is a plain helper, named for nothing a runner
  discovers: not a gap.
- `nocoverage/utils.py` has `def test_helper(): assert True`, but its own
  name is not `test_*.py` or `*_test.py`: precision stays on the file's own
  name, so this is not a gap either (testing-os#161's negative control).
- `selfrun/test_main_call.py`'s `main()` calls `sys.exit(1)` and is itself
  called by a bare statement at the module's top level, with no
  `if __name__ == '__main__':` guard at all: it ends with a failing status
  the same as one that guards itself (testing-os#161), so it is named to run
  on its own, from its own folder.
