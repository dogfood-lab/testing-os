# sovereignty: how it works

Mapped at 2026-12-07 from commit eb7acc9 by Atlas 1.28.0.

## What this is

14 parts, mostly Python (125 files), TypeScript (61), JavaScript (21), CSS (19), Rust (6), shell (5), HTML (4) and Astro (2). Work enters through 9 doors; the busiest is CI, which reaches 11 parts. It publishes to PyPI, @mcptoolshop/sovereignty to npm, and a container image. It deploys a site to GitHub Pages. People run sov and sovereignty. People install the sov-tauri-shell desktop app.

## What changed since 2026-12-05 (eb6c5e6)

- CI's schedule trigger now also names `0 14 * * 1` and no longer names `0 14 * * *`.
- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`19 12 * * 6`), Saturday at 12:19 UTC; or by hand. It runs no file this map can see.
- 1 file added and 10 changed content, across 4 parts.

## What comes in

1. **CI.** On a pull request; on a push touching 12 paths; on a schedule (`0 14 * * 1`), Monday at 14:00 UTC; or by hand. On a schedule or by hand, it runs sov_daemon/__init__.py. Except on a schedule, it runs .github/scripts/check-publish-yml.py, scripts/check-theme-tokens.sh, scripts/check-voice.sh and 149 more; checks .pip-audit-ignore, sov_cli/, sov_daemon/ and 30 more.
2. **Container image.** When a release is published; or by hand. Runs docker/entrypoint.sh, sov_cli/main.py and sov_daemon/__main__.py; checks sov_cli/, sov_daemon/, sov_engine/ and 8 more; packs LICENSE, README.md, docker/healthcheck.py and 1 more into an image.
3. **Release.** When a release is published; or by hand. Runs .github/scripts/generate-latest-json.py, .github/scripts/stage-tauri-artifacts.sh, app/src-tauri/build.rs and 59 more; builds sov_cli/__main__.py and app/src-tauri/src/main.rs; checks sov_cli/, sov_daemon/, sov_engine/ and 9 more.
4. **Deploy site to GitHub Pages.** On a pull request touching 2 paths; on a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
5. **npm launcher.** When a release is published; or by hand. Runs npm/test/.
6. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`19 12 * * 6`), Saturday at 12:19 UTC; or by hand. Runs no file this map can see.
7. **sov** (a command people run). Runs sov_cli/main.py.
8. **sov-tauri-shell** (the desktop app people install). Runs app/src-tauri/src/main.rs.
9. **sovereignty** (a command people run). Runs npm/bin/sovereignty.js.

## What happens through CI

1. On a schedule or by hand, it runs sov_daemon/__init__.py.
2. Except on a schedule, it runs .github/scripts/check-publish-yml.py, scripts/check-theme-tokens.sh, scripts/check-voice.sh and 149 more; checks .pip-audit-ignore, sov_cli/, sov_daemon/ and 30 more.
3. It writes to app/src-tauri/gen/schemas, which is not tracked.
4. It uploads coverage to Codecov.
5. It scans for secrets with TruffleHog.

## Who reads the results

CI writes only to app/src-tauri/gen/schemas, which is not tracked.

## The other doors

**Container image** runs docker/entrypoint.sh, sov_cli/main.py and sov_daemon/__main__.py, checks sov_cli/, sov_daemon/, sov_engine/ and 8 more, packs LICENSE, README.md, docker/healthcheck.py and 1 more into an image, and publishes a container image.

**Release** runs .github/scripts/generate-latest-json.py, .github/scripts/stage-tauri-artifacts.sh, app/src-tauri/build.rs and 59 more, checks sov_cli/, sov_daemon/, sov_engine/ and 9 more, writes to app/src-tauri/gen/schemas, which is not tracked, publishes to PyPI, and builds app/src-tauri/src/main.rs and sov_cli/__main__.py into binaries for darwin-arm64, darwin-universal, linux-x64 and win-x64 and uploads them to the release.

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site on a push to main or by hand.

**npm launcher** runs npm/test/ and publishes @mcptoolshop/sovereignty to npm.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**sov** (a command people run) runs sov_cli/main.py and reaches sov_daemon, sov_engine and sov_transport.

**sov-tauri-shell** (the desktop app people install) runs app/src-tauri/src/main.rs.

**sovereignty** (a command people run) runs npm/bin/sovereignty.js.

## What breaks what

- **sov_engine** is imported by 3 parts (assets, sov_cli, sov_daemon), and by 1 more only from tests; it sits on the path of 4 doors.
- **sov_transport** is imported by 3 parts (sov_cli, sov_daemon, sov_engine), and by 1 more only from tests; it sits on the path of 4 doors.
- **sov_cli** is imported by 2 parts (sov_daemon, sov_engine), and by 1 more only from tests; it sits on the path of 4 doors.
- **sov_daemon** is imported by 1 part (sov_cli), and by 1 more only from tests; it sits on the path of 4 doors.
- **app** is imported by no other part and sits on the path of 3 doors.
- **.github** is imported by no other part and sits on the path of 2 doors.
- **docker** is imported by no other part and sits on the path of 2 doors.
- **assets/print/source/print-bundle.js** is written by assets and read by assets, and by 1 test; a hand edit reaches every reader.

scripts holds only shell files, which this map does not read, so what uses it cannot be seen.

## What tends to change together

- **site/src/site-config.ts** and **sov_daemon/__init__.py** changed together in 6 of 10 commits, though neither part imports the other.

Confidence is low: fewer than 25 source files reach 10 revisions in the window.

Window: 180 days; a pair counts from 3 shared commits, since 1 source file reaches 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

- **assets** is imported by no test.

npm is tested only by its package's own test script, which a workflow runs.

scripts holds only shell files, which this map does not read, so whether a test touches it cannot be seen.

## Written but never read

Every written place has a reader.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **assets/print/source/print-bundle.js** is written by assets/print/source/compile-jsx.mjs.

## Hand-authored

People write .github/, docker/, docs/, the repository root and site/; 1 write with a path built at run time may land here.

## Where to start

.github/workflows/ci.yml → sov_daemon/__init__.py → sov_daemon/lifecycle.py → sov_engine/io_utils.py → sov_engine/proof.py

Read those in order to follow one pull request end to end.

Beside the path, sov_engine/io_utils.py also calls sov_engine/schemas.py.

## What this map cannot see

- 37 import sites name a declared dependency that shares its name with a local module (xrpl); they are read as the dependency, which is not in this repository.
- 3 imports could not be resolved: `assets/print/source/render.mjs` imports `puppeteer-core`, which is not declared; `assets/print/source/vendor/react-dom.production.min.js` imports `react`, which is not declared; `sov_cli/main.py` imports a path built at run time.
- 1 write and 35 reads use paths built at run time and are not named here.
- 1 write goes to places this repository does not track, so it is not listed as generated.
- 3 writes and 42 reads go to a path their caller passes, not to this repository.
- 1 write and 4 reads go to the directory the command is run in (.sov/, README.md and docs/), not to this repository.
- 1 command is built at run time and not followed.
- There is a compose.yaml that no workflow runs; what deploys from it does so from outside this repository, and is not on this page.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
