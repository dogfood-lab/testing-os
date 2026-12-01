# pytest-convention-ci

An Atlas fixture for testing-os#161: the recall for a pytest-convention test
file (`test_*.py` with a `def test_...` function and no import of its own)
holds when CI already runs pytest explicitly, for another file.

- `covered/test_listed.py` is the file CI's one pytest step names, so it is
  not a gap.
- `convention/test_missing.py` is a pytest-convention file the same step
  does not name: pytest's own discovery would still collect it, so it is
  named for that, the same as a file that imports pytest would be.
