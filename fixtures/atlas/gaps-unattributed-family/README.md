# gaps-unattributed-family

An Atlas fixture for testing-os#162: an unattributed test step (its runner
Atlas cannot name) silences G2 only for the files its own evidence says it
could reach, not the whole repository.

CI's one step, `node scripts/check.js`, names no runner Atlas knows, but its
own program, `node`, is of the script family (JavaScript and TypeScript): it
may be the one that runs `src/app.test.js`, so that file stays silent. It
cannot run `tests/test_foo.py`, written for pytest, a file of Python's
family, so that one is still named a G2 gap.
