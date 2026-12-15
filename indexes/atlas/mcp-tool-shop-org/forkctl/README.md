# forkctl: how it works

Mapped at 2026-12-15 from commit 24f12b7 by Atlas 1.29.0.

## What this is

7 parts, mostly TypeScript (135 files), CSS (2), Astro (1) and JavaScript (1). Work enters through 7 doors; CI and Release each reach 2 parts, and CI is followed because a pull request goes through it. It publishes to npm. It deploys a site to GitHub Pages. People run forkctl and forkctl-mcp. People import @mcptoolshop/forkctl.

## What changed since 2026-12-05 (d0228e4)

- CI now also runs tests/annotations.test.ts and tests/fuzz.test.ts.
- Release now also starts when a tag matching `v*` is pushed.
- Release no longer starts when a release is published.
- And 3 more changes to doors.
- CHANGELOG.md is now also read by .github/workflows/release.yml.
- CONTRIBUTING.md is now read by tests/assess.test.ts, tests/make-forkable.test.ts and tests/snapshot.test.ts.
- README.md is now also read by tests/fuzz.test.ts.
- And 2 more new writers and readers of places.
- 5 files added and 39 changed content, across 4 parts.

## What comes in

1. **CI.** On a pull request; on a push to main touching 12 paths; or by hand. Runs tests/annotations.test.ts, tests/assess.test.ts, tests/audit.test.ts and 51 more; builds src/.
2. **Release.** When a tag matching `v*` is pushed; or by hand. Runs tests/annotations.test.ts, tests/assess.test.ts, tests/audit.test.ts and 51 more; builds src/.
3. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`29 5 * * 2`), Tuesday at 05:29 UTC; or by hand. Runs no file this map can see.
5. **@mcptoolshop/forkctl** (the package people import). Loads src/index.ts.
6. **forkctl** (a command people run). Runs src/cli.ts.
7. **forkctl-mcp** (a command people run). Runs src/server.ts.

## What happens through CI

1. The workflow runs 54 files in tests; it builds src/ in src.
2. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Release** runs tests/annotations.test.ts, tests/assess.test.ts, tests/audit.test.ts and 51 more, builds src/, uploads dist-tarballs/* and files named at run time to the release, and publishes to npm and creates a GitHub release (on a run by hand, only with dry_run false).

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**@mcptoolshop/forkctl** (the package people import) loads src/index.ts.

**forkctl** (a command people run) runs src/cli.ts and changes other repositories through the GitHub API.

**forkctl-mcp** (a command people run) runs src/server.ts and changes other repositories through the GitHub API.

## What breaks what

- **src** is imported only from tests, by 1 part (tests), and sits on the path of 5 doors.
- **tests** is imported by no other part and sits on the path of 2 doors.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

Every code part is imported by at least one test.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, design/, the repository root and site/. The data in assets/ is written by no code this map names; 8 writes with paths built at run time may land here.

## Where to start

.github/workflows/ci.yml → src/cli.ts → src/dispatch.ts → src/lib/result.ts → src/lib/errors.ts

Read those in order to follow one pull request end to end.

Beside the path, src/dispatch.ts also calls src/lib/audit.ts.

## What this map cannot see

- 8 writes and 8 reads use paths built at run time and are not named here.
- 26 writes and 22 reads go to a path their caller passes, not to this repository.
- 16 reads go to the directory the command is run in (.env.example, .github/, CONTRIBUTING.md and 5 more places), not to this repository.
- 1 command is built at run time and not followed.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
