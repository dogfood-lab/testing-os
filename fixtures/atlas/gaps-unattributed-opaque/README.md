# gaps-unattributed-opaque

An Atlas fixture for testing-os#162: an unattributed test step with no
narrower scope at all stays the conservative guard it always was, silencing
G2 for the whole repository.

CI's one step runs `./ci.sh` at the repository's own root: no working
directory narrows it, and `./ci.sh` names no family Atlas can read (this
repository's own script, read for nothing). It may be the one that runs any
test file, of any family, so every one here, `src/app.test.js` and
`tests/test_foo.py`, stays silent.
