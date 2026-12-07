# knowledge-core: how it works

Mapped at 2026-12-07 from commit 2d6416f by Atlas 1.28.0.

## What this is

6 parts, mostly TypeScript (17 files), CSS (2), Astro (1) and JavaScript (1). Work enters through 4 doors; the busiest is CI, which reaches 2 parts. It deploys a site to GitHub Pages.

## What changed since 2026-12-05 (82bd2a9)

- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`41 12 * * 2`), Tuesday at 12:41 UTC; or by hand. It runs no file this map can see.
- 1 file added, across 1 part.

## What comes in

1. **CI.** On a pull request; on a push touching 10 paths; or by hand. Runs test/; checks src/.
2. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
3. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`41 12 * * 2`), Tuesday at 12:41 UTC; or by hand. Runs no file this map can see.
4. **@roleos/knowledge-core** (the package's entry, not published from here). Loads src/index.ts.

## What happens through CI

1. The workflow runs test/ in test; it checks src/ in src.
2. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**@roleos/knowledge-core** (the package's entry, not published from here) loads src/index.ts.

## What breaks what

- **src** is imported only from tests, by 1 part (test), and sits on the path of 2 doors.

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

People write .github/, knowledge/, the repository root and site/. Nothing in this repository writes to them.

## Where to start

src/index.ts → src/validate.ts → src/types.ts

Read those in order to follow one import of @roleos/knowledge-core end to end. This path follows @roleos/knowledge-core (the package's entry, not published from here) from its entry, since CI runs only tests and checks.

## What this map cannot see

- 6 reads go to a path their caller passes, not to this repository.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
