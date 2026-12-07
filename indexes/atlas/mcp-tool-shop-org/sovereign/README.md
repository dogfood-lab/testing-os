# sovereign: how it works

Mapped at 2026-12-07 from commit 910a469 by Atlas 1.28.0.

## What this is

8 parts, mostly JavaScript (52 files), HTML (39), CSS (2), TypeScript (2), Astro (1) and shell (1). Work enters through 6 doors; the busiest is CI, which reaches 3 parts. It publishes to npm. It deploys a site to GitHub Pages. People run sovereign. People import @mcptoolshop/sovereign.

## What changed since 2026-12-05 (2ebabc0)

- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`29 10 * * 4`), Thursday at 10:29 UTC; or by hand. It runs no file this map can see.
- 1 file added and 8 changed content, across 3 parts.

## What comes in

1. **CI.** On a pull request to main touching 8 paths; on a push to main touching 8 paths; or by hand. Runs bin/sovereign.js, test/determinism.test.mjs, test/playability.test.mjs and 1 more.
2. **Release.** When a tag matching `v*` is pushed; or by hand. Runs test/determinism.test.mjs, test/playability.test.mjs and test/smoke.test.mjs.
3. **Deploy GitHub Pages.** On a push to main except when only **/*.md, .gitignore or LICENSE change; or by hand. Runs site/astro.config.mjs and site/src/.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`29 10 * * 4`), Thursday at 10:29 UTC; or by hand. Runs no file this map can see.
5. **@mcptoolshop/sovereign** (the package people import). Loads bin/sovereign.js.
6. **sovereign** (a command people run). Runs bin/sovereign.js.

## What happens through CI

1. The workflow runs bin/sovereign.js in bin and test/determinism.test.mjs, test/playability.test.mjs and test/smoke.test.mjs in test.
2. That reaches tools (1 file).
3. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Release** runs test/determinism.test.mjs, test/playability.test.mjs and test/smoke.test.mjs, reaches tools, publishes to npm, and creates a GitHub release.

**Deploy GitHub Pages** runs site/astro.config.mjs and site/src/, writes to site/dist, which is not tracked, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**@mcptoolshop/sovereign** (the package people import) loads bin/sovereign.js.

**sovereign** (a command people run) runs bin/sovereign.js.

## What breaks what

- **bin** is imported by no other part and sits on the path of 3 doors.
- **tools** is imported only from tests, by 1 part (test), and sits on the path of 2 doors.
- **test** is imported by no other part and sits on the path of 2 doors.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

Every code part is touched by at least one test.

bin is touched by tests only through a spawn: a test runs its files as a child process.

verify.sh runs in no workflow.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, experiments/, release/, the repository root and site/; 10 writes with paths built at run time may land here.

## Where to start

Start at bin/sovereign.js to follow one run of sovereign end to end. This path follows sovereign (a command people run) from its entry, since CI runs only tests and scripts that import no code here.

## What this map cannot see

- 10 writes and 9 reads use paths built at run time and are not named here.
- 1 write goes to places this repository does not track, so it is not listed as generated.
- 1 read goes to a path its caller passes, not to this repository.
- 1 command is built at run time and not followed.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
