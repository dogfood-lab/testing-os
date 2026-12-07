# portlight-bounty: how it works

Mapped at 2026-12-07 from commit 4c28670 by Atlas 1.28.0.

## What this is

12 parts, mostly Rust (86 files), Python (15), CSS (2), JavaScript (2), PowerShell (2), TypeScript (2), Astro (1), GDScript (1) and shell (1). Work enters through 6 doors; the busiest is CI, which reaches 6 parts. It deploys a site to GitHub Pages. People run portlight. People run the game. gen_placeholders is a command built from crates/portlight-chart (nothing ships it).

## What changed since 2026-12-06 (2e1d9c5)

- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`53 13 * * 3`), Wednesday at 13:53 UTC; or by hand. It runs no file this map can see.
- 1 file added and 1 changed content, across 2 parts.

## What comes in

1. **CI.** On a pull request; on a push to main except when only **/*.md or docs/** change; or by hand. Runs godot/scenes/harbour_seam.tscn, godot/scenes/main.tscn, tools/parity/check.py and 73 more; checks crates/portlight-chart/src/bin/gen_placeholders.rs, crates/portlight-chart/src/lib.rs, crates/portlight-godot/src/lib.rs and 1 more.
2. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
3. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`53 13 * * 3`), Wednesday at 13:53 UTC; or by hand. Runs no file this map can see.
4. **gen_placeholders** (a command built from crates/portlight-chart, which nothing ships). Runs crates/portlight-chart/src/bin/gen_placeholders.rs.
5. **portlight** (a command people run). Runs crates/portlight-cli/src/main.rs.
6. **the game** (what Godot runs). Starts godot/scenes/main.tscn.

## What happens through CI

1. The workflow runs godot/scenes/harbour_seam.tscn and godot/scenes/main.tscn in godot, 7 files in portlight-chart, crates/portlight-cli/ in portlight-cli, 17 files in portlight-godot, 42 files in portlight-sim, and 7 files in tools; it checks crates/portlight-chart/src/bin/gen_placeholders.rs and crates/portlight-chart/src/lib.rs in portlight-chart, crates/portlight-godot/src/lib.rs in portlight-godot, and crates/portlight-sim/src/lib.rs in portlight-sim.
   1. Inside tools/parity/test_check.py, `broker_paths` does, in order: `load_divergences` and `listed`.
2. It writes to parity/golden/ and parity/saves/custom_captain_v12.json.
3. It also writes to portlight-newgame-smoke/ and portlight-playtest-saves/, which are not tracked.
4. It uploads coverage to Codecov.

## Who reads the results

- **parity/** is read by tools/parity/save_slots.py.

## The other doors

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**gen_placeholders** (a command built from crates/portlight-chart, which nothing ships) runs crates/portlight-chart/src/bin/gen_placeholders.rs and reaches portlight-sim.

**portlight** (a command people run) runs crates/portlight-cli/src/main.rs and reaches portlight-sim.

**the game** (what Godot runs) starts godot/scenes/main.tscn.

## What breaks what

- **portlight-sim** is imported by 3 parts (portlight-chart, portlight-cli, portlight-godot) and sits on the path of 3 doors.
- **portlight-chart** is imported by 1 part (portlight-godot) and sits on the path of 2 doors.
- **godot** is imported by no other part and sits on the path of 2 doors.
- **portlight-cli** is imported by no other part and sits on the path of 2 doors.
- **crates/portlight-sim/data/content.json** is written by tools and read by portlight-sim and tools; a hand edit reaches every reader.
- **parity/golden/** is written by tools and read by tools; a hand edit reaches every reader.

scripts holds only PowerShell and shell files, which this map does not read, so what uses it cannot be seen.

## What tends to change together

- **crates/portlight-sim/src/model.rs** and **crates/portlight-sim/src/snapshot.rs** changed together in 5 of 7 commits, inside the portlight-sim part.
- **crates/portlight-sim/src/lib.rs** and **crates/portlight-sim/src/model.rs** changed together in 6 of 9 commits, inside the portlight-sim part.
- **crates/portlight-sim/src/lib.rs** and **crates/portlight-sim/src/snapshot.rs** changed together in 6 of 9 commits, inside the portlight-sim part.
- **crates/portlight-godot/src/game.rs** and **crates/portlight-godot/src/logic.rs** changed together in 36 of 60 commits, inside the portlight-godot part.
- **crates/portlight-sim/src/save.rs** and **crates/portlight-sim/tests/save_parity.rs** changed together in 8 of 15 commits, inside the portlight-sim part.

1 file changed together with its own test, as expected.

Confidence is low: fewer than 25 source files reach 10 revisions in the window.

Window: 180 days; a pair counts from 3 shared commits, since 15 source files reach 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

- **godot** is imported by no test.
- **site** is imported by no test.

portlight-chart is tested only by the unit tests in its own files.

portlight-cli is tested only by the unit tests in its own files.

portlight-godot is tested only by the unit tests in its own files.

scripts holds only PowerShell and shell files, which this map does not read, so whether a test touches it cannot be seen.

tools/test_build_hf_art_dataset.py runs in no workflow.

## Written but never read

Every written place has a reader.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **crates/portlight-sim/data/content.json** is written by tools/extract_content.py.
- **parity/golden/** is written by tools/parity/check.py.
- **parity/golden/roster_options.json** has a block written by tools/parity/roster_options.py.
- **parity/golden/victory_cases.json** has a block written by tools/parity/victory_cases.py.
- **parity/saves/custom_captain_v12.json** has a block written by tools/parity/custom_captain_save.py.

## Hand-authored

People write .github/ and the repository root. The data in docs/ is written by no code this map names; 7 writes with paths built at run time may land here.

## Where to start

crates/portlight-chart/src/bin/gen_placeholders.rs → crates/portlight-chart/src/lib.rs → crates/portlight-chart/src/assets.rs → crates/portlight-sim/src/content.rs → crates/portlight-sim/src/tuned.rs → crates/portlight-sim/data/content.json → tools/extract_content.py

Read those in order to follow one run of gen_placeholders end to end. This path follows gen_placeholders (a command built from crates/portlight-chart, which nothing ships) from its entry, since CI runs only tests, scripts that import no code here and checks.

## What this map cannot see

- 2 imports could not be resolved: `crates/portlight-sim/src/memory.rs` imports `md5::Digest`; `crates/portlight-sim/src/memory.rs` imports `md5::Md5`.
- 7 writes and 18 reads use paths built at run time and are not named here.
- 2 writes go to places this repository does not track, so they are not listed as generated.
- 11 writes and 20 reads go to a path their caller passes, not to this repository.
- 1 write and 1 read go to a temporary directory, not to this repository.
- 5 files belong to no part: hf/portlight-bounty-landing-art/README.md, hf/portlight-bounty-landing-art/metadata.jsonl, playtest/README.md and 2 more.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
