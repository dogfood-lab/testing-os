# star-freight: how it works

Mapped at 2026-12-15 from commit 8d6a9d3 by Atlas 1.29.0.

## What this is

9 parts, mostly Python (209 files), CSS (2), TypeScript (2), Astro (1) and JavaScript (1). Work enters through 6 doors; the busiest is CI, which reaches 4 parts. It publishes to PyPI. It deploys a site to GitHub Pages. People run starfreight.

## What changed since 2026-12-08 (b9a386f)

Nothing structural changed since 2026-12-08; 2 files changed content.

## What comes in

1. **CI.** On a pull request; on a push touching 13 paths; or by hand. Runs tests/; checks dogfood/, fuzz/ and src/.
2. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
3. **Publish to PyPI.** When a tag matching `v*` is pushed; when a release is published; or by hand. Checks src/portlight/.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`53 2 * * 4`), Thursday at 02:53 UTC; or by hand. Runs no file this map can see.
5. **Release Binaries.** When a tag matching `v*` is pushed; or by hand. Runs no file this map can see.
6. **starfreight** (a command people run). Runs src/portlight/app/cli.py.

## What happens through CI

1. The workflow runs tests/ in tests; it checks dogfood/ in dogfood, fuzz/ in fuzz and src/ in src.
2. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**Publish to PyPI** checks src/portlight/, publishes to PyPI, and creates a GitHub release and uploads release-assets/* and files named at run time to the release when run by hand.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**Release Binaries** runs no file this map can see, creates a GitHub release, and uploads release-assets/*, sigs/* and files named at run time to the release.

**starfreight** (a command people run) runs src/portlight/app/cli.py.

## What breaks what

- **src** is imported by 2 parts (dogfood, fuzz), and by 1 more only from tests; it sits on the path of 3 doors.
- **fuzz** is imported only from tests, by 1 part (tests), and sits on the path of 1 door.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

- **dogfood** is imported by no test.

## Written but never read

- **dogfood/wave1_results.json** is written by dogfood/run_wave1.py and read by nothing else in this repository.
- **dogfood/wave2_results.json** is written by dogfood/run_wave2.py and read by nothing else in this repository.
- **dogfood/wave3_results.json** is written by dogfood/run_wave3.py and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **dogfood/wave1_results.json** is written by dogfood/run_wave1.py.
- **dogfood/wave2_results.json** is written by dogfood/run_wave2.py.
- **dogfood/wave3_results.json** is written by dogfood/run_wave3.py.

## Hand-authored

People write .github/, design/, the repository root, site/ and world/; 1 write with a path built at run time may land here.

## Where to start

src/portlight/app/cli.py → src/portlight/app/session.py → src/portlight/content/contracts.py → src/portlight/engine/contracts.py → src/portlight/engine/reputation.py → src/portlight/engine/models.py

Read those in order to follow one run of starfreight end to end. This path follows starfreight (a command people run) from its entry, since CI runs only tests and checks.

Beside the path, src/portlight/app/cli.py also calls src/portlight/engine/encounter.py, src/portlight/engine/captain_memory.py, src/portlight/engine/underworld.py, src/portlight/engine/weapon_provenance.py and 3 more files.

## What this map cannot see

- 2 imports could not be resolved: `src/portlight/app/tui/screens/encounter.py` imports `portlight.content.weapons`, which is no module on its import path and no declared dependency, twice.
- 1 write uses a path built at run time and is not named here.
- 6 writes and 124 reads go to a path their caller passes, not to this repository.
- 2 reads go to the directory the command is run in, not to this repository.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
