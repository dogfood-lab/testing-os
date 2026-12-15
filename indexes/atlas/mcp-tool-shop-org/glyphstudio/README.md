# glyphstudio: how it works

Mapped at 2026-12-15 from commit 80e21bd by Atlas 1.29.0.

## What this is

16 parts, mostly TypeScript (430 files), Rust (51), JavaScript (21), CSS (4), Astro (1) and HTML (1). Work enters through 9 doors; the busiest is CI, which reaches 5 parts. It deploys a site to GitHub Pages. People run glyphstudio-mcp. fuzz_pixel_ops, fuzz_project_io and fuzz_scene_io are commands built from fuzz (nothing ships them). glyphstudio is a desktop app built from apps/desktop/src-tauri (nothing ships it).

## What changed since 2026-12-13 (044a0aa)

Nothing structural changed since 2026-12-13; no file changed.

## What comes in

1. **CI.** On a pull request to main; on a push to main touching 11 paths; or by hand. Runs apps/desktop/src-tauri/build.rs, apps/desktop/src-tauri/src/commands/export.rs, apps/desktop/src-tauri/src/engine/anchor.rs and 204 more; checks apps/desktop/src/, packages/domain/src/, packages/mcp-sprite-server/src/ and 173 more.
2. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
3. **Dogfood.** By hand. Runs no file this map can see.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`29 8 * * 6`), Saturday at 08:29 UTC; or by hand. Runs no file this map can see.
5. **glyphstudio-mcp** (a command people run). Runs packages/mcp-sprite-server/src/cli.ts.
6. **fuzz_pixel_ops** (a command built from fuzz, which nothing ships). Runs fuzz/fuzz_targets/fuzz_pixel_ops.rs.
7. **fuzz_project_io** (a command built from fuzz, which nothing ships). Runs fuzz/fuzz_targets/fuzz_project_io.rs.
8. **fuzz_scene_io** (a command built from fuzz, which nothing ships). Runs fuzz/fuzz_targets/fuzz_scene_io.rs.
9. **glyphstudio** (a desktop app built from apps/desktop/src-tauri, which nothing ships). Runs apps/desktop/src-tauri/src/main.rs.

## What happens through CI

1. The workflow runs 82 files in desktop, 5 files in domain, 27 files in mcp-sprite-server, and 83 files in state; it checks apps/desktop/src/ in desktop, packages/domain/src/ in domain, packages/mcp-sprite-server/src/ in mcp-sprite-server and packages/state/src/ in state.
2. That reaches api-contract (4 files).
3. It writes to apps/desktop/src-tauri/gen/schemas/ and packages/mcp-sprite-server/fixtures/golden/.
4. It uploads coverage to Codecov.

## Who reads the results

- **apps/desktop/src-tauri/gen/schemas/** has no reader in this repository.
- **packages/mcp-sprite-server/fixtures/golden/** is read by packages/mcp-sprite-server/examples/run-workflows.ts, and by 1 test.

## The other doors

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**Dogfood** runs no file this map can see and sends a dispatch to dogfood-lab/testing-os.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**glyphstudio-mcp** (a command people run) runs packages/mcp-sprite-server/src/cli.ts and reaches api-contract, domain and state.

**fuzz_pixel_ops** (a command built from fuzz, which nothing ships) runs fuzz/fuzz_targets/fuzz_pixel_ops.rs.

**fuzz_project_io** (a command built from fuzz, which nothing ships) runs fuzz/fuzz_targets/fuzz_project_io.rs.

**fuzz_scene_io** (a command built from fuzz, which nothing ships) runs fuzz/fuzz_targets/fuzz_scene_io.rs.

**glyphstudio** (a desktop app built from apps/desktop/src-tauri, which nothing ships) runs apps/desktop/src-tauri/src/main.rs.

## What breaks what

- **domain** is imported by 4 parts (api-contract, desktop, mcp-sprite-server, state) and sits on the path of 2 doors.
- **api-contract** is imported by 2 parts (desktop, state) and sits on the path of 2 doors.
- **state** is imported by 2 parts (desktop, mcp-sprite-server) and sits on the path of 2 doors.
- **fuzz** is imported by no other part and sits on the path of 3 doors.
- **desktop** is imported by no other part and sits on the path of 2 doors.
- **mcp-sprite-server** is imported by no other part and sits on the path of 2 doors.
- **packages/mcp-sprite-server/fixtures/golden/** holds files written by mcp-sprite-server and read by mcp-sprite-server, and by 1 test; a hand edit reaches every reader.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

- **fuzz** is imported by no test.
- **scripts** is imported by no test.
- **showcase** is imported by no test.

## Written but never read

- **apps/desktop/src-tauri/gen/schemas/** is written by apps/desktop/src-tauri/build.rs (a build script) and read by nothing else in this repository.
- **docs/dogfood/character-sprite/** is written by scripts/translate-character.mjs and read by nothing else in this repository.
- **docs/dogfood/prop-sprite/** is written by scripts/translate-prop.mjs and read by nothing else in this repository.
- **docs/dogfood/stage43-creature/** is written by scripts/dogfood-43-creature.mjs and read by nothing else in this repository.
- **docs/dogfood/stage43-humanoid/** is written by scripts/dogfood-43-humanoid.mjs and read by nothing else in this repository.
- **docs/dogfood/stage43-prop/** is written by scripts/dogfood-43-prop.mjs and read by nothing else in this repository.
- **docs/dogfood/stage44-curves/** is written by scripts/dogfood-44-curves.mjs and read by nothing else in this repository.
- **docs/dogfood/stage44-quality/*-post-*x*.png** is written by scripts/dogfood-44-quality.mjs and read by nothing else in this repository.

And 19 more places.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **apps/desktop/src-tauri/gen/schemas/** is written by apps/desktop/src-tauri/build.rs (a build script).
- **docs/dogfood/character-concept/** is written by scripts/dogfood-character.mjs.
- **docs/dogfood/character-sprite/** is written by scripts/translate-character.mjs.
- **docs/dogfood/prop-concept/** is written by scripts/dogfood-prop.mjs.
- **docs/dogfood/prop-sprite/** is written by scripts/translate-prop.mjs.
- **docs/dogfood/stage43-creature/** is written by scripts/dogfood-43-creature.mjs.
- **docs/dogfood/stage43-humanoid/** is written by scripts/dogfood-43-humanoid.mjs.
- **docs/dogfood/stage43-prop/** is written by scripts/dogfood-43-prop.mjs.
- **docs/dogfood/stage44-curves/** is written by scripts/dogfood-44-curves.mjs.
- **docs/dogfood/stage44-quality/*-post-*x*.png** is written by scripts/dogfood-44-quality.mjs.
- **docs/dogfood/stage44-quality/*-pre-*x*.png** is written by scripts/dogfood-44-quality.mjs.
- **docs/dogfood/stage44-quality/dogfood-log.md** is written by scripts/dogfood-44-quality.mjs.
- **docs/dogfood/stage45-feedback/dogfood-log.md** is written by scripts/dogfood-45-feedback.mjs.
- **docs/dogfood/vector-master/** is written by scripts/dogfood-vector-master.mjs.
- **docs/showcase/stage46/*--*.png** is written by scripts/showcase-46.mjs.
- **docs/showcase/stage46/showcase-log.md** is written by scripts/showcase-46.mjs.
- **docs/showcase/stage47-ollama/*---*x*.png** is written by scripts/dogfood-47-ollama.mjs.
- **docs/showcase/stage47-ollama/dogfood-log.md** is written by scripts/dogfood-47-ollama.mjs.
- **docs/showcase/stage47a-test/monk-47a---*x*.png** is written by scripts/test-47a-prompt.mjs.
- **docs/showcase/stage47a-test/shapes.json** is written by scripts/test-47a-prompt.mjs.
- **docs/showcase/stage47b-critique/** is written by scripts/test-47b-critique-loop.mjs.
- **docs/visual-recovery/critiques/** is written by scripts/critique-sprite.mjs.
- **docs/visual-recovery/hero-sprite/hero-500.png** is written by scripts/hero-sprite.mjs.
- **docs/visual-recovery/hero-sprite/hero-silhouette-500.png** is written by scripts/hero-sprite.mjs.
- **packages/mcp-sprite-server/fixtures/golden/** holds files written by packages/mcp-sprite-server/src/workflows/verify.ts.
- **showcase/** holds files written by showcase/generate.mjs.
- **showcase/previews/hero-animation.ppm** is written by showcase/render-previews.mjs.
- **showcase/previews/hero-still.ppm** is written by showcase/render-previews.mjs.
- **showcase/previews/hero-variants.ppm** is written by showcase/render-previews.mjs.
- **showcase/previews/part-*.ppm** is written by showcase/render-previews.mjs.

## Hand-authored

People write .github/, audit/, examples/, the repository root and site/. The data in assets/ and dogfood/ is written by no code this map names; 59 writes with paths built at run time may land here.

## Where to start

packages/mcp-sprite-server/src/cli.ts → packages/mcp-sprite-server/src/server.ts → packages/mcp-sprite-server/src/tools/sessionTools.ts → packages/mcp-sprite-server/src/session/sessionManager.ts → packages/mcp-sprite-server/src/adapters/storeAdapter.ts → packages/domain/src/anchor.ts

Read those in order to follow one run of glyphstudio-mcp end to end. This path follows glyphstudio-mcp (a command people run) from its entry, since CI runs only tests, scripts that import no code here and checks.

Beside the path, packages/mcp-sprite-server/src/cli.ts also calls packages/mcp-sprite-server/src/compass.ts. Beside the path, packages/mcp-sprite-server/src/server.ts also calls packages/mcp-sprite-server/src/tools/documentTools.ts, packages/mcp-sprite-server/src/tools/frameTools.ts, packages/mcp-sprite-server/src/tools/layerTools.ts, packages/mcp-sprite-server/src/tools/paletteTools.ts and 13 more files.

## What this map cannot see

- 23 imports could not be resolved: `fuzz/fuzz_targets/fuzz_pixel_ops.rs` imports `glyphstudio_lib::engine::canvas_state::CanvasState`; `fuzz/fuzz_targets/fuzz_pixel_ops.rs` imports `glyphstudio_lib::engine::pixel_buffer::Color`; `fuzz/fuzz_targets/fuzz_pixel_ops.rs` imports `glyphstudio_lib::engine::pixel_buffer::PixelBuffer`; and 20 more.
- 59 writes and 10 reads use paths built at run time and are not named here.
- 13 writes and 31 reads go to a path their caller passes, not to this repository.
- CI runs or checks 210 files and directories; the map records 200 of them, some from every directory, and walks its reach from all 210.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
