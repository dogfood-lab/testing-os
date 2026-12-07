# portlight: how it works

Mapped at 2026-12-07 from commit bd680f4 by Atlas 1.28.0.

## What this is

12 parts, mostly Python (183 files), JavaScript (3), CSS (2), TypeScript (2), Astro (1) and shell (1). Work enters through 7 doors; CI, Release and Release Binaries each reach 2 parts, and CI is followed because a pull request goes through it. It publishes to npm and PyPI. It deploys a site to GitHub Pages. People run portlight.

## What changed since 2026-12-05 (f83b749)

- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`29 18 * * 1`), Monday at 18:29 UTC; or by hand. It runs no file this map can see.
- 1 file added, across 1 part.

## What comes in

1. **CI.** On a pull request to main; on a push to main touching 9 paths; or by hand. Runs tests/; checks src/.
2. **Release.** When a release is published; or by hand. Runs src/portlight/app/cli.py, src/portlight/balance/runner.py, src/portlight/stress/invariants.py and 77 more; checks src/.
3. **Release Binaries.** When a release is published; or by hand. Runs src/portlight/app/cli.py, src/portlight/balance/runner.py, src/portlight/stress/invariants.py and 77 more; builds src/portlight/__main__.py; checks src/.
4. **Deploy Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
5. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`29 18 * * 1`), Monday at 18:29 UTC; or by hand. Runs no file this map can see.
6. **portlight** (a command people run, from package.json). Runs bin/portlight.js.
7. **portlight** (a command people run, from pyproject.toml). Runs src/portlight/app/cli.py.

## What happens through CI

1. The workflow runs tests/ in tests; it checks src/ in src.
2. It writes to artifacts/balance/balance-report.json and artifacts/balance/balance-report.md.
3. It uploads coverage to Codecov.

## Who reads the results

- **artifacts/balance/** is read by tools/run_balance.py.

## The other doors

**Release** runs src/portlight/app/cli.py, src/portlight/balance/runner.py, src/portlight/stress/invariants.py and 77 more, checks src/, writes to artifacts/balance/balance-report.json and artifacts/balance/balance-report.md, and publishes to npm and PyPI.

**Release Binaries** runs src/portlight/app/cli.py, src/portlight/balance/runner.py, src/portlight/stress/invariants.py and 77 more, checks src/, writes to artifacts/balance/balance-report.json and artifacts/balance/balance-report.md, and builds src/portlight/__main__.py into binaries for darwin-arm64, linux-x64 and win-x64 and uploads them to the release, on a release event.

**Deploy Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**portlight** (a command people run, from package.json) runs bin/portlight.js.

**portlight** (a command people run, from pyproject.toml) runs src/portlight/app/cli.py.

## What breaks what

- **src** is imported by 1 part (tools), and by 1 more only from tests; it sits on the path of 4 doors.
- **tests** is imported by no other part and sits on the path of 3 doors.

## What tends to change together

- **src/portlight/app/cli.py** and **src/portlight/app/session.py** changed together in 7 of 10 commits, inside the src part.
- **src/portlight/app/tui/app.py** and **src/portlight/app/tui/screens/dashboard.py** changed together in 5 of 8 commits, inside the src part.
- **src/portlight/app/cli.py** and **src/portlight/app/tui/screens/encounter.py** changed together in 6 of 10 commits, inside the src part.
- **src/portlight/app/session.py** and **src/portlight/app/tui/screens/encounter.py** changed together in 5 of 10 commits, inside the src part.

Confidence is low: fewer than 25 source files reach 10 revisions in the window.

Window: 180 days; a pair counts from 3 shared commits, since 0 source files reach 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

- **bin** is imported by no test.
- **tools** is imported by no test.

test/version.test.js runs in no workflow.

verify.sh runs in no workflow.

## Written but never read

- **artifacts/balance/balance-report.json** is written by src/portlight/balance/reporting.py and read by nothing else in this repository.
- **artifacts/balance/balance-report.md** is written by src/portlight/balance/reporting.py and read by nothing else in this repository.
- **artifacts/stress/stress-report.json** is written by src/portlight/stress/reporting.py and read by nothing else in this repository.
- **artifacts/stress/stress-report.md** is written by src/portlight/stress/reporting.py and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **artifacts/** is written by src/portlight/balance/reporting.py and src/portlight/stress/reporting.py when run from the repository root, and committed.

## Hand-authored

People write .github/, docs/, the repository root and site/. Nothing in this repository writes to them. The data in world-map/ and world/ is written by no code this map names.

## Where to start

src/portlight/app/cli.py → src/portlight/app/session.py → src/portlight/engine/encounter.py → src/portlight/content/factions.py → src/portlight/engine/models.py

Read those in order to follow one run of portlight end to end. This path follows portlight (a command people run, from pyproject.toml) from its entry, since CI runs only tests and checks.

Beside the path, src/portlight/app/cli.py also calls src/portlight/engine/ship_stats.py and src/portlight/engine/naval.py. Beside the path, src/portlight/app/session.py also calls src/portlight/content/armor.py, src/portlight/content/melee_weapons.py, src/portlight/content/ranged_weapons.py, src/portlight/content/fighting_styles.py and 2 more files. Beside the path, src/portlight/engine/encounter.py also calls src/portlight/engine/naval.py.

## What this map cannot see

- 2 imports could not be resolved: `src/portlight/app/tui/screens/encounter.py` imports `portlight.content.weapons`, which is no module on its import path and no declared dependency, twice.
- 2 writes and 130 reads go to a path their caller passes, not to this repository.
- 4 writes go to the directory the command is run in (artifacts/) or a path their caller passes, not to this repository.
- 2 reads go to the directory the command is run in, not to this repository.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
