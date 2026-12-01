# gaps-unattributed-workdir

An Atlas fixture for testing-os#162: an unattributed test step scoped to a
working directory silences G2 only inside it, not the rest of the
repository.

CI's one step runs `./run.sh` with `working-directory: site`, naming no
runner Atlas knows and no family either (`./run.sh` is this repository's
own script, of no family Atlas can read). Its working directory is this
repository's own, though, so it may be the one that runs `site/app.test.js`,
which stays silent. It cannot reach `tests/test_foo.py`, outside `site/`, so
that one is still named a G2 gap.
