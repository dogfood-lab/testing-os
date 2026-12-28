# dogfood-jazz-sessions: how it works

Mapped at 2026-12-28 from commit bc00a50 by Atlas 1.29.0.

## What this is

9 parts, mostly Python (26 files), JavaScript (4), TypeScript (3), Astro (2) and CSS (2). Work enters through 5 doors; CI, Release and dogfood-jazz each reach 2 parts, and CI is followed because a pull request goes through it. It publishes to npm. It deploys a site to GitHub Pages. People run dogfood-jazz. People import @dogfood-lab/dogfood-jazz-sessions.

## What changed since 2026-12-28 (24f7c48)

Nothing structural changed since 2026-12-28; 4 files changed content.

## What comes in

1. **CI.** On a pull request to main; on a push to main; or by hand. Runs tests/node-cli.test.mjs and tests/.
2. **Release.** When a tag matching `v*.*.*` is pushed; or by hand. Runs tests/node-cli.test.mjs and tests/.
3. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
4. **dogfood-jazz** (a command people run). Runs bin/dogfood-jazz.mjs.
5. **@dogfood-lab/dogfood-jazz-sessions** (the package people import). Loads src/index.d.ts and src/index.mjs.

## What happens through CI

1. The workflow runs tests/node-cli.test.mjs and tests/ in tests.
2. That reaches src (25 files).

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Release** runs tests/node-cli.test.mjs and tests/, reaches src, publishes to npm, creates a GitHub release, and uploads *.tgz and SHA256SUMS to the release.

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**dogfood-jazz** (a command people run) runs bin/dogfood-jazz.mjs and reaches src.

**@dogfood-lab/dogfood-jazz-sessions** (the package people import) loads src/index.d.ts and src/index.mjs.

## What breaks what

- **src** is imported by 1 part (bin), and by 1 more only from tests; it sits on the path of 4 doors.
- **tests** is imported by no other part and sits on the path of 2 doors.

## What tends to change together

- **src/rhythm_dsp/__init__.py** and **tests/test_improv_invariants.py** changed together in 5 of 7 commits, and the tests part imports the src part.
- **src/dogfood_jazz_cli.py** and **src/rhythm_dsp/__init__.py** changed together in 5 of 8 commits, inside the src part.
- **src/dogfood_jazz_cli.py** and **tests/test_improv_invariants.py** changed together in 5 of 8 commits, and the tests part imports the src part.

Confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

Every code part is touched by at least one test.

bin is touched by tests only through a spawn: a test runs its files as a child process.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, the repository root, sessions/ and site/. Nothing in this repository writes to them. The data in assets/ and roster/ is written by no code this map names.

## Where to start

bin/dogfood-jazz.mjs → src/index.mjs

Read those in order to follow one run of dogfood-jazz end to end. This path follows dogfood-jazz (a command people run) from its entry, since CI runs only tests.

## What this map cannot see

- 2 reads use paths built at run time and are not named here.
- 7 writes and 7 reads go to a path their caller passes, not to this repository.
- 1 command is built at run time and not followed.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
