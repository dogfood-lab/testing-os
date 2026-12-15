# star-freight-client: how it works

Mapped at 2026-12-15 from commit 2d41985 by Atlas 1.29.0.

## What this is

8 parts, mostly images (74 files) and Markdown (19); code in Python (5), GDScript (4), CSS (2), TypeScript (2), Astro (1), JavaScript (1) and shell (1). Work enters through 4 doors; the busiest is CI, which reaches 4 parts. It deploys a site to GitHub Pages. People run the game.

## What changed since 2026-12-08 (b8c0985)

Nothing structural changed since 2026-12-08; 1 file changed content.

## What comes in

1. **CI.** On a pull request; on a push touching 13 paths; or by hand. Runs tests/, site/astro.config.mjs and site/src/; checks fuzz/ and scripts/.
2. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
3. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`7 11 * * 6`), Saturday at 11:07 UTC; or by hand. Runs no file this map can see.
4. **the game** (what Godot runs). Starts scenes/main.tscn.

## What happens through CI

1. The workflow runs site/astro.config.mjs and site/src/ in the site and tests/ in tests; it checks fuzz/ in fuzz and scripts/ in scripts.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**the game** (what Godot runs) starts scenes/main.tscn and reaches scripts.

## What breaks what

- **scripts** is imported by 2 parts (fuzz, scenes), and by 1 more only from tests; it sits on the path of 2 doors.
- **the site** is imported by no other part and sits on the path of 2 doors.
- **fuzz** is imported only from tests, by 1 part (tests), and sits on the path of 1 door.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

Every code part is imported by at least one test.

verify.sh runs in no workflow.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, the repository root and site/. The data in assets/ is written by no code this map names; 1 write with a path built at run time may land here.

## Where to start

scenes/main.tscn → scenes/roster.tscn → scripts/roster_scene.gd → scripts/character_node.gd → scripts/pack_loader.gd

Read those in order to follow one run of the game end to end. This path follows the game (what Godot runs) from its entry, since CI runs only tests, scripts that import no code here and checks.

## What this map cannot see

- 1 write and 6 reads use paths built at run time and are not named here.
- 3 reads go to a path their caller passes, not to this repository.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
