# mcp-arcade-cabinets: how it works

Mapped at 2026-12-15 from commit ec80492 by Atlas 1.29.0.

## What this is

16 parts, mostly TypeScript (189 files), JavaScript (25), Python (6), Astro (2), CSS (2) and HTML (1). Work enters through 7 doors; the busiest is CI, which reaches 12 parts. It publishes @mcptoolshop/ghost-on-the-menu (packages/launcher) and @mcptoolshop/vibe-typer (packages/launcher-vibe-typer) to npm. It deploys a site to GitHub Pages. People run ghost-on-the-menu and vibe-typer.

## What changed since 2026-12-05 (c072c59)

- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`37 8 * * 5`), Friday at 08:37 UTC; or by hand. It runs no file this map can see.
- fixtures/tapes/naive-ndjson.tape.json is now also read by packages/tape-core/test/fuzz.test.ts.
- 6 files added and 24 changed content, across 11 parts.

## What comes in

1. **CI.** On a pull request touching 23 paths; on a push to main touching 23 paths; or by hand. Runs packages/launcher-vibe-typer/scripts/build.mjs, packages/launcher-vibe-typer/src/cli.ts, packages/launcher/scripts/build.mjs and 108 more; checks catalog/server.vibe.yaml, catalog/server.yaml, packages/compact/src/play.ts and 209 more; packs apps/cabinets/package.json, fixtures/tapes/, package.json and 77 more into an image.
2. **Site.** On a pull request touching 15 paths; on a push to main touching 15 paths; or by hand. Runs apps/cabinets/src/, apps/cabinets/vite.config.ts, site/astro.config.mjs and 2 more. On main, it also runs scripts/play.mjs, apps/cabinets/test/, packages/cabinet-server/test/ and 56 more; checks packages/cabinet-server/src/index.ts, packages/cabinet-server/src/server-vibe.ts, packages/cabinet-server/src/server.ts and 211 more.
3. **Publish.** When a release is published; or by hand. Runs packages/launcher-vibe-typer/scripts/build.mjs, packages/launcher/scripts/build.mjs, scripts/play.mjs and 105 more; checks package.json, packages/cabinet-server/src/index.ts, packages/cabinet-server/src/server-vibe.ts and 212 more.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`37 8 * * 5`), Friday at 08:37 UTC; or by hand. Runs no file this map can see.
5. **cabinet-server** (a command bundled into @mcptoolshop/ghost-on-the-menu). Runs packages/cabinet-server/src/server.ts.
6. **vibe-typer** (a command people run). Runs packages/launcher-vibe-typer/src/cli.ts.
7. **ghost-on-the-menu** (a command people run). Runs packages/launcher/src/cli.ts.

## What happens through CI

1. The workflow runs packages/launcher/scripts/build.mjs, packages/launcher/src/cli.ts and packages/launcher/test/ in launcher, packages/launcher-vibe-typer/scripts/build.mjs, packages/launcher-vibe-typer/src/cli.ts and packages/launcher-vibe-typer/test/ in launcher-vibe-typer, scripts/play.mjs and scripts/test/ in scripts, packages/cabinet-server/test/ in cabinet-server, apps/cabinets/src/, apps/cabinets/test/ and apps/cabinets/vite.config.ts in cabinets, and 45 files in 5 more parts; it checks catalog/server.vibe.yaml and catalog/server.yaml in catalog, packages/compact/src/play.ts in compact, voice/worker.py in voice, apps/ in cabinets, eslint.config.js and vitest.config.ts in the repository root, and 167 files in 2 more places; it packs 29 files in cabinet-server, apps/cabinets/package.json in cabinets, packages/compact/package.json in compact, 15 files in ghost-on-the-menu, packages/launcher/package.json in launcher, and 30 files in 5 more parts into an image.
   1. Inside packages/launcher-vibe-typer/src/cli.ts, `main` does, in order: `core.ts` (launcher, 5 steps).
   2. Or, when `old`, `main` does `sayAll` (launcher) instead.
   3. Or, when `args.mode === 'version'`, `main` does `core.ts` (launcher, 3 steps) instead.
   4. Or, when `args.bad`, `main` does `badArgLines` (launcher) and `sayAll` instead.
   5. `main` returns early 2 more ways.
   6. **`startPlayServer`** (launcher) runs, in order: `listenFrom` and `listenLines`.
   7. Inside packages/launcher/src/cli.ts, `main` does, in order: `core.ts` (6 steps).
   8. Or, when `old`, `main` does `sayAll` instead.
   9. Or, when `args.mode === 'version'`, `main` does `core.ts` (3 steps) instead.
   10. Or, when `args.bad`, `main` does `badArgLines` and `sayAll` instead.
   11. `main` returns early 2 more ways.
2. It uploads coverage to Codecov.
3. It changes other repositories through the GitHub API.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Site** runs apps/cabinets/src/, apps/cabinets/vite.config.ts, site/astro.config.mjs and 2 more, runs scripts/play.mjs, apps/cabinets/test/, packages/cabinet-server/test/ and 56 more and checks packages/cabinet-server/src/index.ts, packages/cabinet-server/src/server-vibe.ts, packages/cabinet-server/src/server.ts and 211 more on main, changes other repositories through the GitHub API, and deploys the site on main.

**Publish** runs packages/launcher-vibe-typer/scripts/build.mjs, packages/launcher/scripts/build.mjs, scripts/play.mjs and 105 more, checks package.json, packages/cabinet-server/src/index.ts, packages/cabinet-server/src/server-vibe.ts and 212 more, changes other repositories through the GitHub API, and publishes @mcptoolshop/ghost-on-the-menu (packages/launcher) and @mcptoolshop/vibe-typer (packages/launcher-vibe-typer) to npm (on a run by hand, only with dry_run false).

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**cabinet-server** (a command bundled into @mcptoolshop/ghost-on-the-menu) runs packages/cabinet-server/src/server.ts and reaches ghost-on-the-menu and tape-core.

**vibe-typer** (a command people run) runs packages/launcher-vibe-typer/src/cli.ts and reaches cabinet-server and launcher.

**ghost-on-the-menu** (a command people run) runs packages/launcher/src/cli.ts and reaches cabinet-server.

## What breaks what

- **tape-core** is imported by 4 parts (cabinet-server, cabinets, ghost-on-the-menu, vibe-typer) and sits on the path of 4 doors.
- **cabinet-server** is imported by 3 parts (cabinets, launcher, launcher-vibe-typer) and sits on the path of 6 doors.
- **ghost-on-the-menu** is imported by 2 parts (cabinet-server, cabinets) and sits on the path of 4 doors.
- **vibe-typer** is imported by 2 parts (cabinet-server, cabinets) and sits on the path of 3 doors.
- **launcher** is imported by 1 part (launcher-vibe-typer), and by 1 more only from tests; it sits on the path of 5 doors.
- **compact** is imported by 1 part (cabinets) and sits on the path of 3 doors.
- **launcher-vibe-typer** is imported by no other part and sits on the path of 4 doors.
- **packages/vibe-typer/patterns/corpus/** is written by vibe-typer and read by vibe-typer, and by 2 tests; a hand edit reaches every reader.

## What tends to change together

- **apps/cabinets/src/vibe-typer.ts** and **apps/cabinets/test/typer-mount.test.ts** changed together in 17 of 26 commits, inside the cabinets part.
- **packages/ghost-on-the-menu/src/patterns.ts** and **packages/ghost-on-the-menu/src/sim.ts** changed together in 29 of 47 commits, inside the ghost-on-the-menu part.
- **packages/ghost-on-the-menu/src/sim.ts** and **packages/ghost-on-the-menu/src/types.ts** changed together in 27 of 46 commits, inside the ghost-on-the-menu part.
- **packages/ghost-on-the-menu/src/patterns.ts** and **packages/ghost-on-the-menu/test/sim.test.ts** changed together in 23 of 43 commits, inside the ghost-on-the-menu part.

5 files changed together with their own tests, as expected.

Window: 180 days; a pair counts from 10 shared commits, since 39 source files reach 10 revisions; the floor falls to 3 when fewer than 20 do.

## What no test touches

Every code part is imported by at least one test.

## Written but never read

- **docs/vibe-typer.author-sample.md** is written by packages/vibe-typer/scripts/author.mjs and read by nothing else in this repository.
- **packages/vibe-typer/authoring/** is written by packages/vibe-typer/scripts/author.mjs and read by nothing else in this repository.

## Helpers that look duplicated

These are candidates from names and call order, not a judgement.

- **botFor** is exported by packages/ghost-on-the-menu/src/play.ts (ghost-on-the-menu) and packages/vibe-typer/src/play.ts (vibe-typer); the two look alike.
- **checkSeats** is exported by packages/launcher-vibe-typer/src/cli.ts (launcher-vibe-typer) and packages/launcher/src/cli.ts (launcher); the two look alike.
- **loadPatterns** is exported by 3 parts (compact, ghost-on-the-menu and vibe-typer); with the same name in this many parts it is most likely a shared contract, not a copy.
- **mcpStartLines** is exported by packages/launcher-vibe-typer/src/cli.ts (launcher-vibe-typer) and packages/launcher/src/cli.ts (launcher); the two look alike.
- **parseArgs** is exported by packages/launcher-vibe-typer/src/cli.ts (launcher-vibe-typer) and packages/launcher/src/cli.ts (launcher); the two look alike.

And 4 more candidates.

## Generated, never hand-edited

- **docs/vibe-typer.author-sample.json** has a block written by packages/vibe-typer/scripts/author.mjs.
- **docs/vibe-typer.author-sample.md** is written by packages/vibe-typer/scripts/author.mjs.
- **packages/vibe-typer/authoring/** is written by packages/vibe-typer/scripts/author.mjs.
- **packages/vibe-typer/patterns/agent.json** has a block written by packages/vibe-typer/scripts/author.mjs.
- **packages/vibe-typer/patterns/corpus/** is written by packages/vibe-typer/scripts/author.mjs.
- **packages/vibe-typer/patterns/corpus/bash.json** has a block written by packages/vibe-typer/scripts/port-corpus.mjs.
- **packages/vibe-typer/patterns/corpus/csharp.json** has a block written by packages/vibe-typer/scripts/port-corpus.mjs.
- **packages/vibe-typer/patterns/corpus/java.json** has a block written by packages/vibe-typer/scripts/port-corpus.mjs.
- **packages/vibe-typer/patterns/corpus/javascript.json** has a block written by packages/vibe-typer/scripts/port-corpus.mjs.
- **packages/vibe-typer/patterns/corpus/python.json** has a block written by packages/vibe-typer/scripts/port-corpus.mjs.
- **packages/vibe-typer/patterns/corpus/sql.json** has a block written by packages/vibe-typer/scripts/port-corpus.mjs.
- **packages/vibe-typer/patterns/levels.json** has a block written by packages/vibe-typer/scripts/author.mjs.
- **packages/vibe-typer/patterns/user.json** has a block written by packages/vibe-typer/scripts/author.mjs.

## Hand-authored

People write .github/, the repository root and site/. The data in catalog/ and fixtures/ is written by no code this map names; 8 writes with paths built at run time may land here.

## Where to start

.github/workflows/ci.yml → packages/launcher/src/cli.ts → packages/cabinet-server/src/tool-names.ts

Read those in order to follow one pull request end to end.

## What this map cannot see

- 8 imports could not be resolved: `packages/compact/scripts/sweep-band.mjs` imports a path built at run time; `packages/launcher/scripts/build.mjs` imports a path built at run time; `packages/launcher/src/serve.ts` imports a path built at run time, twice; and 4 more.
- 8 writes and 11 reads use paths built at run time and are not named here.
- 8 writes and 107 reads go to a path their caller passes, not to this repository.
- 9 reads go to the directory the command is run in (catalog/ and fixtures/), not to this repository.
- 7 reads go to the directory the command is run in (fixtures/, ghost and packages/) or a path their caller passes, not to this repository.
- 3 writes go to a temporary directory, not to this repository.
- 1 write goes to the directory the command is run in (film), a temporary directory or a path its caller passes, not to this repository.
- 62 commands are built at run time and not followed, 58 of them in tests.
- There are a Dockerfile that a workflow builds and none pushes and Docker MCP Catalog entries at catalog/server.vibe.yaml and catalog/server.yaml; what ships from them goes from outside this repository, and is not on this page.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
