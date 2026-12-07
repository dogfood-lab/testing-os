# research-packs: how it works

Mapped at 2026-12-07 from commit 880e011 by Atlas 1.28.0.

## What this is

7 parts, mostly JSON data (1166 files) and Markdown (430); code in HTML (174), JavaScript (8), CSS (2), TypeScript (2) and Astro (1). Work enters through 3 doors; the busiest is Verify, which reaches 2 parts. It deploys a site to GitHub Pages.

## What changed since 2026-12-05 (ce75443)

- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`41 21 * * 5`), Friday at 21:41 UTC; or by hand. It runs no file this map can see.
- Verify's push trigger now also names `**/*.md` and `LICENSE`.
- Verify now also starts by hand.
- 1 file added and 1 changed content, across 1 part.

## What comes in

1. **Verify.** On a pull request to main; on a push to main except when only **/*.md or LICENSE change; or by hand. Runs scripts/verify-pack.mjs, tests/manifest-schema.test.mjs, tests/summarize-pack.test.mjs and 1 more.
2. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
3. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`41 21 * * 5`), Friday at 21:41 UTC; or by hand. Runs no file this map can see.

## What happens through Verify

1. The workflow runs scripts/verify-pack.mjs in scripts and tests/manifest-schema.test.mjs, tests/summarize-pack.test.mjs and tests/verify-pack.test.mjs in tests.
2. It uploads coverage to Codecov.

## Who reads the results

Verify writes nothing this map can see.

## The other doors

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

## What breaks what

- **scripts** is imported only from tests, by 1 part (tests), and sits on the path of 1 door.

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

People write .github/, docs/, the repository root and site/. Nothing in this repository writes to them. The data in packages/ is written by no code this map names.

## Where to start

.github/workflows/verify.yml → scripts/verify-pack.mjs → scripts/manifest-schema.mjs

Read those in order to follow one pull request end to end.

## What this map cannot see

- 1 read uses a path built at run time and is not named here.
- 1 write and 9 reads go to a path their caller passes, not to this repository.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
