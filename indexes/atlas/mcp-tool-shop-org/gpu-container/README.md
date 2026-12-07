# gpu-container: how it works

Mapped at 2026-12-07 from commit 8c1aa33 by Atlas 1.28.0.

## What this is

10 parts, mostly Python (33 files), JavaScript (3), CSS (2), TypeScript (2) and Astro (1). Work enters through 11 doors; the busiest is CI, which reaches 3 parts. It publishes to PyPI, gpu-container to npm, and a container image. It deploys a site to GitHub Pages. People run gpu-container, gpu-container-concentration, gpu-container-plan, gpu-container-profile, gpu-container-receipt and gpu-container-watchdog.

## What changed since 2026-12-05 (eb1e7fb)

- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`41 17 * * 1`), Monday at 17:41 UTC; or by hand. It runs no file this map can see.
- 1 file added, across 1 part.

## What comes in

1. **CI.** On a pull request touching 9 paths; on a push touching 9 paths; or by hand. Runs gpu_container/watchdog.py, scripts/verify.py and tests/; checks gpu_container/.
2. **Release.** When a release is published; or by hand. Runs gpu_container/profiler/cli.py; builds gpu_container/__main__.py; checks gpu_container/; packs LICENSE, README.md and pyproject.toml into an image.
3. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`41 17 * * 1`), Monday at 17:41 UTC; or by hand. Runs no file this map can see.
5. **gpu-container** (a command people run, from npm/package.json). Runs npm/bin/gpu-container.js.
6. **gpu-container** (a command people run, from pyproject.toml). Runs gpu_container/__main__.py.
7. **gpu-container-concentration** (a command people run). Runs gpu_container/planner/concentration_cli.py.
8. **gpu-container-plan** (a command people run). Runs gpu_container/planner/cli.py.
9. **gpu-container-profile** (a command people run). Runs gpu_container/profiler/cli.py.
10. **gpu-container-receipt** (a command people run). Runs gpu_container/planner/receipt_cli.py.
11. **gpu-container-watchdog** (a command people run). Runs gpu_container/watchdog.py.

## What happens through CI

1. The workflow runs gpu_container/watchdog.py in gpu_container, scripts/verify.py in scripts and tests/ in tests; it checks gpu_container/ in gpu_container.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Release** runs gpu_container/profiler/cli.py, checks gpu_container/, packs LICENSE, README.md and pyproject.toml into an image, publishes to PyPI, gpu-container to npm, and a container image, and builds gpu_container/__main__.py into binaries for darwin-arm64, linux-x64 and win-x64 and uploads them to the release.

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**gpu-container** (a command people run, from npm/package.json) runs npm/bin/gpu-container.js.

**gpu-container** (a command people run, from pyproject.toml) runs gpu_container/__main__.py.

**gpu-container-concentration** (a command people run) runs gpu_container/planner/concentration_cli.py.

**gpu-container-plan** (a command people run) runs gpu_container/planner/cli.py.

**gpu-container-profile** (a command people run) runs gpu_container/profiler/cli.py.

**gpu-container-receipt** (a command people run) runs gpu_container/planner/receipt_cli.py.

**gpu-container-watchdog** (a command people run) runs gpu_container/watchdog.py.

## What breaks what

- **gpu_container** is imported by 1 part (scripts), and by 1 more only from tests, is run as a child process by 1 part (scripts), and sits on the path of 8 doors.
- **tests** is run as a child process by 1 part (scripts) and sits on the path of 1 door.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

- **npm** is imported by no test.
- **scripts** is imported by no test.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .claude/, .github/, docs/, the repository root and site/. The data in assets/ is written by no code this map names; 4 writes with paths built at run time may land here.

## Where to start

.github/workflows/ci.yml → gpu_container/watchdog.py → gpu_container/errors.py

Read those in order to follow one pull request end to end.

## What this map cannot see

- 2 imports could not be resolved: `.claude/hooks/pre-tool-use.mjs` imports `../../E:/AI/role-os/src/hooks.mjs`, which is not in this repository; `gpu_container/__main__.py` imports a path built at run time.
- 4 writes and 5 reads use paths built at run time and are not named here.
- 11 writes and 12 reads go to a path their caller passes, not to this repository.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
