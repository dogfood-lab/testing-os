# repo-knowledge: how it works

Mapped at 2026-12-21 from commit 3583669 by Atlas 1.29.0.

## What this is

11 parts, mostly Markdown (647 files); code in TypeScript (89), JavaScript (10), CSS (2) and Astro (1). Work enters through 6 doors; CI and Release each reach 3 parts, and CI is followed because a pull request goes through it. It publishes to npm. It deploys a site to GitHub Pages. People run rk. People import @mcptoolshop/repo-knowledge.

## What changed since 2026-12-17 (58373e1)

Nothing structural changed since 2026-12-17; 3 files changed content.

## What comes in

1. **CI.** On a pull request; on a push to main touching 15 paths; or by hand. Runs scripts/postbuild.js and test/; checks src/.
2. **Release.** When a tag matching `v*.*.*` is pushed; or by hand. Runs scripts/gen-audit-report.mjs, scripts/gen-worklist.mjs, scripts/postbuild.js and 52 more; checks src/.
3. **Deploy site to GitHub Pages.** On a pull request to main touching 2 paths; on a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`29 20 * * 2`), Tuesday at 20:29 UTC; or by hand. Runs no file this map can see.
5. **@mcptoolshop/repo-knowledge** (the package people import). Loads src/index.ts and src/mcp/server.ts.
6. **rk** (a command people run). Runs src/cli.ts.

## What happens through CI

1. The workflow runs scripts/postbuild.js in scripts and test/ in test; it checks src/ in src.
2. It writes to dist/, which is not tracked.
3. It uploads coverage to Codecov.

## Who reads the results

CI writes only to dist/, which is not tracked.

## The other doors

**Release** runs scripts/gen-audit-report.mjs, scripts/gen-worklist.mjs, scripts/postbuild.js and 52 more, checks src/, writes to dist/, which is not tracked, uploads dist-tarballs/* and files named at run time to the release, and publishes to npm and creates a GitHub release (on a run by hand, only with dry_run false).

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site on a push to main or by hand.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**@mcptoolshop/repo-knowledge** (the package people import) loads src/index.ts and src/mcp/server.ts.

**rk** (a command people run) runs src/cli.ts and runs gh and git.

## What breaks what

- **src** is imported only from tests, by 1 part (test), and sits on the path of 4 doors.
- **scripts** is imported by no other part and sits on the path of 2 doors.
- **test** is imported by no other part and sits on the path of 2 doors.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since 0 source files reach 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

- **scripts** is imported by no test.

## Written but never read

- **AUDIT-WORKLIST.md** is written by scripts/gen-audit-worklist.mjs and read by nothing else in this repository.
- **ENRICHMENT-WORKLIST.md** is written by scripts/gen-enrichment-worklist.mjs and read by nothing else in this repository.
- **REMEDIATION-CHECKLIST.md** is written by scripts/gen-remediation-checklist.mjs and read by nothing else in this repository.
- **REMEDIATION-WORKLIST.md** is written by scripts/gen-worklist.mjs when run without --selftest and read by nothing else in this repository.
- **audit_report.md** is written by scripts/gen-audit-report.mjs when run without --selftest and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **AUDIT-WORKLIST.md** is written by scripts/gen-audit-worklist.mjs.
- **ENRICHMENT-WORKLIST.md** is written by scripts/gen-enrichment-worklist.mjs.
- **REMEDIATION-CHECKLIST.md** is written by scripts/gen-remediation-checklist.mjs.
- **REMEDIATION-WORKLIST.md** is written by scripts/gen-worklist.mjs when run without --selftest.
- **audit_report.md** is written by scripts/gen-audit-report.mjs when run without --selftest.

## Hand-authored

People write .claude/, .github/, assets/, data/, research/, site/ and templates/; 3 writes with paths built at run time may land here.

## Where to start

src/cli.ts → src/sync/publish.ts → src/db/init.ts

Read those in order to follow one run of rk end to end. This path follows rk (a command people run) from its entry, since CI runs only tests, scripts that import no code here and checks.

## What this map cannot see

- 2 imports could not be resolved: `src/cli.ts` imports a path built at run time; `src/mcp/server.ts` imports `zod`, which is not declared.
- 3 writes and 15 reads use paths built at run time and are not named here.
- 1 write goes to places this repository does not track, so it is not listed as generated.
- 2 writes and 77 reads go to a path their caller passes, not to this repository.
- 4 writes and 14 reads go to the directory the command is run in (CHANGELOG.md, CONTRIBUTING.md, LICENSE and 6 more places), not to this repository.
- 1 command is built at run time and not followed.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
