# sensor-humor: how it works

Mapped at 2026-12-15 from commit b25e050 by Atlas 1.29.0.

## What this is

8 parts, mostly TypeScript (104 files), JavaScript (4), CSS (2), Astro (1), Python (1) and shell (1). Work enters through 6 doors; the busiest is Release, which reaches 4 parts. It publishes to npm and a container image. It deploys a site to GitHub Pages. People run sensor-humor. People import @mcptoolshop/sensor-humor.

## What changed since 2026-12-13 (733143c)

Nothing structural changed since 2026-12-13; no file changed.

## What comes in

1. **Release.** When a tag matching `v*` is pushed; or by hand. Runs scripts/check-pack.mjs, tests/capture.test.ts, tests/character-director.test.ts and 31 more; builds src/. On a run by hand with dry_run false, it also runs src/index.ts; packs package-lock.json, package.json, tsconfig.build.json and 1 more into an image.
2. **CI.** On a pull request; on a push touching 14 paths; or by hand. Runs scripts/check-pack.mjs, tests/capture.test.ts, tests/character-director.test.ts and 31 more; builds src/.
3. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`29 7 * * 4`), Thursday at 07:29 UTC; or by hand. Runs no file this map can see.
5. **@mcptoolshop/sensor-humor** (the package people import). Loads src/index.ts and src/compass.ts.
6. **sensor-humor** (a command people run). Runs src/index.ts.

## What happens through Release

1. The workflow runs scripts/check-pack.mjs in scripts and 33 files in tests; it builds src/ in src.
2. On a run by hand with dry_run false, it also runs src/index.ts; packs package-lock.json, package.json, tsconfig.build.json and 1 more into an image.
3. It uploads dist-tarballs/* and files named at run time to the release.
4. It publishes to npm and a container image, and creates a GitHub release, (on a run by hand, only with dry_run false).

## Who reads the results

Release writes nothing this map can see.

## The other doors

**CI** runs scripts/check-pack.mjs, tests/capture.test.ts, tests/character-director.test.ts and 31 more, builds src/, uploads coverage to Codecov, and scans for secrets with TruffleHog.

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**@mcptoolshop/sensor-humor** (the package people import) loads src/index.ts and src/compass.ts.

**sensor-humor** (a command people run) runs src/index.ts.

## What breaks what

- **src** is imported by 1 part (scripts), and by 1 more only from tests; it sits on the path of 4 doors.
- **scripts** is imported by no other part and sits on the path of 2 doors.
- **tests** is imported by no other part and sits on the path of 2 doors.

## What tends to change together

- **src/tools/heckle.ts** and **src/tools/roast.ts** changed together in 8 of 9 commits, inside the src part.
- **src/tools/catchphrase.ts** and **src/tools/roast.ts** changed together in 7 of 9 commits, inside the src part.
- **src/ollama.ts** and **src/tools/catchphrase.ts** changed together in 6 of 8 commits, inside the src part.
- **src/tools/heckle.ts** and **src/types.ts** changed together in 6 of 8 commits, inside the src part.
- **src/tools/comic_timing.ts** and **src/tools/roast.ts** changed together in 8 of 11 commits, inside the src part.

1 file changed together with its own test, as expected.

Confidence is low: fewer than 25 source files reach 10 revisions in the window.

Window: 180 days; a pair counts from 3 shared commits, since 4 source files reach 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

Every code part is touched by at least one test.

scripts is touched by tests only through a spawn: a test runs its files as a child process.

verify.sh runs in no workflow.

## Written but never read

- **swarms/mcp-tool-shop-org--sensor-humor/evidence/study-swarm-feature-pass-2026-09/citation-receipt.json** is written by swarms/mcp-tool-shop-org--sensor-humor/evidence/study-swarm-feature-pass-2026-09/run-gate.mjs and read by nothing else in this repository.
- **swarms/mcp-tool-shop-org--sensor-humor/evidence/study-swarm-feature-pass-2026-09/gate-result.json** is written by swarms/mcp-tool-shop-org--sensor-humor/evidence/study-swarm-feature-pass-2026-09/run-gate.mjs and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **swarms/mcp-tool-shop-org--sensor-humor/evidence/study-swarm-feature-pass-2026-09/citation-receipt.json** is written by swarms/mcp-tool-shop-org--sensor-humor/evidence/study-swarm-feature-pass-2026-09/run-gate.mjs.
- **swarms/mcp-tool-shop-org--sensor-humor/evidence/study-swarm-feature-pass-2026-09/gate-result.json** is written by swarms/mcp-tool-shop-org--sensor-humor/evidence/study-swarm-feature-pass-2026-09/run-gate.mjs.

## Hand-authored

People write .github/, docs/, the repository root and site/; 2 writes with paths built at run time may land here.

## Where to start

.github/workflows/ci.yml → src/index.ts → src/ollama.ts → src/providers/config.ts → src/providers/neon.ts → src/types.ts

Read those in order to follow one pull request end to end.

Beside the path, src/index.ts also calls src/compass.ts. Beside the path, src/ollama.ts also calls src/providers/colab.ts.

## What this map cannot see

- 1 import could not be resolved: `swarms/mcp-tool-shop-org--sensor-humor/evidence/study-swarm-feature-pass-2026-09/run-gate.mjs` imports `../../../../E:/AI/role-os/src/verify-citations.mjs`, which is not in this repository.
- 2 writes use paths built at run time and are not named here.
- 5 writes and 19 reads go to a path their caller passes, not to this repository.
- 3 writes and 3 reads go to the home directory (.sensor-humor/) or a path their caller passes, not to this repository.
- 3 commands are built at run time and not followed, all of them in tests.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
