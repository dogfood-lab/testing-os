# mcp-tool-registry: how it works

Mapped at 2026-12-21 from commit 3d2f26a by Atlas 1.29.0.

## What this is

13 parts, mostly JavaScript (19 files), CSS (2), TypeScript (2) and Astro (1). Work enters through 6 doors; CI, Publish to npm and @mcptoolshop/mcp-tool-registry each reach 3 parts, and CI is followed because a pull request goes through it. It publishes to npm. It deploys a site to GitHub Pages. People import @mcptoolshop/mcp-tool-registry.

## What changed since 2026-12-08 (d46a96e)

Nothing structural changed since 2026-12-08; 14 files changed content.

## What comes in

1. **CI.** On a pull request touching 10 paths; on a push to main touching 10 paths; on a schedule (`0 0 * * 1`), Monday at 00:00 UTC; or by hand. Runs scripts/build-derived.mjs and scripts/health-report.mjs. On a schedule or by hand, it also runs scripts/build-bundles.mjs and scripts/build-site.mjs. Except on a schedule, it also runs scripts/policy-check.mjs, scripts/query.mjs, scripts/test-compat.mjs and 6 more; checks eslint.config.mjs, scripts/ and tests/.
2. **Publish to npm.** When a tag matching `v*` is pushed; or by hand. Runs scripts/build-bundles.mjs, scripts/build-derived.mjs, scripts/health-report.mjs and 6 more; checks eslint.config.mjs, scripts/ and tests/.
3. **Operations.** On an `issues` event; on a push to main touching 5 paths; when a release is published; or by hand. On a push to main or by hand, it runs tests/site-smoke.mjs. On an `issues` event, it runs scripts/patch-registry.mjs and scripts/submission-guard.mjs. On a release event, it runs scripts/build-bundles.mjs and scripts/validate.mjs. Except on an `issues` event, it runs scripts/build-derived.mjs.
4. **Deploy site to GitHub Pages.** On a pull request to main touching 2 paths; on a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
5. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`29 14 * * 5`), Friday at 14:29 UTC; or by hand. Runs no file this map can see.
6. **@mcptoolshop/mcp-tool-registry** (the data package people import). Ships registry.json, bundles/agents.json, bundles/core.json and 3 more.

## What happens through CI

1. The workflow runs scripts/build-derived.mjs and scripts/health-report.mjs in scripts.
2. On a schedule or by hand, it also runs scripts/build-bundles.mjs and scripts/build-site.mjs.
3. Except on a schedule, it also runs scripts/policy-check.mjs, scripts/query.mjs, scripts/test-compat.mjs and 6 more; checks eslint.config.mjs, scripts/ and tests/.
4. It writes to bundles/*.json, dist/REGISTRY_HEALTH.md, dist/capabilities.json, dist/derived.meta.json, dist/featured.json, dist/registry.index.json, dist/registry.llms.txt and dist/registry.report.json.
5. It also writes to _site/, which is not tracked.
6. It runs git.

## Who reads the results

- **bundles/*.json** has no reader in this repository.
- **dist/** is read by scripts (5 files), and by 1 test.

## The other doors

**Publish to npm** runs scripts/build-bundles.mjs, scripts/build-derived.mjs, scripts/health-report.mjs and 6 more, checks eslint.config.mjs, scripts/ and tests/, writes to bundles/*.json, dist/REGISTRY_HEALTH.md, dist/capabilities.json, dist/derived.meta.json, dist/featured.json, dist/registry.index.json, dist/registry.llms.txt and dist/registry.report.json, runs git, publishes to npm, and creates a GitHub release.

**Operations** runs tests/site-smoke.mjs on a push to main or by hand, runs scripts/patch-registry.mjs and scripts/submission-guard.mjs on an `issues` event, runs scripts/build-bundles.mjs and scripts/validate.mjs on a release event, runs scripts/build-derived.mjs except on an `issues` event, writes to registry.json on an `issues` event, writes to bundles/*.json on a release event, writes to dist/capabilities.json, dist/derived.meta.json, dist/featured.json, dist/registry.index.json and dist/registry.llms.txt except on an `issues` event, runs gh and git, commits registry.json and pushes to a branch for review, never to main, and opens a pull request, on an `issues` event, and publishes to npm on a release event.

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site on a push to main or by hand.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**@mcptoolshop/mcp-tool-registry** (the data package people import) ships registry.json, bundles/agents.json, bundles/core.json and 3 more.

## What breaks what

- **scripts** is imported only from tests, by 1 part (tests), and sits on the path of 3 doors.
- **the repository root** is imported by no other part and sits on the path of 3 doors.
- **tests** is imported by no other part and sits on the path of 3 doors.
- **dist/registry.index.json** is written by scripts and read by scripts, and by 1 test; a hand edit reaches every reader.
- **dist/capabilities.json** is written by scripts and read by scripts; a hand edit reaches every reader.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

Every code part is imported by at least one test.

## Written but never read

- **bundles/*.json** is written by scripts/build-bundles.mjs and read by nothing else in this repository.
- **dist/featured.json** is written by scripts/build-derived.mjs and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **bundles/*.json** is written by scripts/build-bundles.mjs.
- **dist/REGISTRY_HEALTH.md** is written by scripts/health-report.mjs.
- **dist/capabilities.json** is written by scripts/build-derived.mjs.
- **dist/derived.meta.json** is written by scripts/build-derived.mjs.
- **dist/featured.json** is written by scripts/build-derived.mjs.
- **dist/registry.index.json** is written by scripts/build-derived.mjs.
- **dist/registry.llms.txt** is written by scripts/build-derived.mjs.
- **dist/registry.report.json** is written by scripts/health-report.mjs.

## Hand-authored

People write .github/, .husky/, docs/ and site/. Nothing in this repository writes to them. The data in assets/, curation/, fixtures/ and schema/ is written by no code in this repository.

- **registry.json** is written by scripts/patch-registry.mjs, and by people: 6 of its 6 commits in the window are theirs.

## Where to start

.github/workflows/ci.yml → scripts/build-derived.mjs → dist/capabilities.json → scripts/verify-exports.js

Read those in order to follow one pull request end to end.

## What this map cannot see

- 2 reads use paths built at run time and are not named here.
- 1 write goes to places this repository does not track, so it is not listed as generated.
- 2 reads go to a path their caller passes, not to this repository.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
