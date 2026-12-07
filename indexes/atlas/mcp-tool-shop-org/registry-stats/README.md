# registry-stats: how it works

Mapped at 2026-12-07 from commit 085947e by Atlas 1.28.0.

## What this is

8 parts, mostly TypeScript (45 files), C# (10), JavaScript (9), Astro (6), HTML (4) and CSS (3). Work enters through 8 doors; Desktop CI (MSIX) and Daily Refresh each reach 3 parts, and Desktop CI (MSIX) is followed because a pull request goes through it. It publishes to npm. It deploys a site to GitHub Pages. People run registry-stats. People import @mcptoolshop/registry-stats.

## What changed since 2026-12-05 (5ae318e)

- Daily Refresh's schedule trigger now also names `0 6 * * 1` and no longer names `0 6 * * *`.
- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`19 22 * * 1`), Monday at 22:19 UTC; or by hand. It runs no file this map can see.
- 1 file added and 2 changed content, across 1 part.

## What comes in

1. **Desktop CI (MSIX).** On a pull request to main touching 2 paths; on a push to main touching 2 paths; or by hand. Runs site/scripts/audit.mjs, desktop/RegistryPulse.Tests/RegistryPulse.Tests.csproj, site/astro.config.mjs and 2 more; builds src/index.ts and desktop/RegistryPulse.Desktop/RegistryPulse.Desktop.csproj. On a push to main or by hand, it also runs site/scripts/fetch-stats.mjs.
2. **Daily Refresh.** On a schedule (`0 6 * * 1`), Monday at 06:00 UTC; or by hand. Runs site/scripts/fetch-stats.mjs, src/backend-fixes.test.ts, src/bulk-settle.test.ts and 25 more; builds src/index.ts.
3. **CI.** On a pull request; on a push to main touching 8 paths; or by hand. Runs src/backend-fixes.test.ts, src/bulk-settle.test.ts, src/cache.test.ts and 24 more; builds src/index.ts; checks src/.
4. **Deploy site to GitHub Pages.** On a pull request touching 3 paths; on a push to main touching 3 paths; on a schedule (`0 7 * * 1`), Monday at 07:00 UTC; or by hand. Runs site/scripts/audit.mjs, site/astro.config.mjs and site/src/; builds src/index.ts. Except on a pull request, it also runs site/scripts/fetch-stats.mjs.
5. **Release.** When a release is published; or by hand. Runs src/backend-fixes.test.ts, src/bulk-settle.test.ts, src/cache.test.ts and 24 more; builds src/index.ts.
6. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`19 22 * * 1`), Monday at 22:19 UTC; or by hand. Runs no file this map can see.
7. **@mcptoolshop/registry-stats** (the package people import). Loads src/index.ts.
8. **registry-stats** (a command people run). Runs src/cli.ts.

## What happens through Desktop CI (MSIX)

1. The workflow runs desktop/RegistryPulse.Tests/RegistryPulse.Tests.csproj in desktop and site/scripts/audit.mjs, site/astro.config.mjs and site/src/ in the site; it builds desktop/RegistryPulse.Desktop/RegistryPulse.Desktop.csproj in desktop and src/index.ts in src.
2. On a push to main or by hand, it also runs site/scripts/fetch-stats.mjs.
3. On a push to main or by hand, it writes to site/public/data/packages.json, site/public/data/stats.json, site/src/data/history.json, site/src/data/snapshots.json and site/src/data/stats.json.

## Who reads the results

Only Desktop CI (MSIX) itself reads what it writes.

## The other doors

**Daily Refresh** runs site/scripts/fetch-stats.mjs, src/backend-fixes.test.ts, src/bulk-settle.test.ts and 25 more, builds src/index.ts, writes to site/public/data/packages.json, site/public/data/stats.json, site/src/data/history.json, site/src/data/snapshots.json and site/src/data/stats.json, and commits site/public/data/packages.json, site/public/data/stats.json, site/src/data/history.json, site/src/data/snapshots.json and site/src/data/stats.json, then pushes to a branch for review, never to main.

**CI** runs src/backend-fixes.test.ts, src/bulk-settle.test.ts, src/cache.test.ts and 24 more, builds src/index.ts, and checks src/.

**Deploy site to GitHub Pages** runs site/scripts/audit.mjs, site/astro.config.mjs and site/src/, builds src/index.ts, runs site/scripts/fetch-stats.mjs except on a pull request, writes to site/public/data/packages.json, site/public/data/stats.json, site/src/data/history.json, site/src/data/snapshots.json and site/src/data/stats.json except on a pull request, and commits site/public/data/packages.json, site/public/data/stats.json, site/src/data/history.json, site/src/data/snapshots.json and site/src/data/stats.json, then pushes to a branch for review, never to main, and deploys the site, except on a pull request.

**Release** runs src/backend-fixes.test.ts, src/bulk-settle.test.ts, src/cache.test.ts and 24 more, builds src/index.ts, and publishes to npm.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**@mcptoolshop/registry-stats** (the package people import) loads src/index.ts.

**registry-stats** (a command people run) runs src/cli.ts.

## What breaks what

- **src** is imported by 1 part (the site), and by 1 more only from tests; it sits on the path of 7 doors.
- **the site** is imported by no other part and sits on the path of 3 doors.
- **test** is imported by no other part and sits on the path of 3 doors.
- **site/src/data/stats.json** is written by .github and the site, and read by the site; a hand edit reaches every reader.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since 0 source files reach 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

- **desktop** is imported by no test.

## Written but never read

- **site/public/data/packages.json** is written by .github/workflows/daily-refresh.yml, .github/workflows/pages.yml and site/scripts/fetch-stats.mjs, and read by nothing else in this repository.
- **site/public/data/stats.json** is written by .github/workflows/daily-refresh.yml, .github/workflows/pages.yml and site/scripts/fetch-stats.mjs, and read by nothing else in this repository.
- **site/src/data/history.json** is written by .github/workflows/daily-refresh.yml, .github/workflows/pages.yml and site/scripts/fetch-stats.mjs, and read by nothing else in this repository.
- **site/src/data/snapshots.json** is written by .github/workflows/daily-refresh.yml, .github/workflows/pages.yml and site/scripts/fetch-stats.mjs, and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **.claude/** is written by github-actions[bot], which added every file in it.
- **assets/** is written by github-actions[bot], which added every file in it.
- **site/public/data/packages.json** is written by .github/workflows/daily-refresh.yml, .github/workflows/pages.yml and site/scripts/fetch-stats.mjs.
- **site/public/data/stats.json** is written by .github/workflows/daily-refresh.yml, .github/workflows/pages.yml and site/scripts/fetch-stats.mjs.
- **site/src/data/history.json** is written by .github/workflows/daily-refresh.yml, .github/workflows/pages.yml and site/scripts/fetch-stats.mjs.
- **site/src/data/snapshots.json** is written by .github/workflows/daily-refresh.yml, .github/workflows/pages.yml and site/scripts/fetch-stats.mjs.
- **site/src/data/stats.json** is written by .github/workflows/daily-refresh.yml, .github/workflows/pages.yml and site/scripts/fetch-stats.mjs.

## Hand-authored

People write .github/ and the repository root. Nothing in this repository writes to them.

## Where to start

.github/workflows/desktop-ci.yml → src/index.ts → src/fetch.ts → src/types.ts

Read those in order to follow one pull request end to end.

## What this map cannot see

- 4 imports could not be resolved: `desktop/RegistryPulse.Desktop/Resources/Raw/wwwroot/registry-stats/vendor/chartjs-plugin-zoom.min.js` imports `chart.js`, which is not declared; `desktop/RegistryPulse.Desktop/Resources/Raw/wwwroot/registry-stats/vendor/chartjs-plugin-zoom.min.js` imports `chart.js/helpers`, which is not declared; `desktop/RegistryPulse.Desktop/Resources/Raw/wwwroot/registry-stats/vendor/chartjs-plugin-zoom.min.js` imports `hammerjs`, which is not declared; and 1 more.
- 45 reads go to a path their caller passes, not to this repository.
- 1 write and 3 reads go to the directory the command is run in (registry-stats.config.json), not to this repository.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
