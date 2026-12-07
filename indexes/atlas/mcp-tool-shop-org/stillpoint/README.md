# stillpoint: how it works

Mapped at 2026-12-07 from commit 105ce95 by Atlas 1.28.0.

## What this is

7 parts, mostly TypeScript (26 files), CSS (3), JavaScript (3), Rust (2), Astro (1), HTML (1) and PowerShell (1). Work enters through 4 doors; the busiest is CI, which reaches 2 parts. It deploys a site to GitHub Pages. stillpoint is a desktop app built from apps/desktop/src-tauri (nothing ships it).

## What changed since 2026-12-05 (74a73b8)

- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`23 7 * * 1`), Monday at 07:23 UTC; or by hand. It runs no file this map can see.
- 1 file added and 9 changed content, across 6 parts.

## What comes in

1. **CI.** On a pull request; on a push to main touching 8 paths; or by hand. Runs packages/server/src/routes/api.test.ts, packages/server/src/routes/events.test.ts, packages/ui/src/ and 1 more.
2. **Deploy site to GitHub Pages.** On a pull request touching 2 paths; on a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
3. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`23 7 * * 1`), Monday at 07:23 UTC; or by hand. Runs no file this map can see.
4. **stillpoint** (a desktop app built from apps/desktop/src-tauri, which nothing ships). Runs apps/desktop/src-tauri/src/main.rs.

## What happens through CI

1. The workflow runs packages/server/src/routes/api.test.ts and packages/server/src/routes/events.test.ts in server and packages/ui/src/ and packages/ui/vite.config.ts in ui.
2. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site on a push.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**stillpoint** (a desktop app built from apps/desktop/src-tauri, which nothing ships) runs apps/desktop/src-tauri/src/main.rs.

## What breaks what

- **server** is called over HTTP by 1 part (ui) and sits on the path of 1 door.
- **apps/desktop/msix/Assets/** is written by desktop and read by desktop; a hand edit reaches every reader.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

- **ui** is imported by no test.

4 test files run in no workflow: packages/server/src/engine-manager.test.ts, packages/server/src/presets.test.ts, packages/server/src/state.test.ts and 1 more.

## Written but never read

- **apps/desktop/src-tauri/gen/schemas/** is written by apps/desktop/src-tauri/build.rs (a build script) and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **apps/desktop/msix/Assets/** is written by apps/desktop/msix/gen-assets.mjs.
- **apps/desktop/src-tauri/gen/schemas/** is written by apps/desktop/src-tauri/build.rs (a build script).
- **apps/desktop/src-tauri/icons/** is written by apps/desktop/src-tauri/gen-icons.mjs.

## Hand-authored

People write .github/, the repository root and site/. Nothing in this repository writes to them. The data in .claude/ is written by no code this map names.

## Where to start

.github/workflows/ci.yml → packages/server/src/server.ts → packages/server/src/routes/api.ts → packages/server/src/preset-store.ts → packages/server/src/state.ts

Read those in order to follow one pull request end to end.

Beside the path, packages/server/src/server.ts also calls packages/server/src/routes/events.ts.

## What this map cannot see

- 2 writes and 12 reads go to a path their caller passes, not to this repository.
- 4 test files under `packages/server/src/` are not run by CI on Linux, where the shell expands `**` as one directory level.
- ui calls server over HTTP at 13 routes, a link no import shows: the map draws it, and no door's reach follows it.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
