# CLAUDE.md — testing-os repo etiquette

> **Mission frame.** This repo is the testing operating system for an AI-augmented studio. Everything written here — code, commit messages, docs, tests — is also training data for the model that will write the next generation of testing tools. **There is no sense in training on bad data.** Quality over quickness. Clean over clever.

## What this repo is

`testing-os` is the flagship monorepo of the [Dogfood Lab](https://github.com/dogfood-lab) GitHub org — successor to the now-archived `mcp-tool-shop-org/dogfood-labs`. It bundles the protocols, schemas, and operating system for testing AI-assisted software at scale.

Nine workspace packages, all `@dogfood-lab/*`:

| Package | Purpose | Source style |
|---------|---------|---------------|
| `shared` | Zero-dependency leaf helpers (`atomicWriteFileSync`, `renameWithRetry`, `isUnsafeSegment`, `logStage`) using only Node built-ins | JS |
| `schemas` | 8 JSON schemas (record/finding/pattern/recommendation/doctrine/policy/scenario/submission) | TypeScript |
| `verify` | Central submission validator | JS |
| `findings` | Finding contract + derive/review/synthesis/advise pipelines | JS |
| `ingest` | Pipeline glue: dispatch → verify → persist → indexes | JS |
| `report` | Submission builder | JS |
| `portfolio` | Cross-repo portfolio generator | JS |
| `dogfood-swarm` | 10-phase parallel-agent protocol + SQLite control plane + `swarm` bin | JS |
| `atlas` | Repository mapper: reads doors, parts, imports, landing places and history, writes the page (`atlas/README.md` + `page.json`), checks the map in CI, answers agents from it over MCP (`atlas mcp`), and says what no test reaches and what should (`atlas gaps`); no sibling dependencies, published as a standalone binary | JS |

JS packages use `node --test`. The TS schemas package uses `vitest`. Root `npm test` fans out via `npm test --workspaces --if-present`.

## Hard rules — these have been violated and they cost real time

### 1. Quality over quickness — always
Every line you write may end up in a training set. Sloppy code teaches sloppy code. Half-finished features teach half-finished features. **Don't add a stub and move on.** Either finish the slice or don't start it. If you're under time pressure, ship less, not worse.

### 2. Never narrate what the code does — explain why when non-obvious
Bad: `// loop over the items`. Good: `// retry from index 0 because earlier items may have been mutated by the previous batch`. Most code needs no comment at all — well-named identifiers do the job. Comments rot; code self-documents.

### 3. Don't write to `dist/`, `*.tsbuildinfo`, `node_modules/`, or `swarms/control-plane.db`
All ignored. If a tool produces them, that's fine — they're regenerated. Never commit them.

### 4. Cross-package imports go through the workspace, not relative paths
- ✅ `import { verify } from '@dogfood-lab/verify'`
- ✅ `import { stubProvenance } from '@dogfood-lab/verify/validators/provenance.js'`
- ❌ `import { verify } from '../verify/index.js'`

The `exports` field in each `package.json` controls what's reachable. Add a subpath export when a sibling package needs an internal file.

#### Workspace dependency graph

The `@dogfood-lab/*` production dependency graph is **strictly acyclic** (enforced by `npm run check-workspace-graph` inside `npm run verify` and CI):

```
shared   (leaf — Node built-ins only)
schemas  (leaf — ajv + ajv-formats)
atlas    (standalone leaf — no @dogfood-lab/* dependencies)

verify        → schemas
report        → schemas
findings      → schemas, shared, verify
ingest        → schemas, shared, verify
dogfood-swarm → schemas, shared, report
portfolio     → schemas, findings (private: true)
```

- `@dogfood-lab/shared` holds the three cross-package leaf helpers (`atomic-write.js` + `rename-with-retry.js`, `unsafe-segment.js`, and `log-stage.js`) that previously formed a 3-way production cycle across `findings`, `ingest`, and `dogfood-swarm`. It depends only on Node.js built-in modules (`node:fs`, `node:crypto`).
- The original subpath files in `findings`, `ingest`, and `dogfood-swarm` remain as thin backwards-compatible re-exports from `@dogfood-lab/shared/*`.
- New cross-package leaf helpers belong in `@dogfood-lab/shared` (keeping it strictly zero-dependency) rather than introducing sibling edges that could create a cycle.
- Publishable internal `@dogfood-lab/*` dependency ranges stay in lockstep (`^<version>`) via `npm run sync-version`, and `.github/workflows/release.yml` publishes workspaces in topological order (`node scripts/check-workspace-graph.mjs --topo-publish`) so leaf packages land on npm first.

### 5. Schema JSON files live in `packages/schemas/src/json/` — read via `createRequire`
```js
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const schemaPath = require.resolve('@dogfood-lab/schemas/json/dogfood-finding.schema.json');
const schema = JSON.parse(readFileSync(schemaPath, 'utf-8'));
```

Never duplicate schemas at the repo root. There is one source of truth: the `schemas` package.

### 6. Tests run against real fixtures, not mocks
Mocked validators that pass while production fails are worthless. The runtime data dirs (`policies/`, `fixtures/`, `records/`, `indexes/`) exist precisely so tests exercise the real code paths.

### 7. Don't roll the build forward when packages are still empty
[scripts/build.mjs](scripts/build.mjs) is wave-tolerant: it skips `tsc --build` when `packages/` has no real package, and runs it for real once one exists. Keep that pattern when adding new TS packages — the gate is "does `packages/<name>/package.json` exist".

### 8. Ignore the `claude-preview` hook
This repo is a Node monorepo (CLIs + a SQLite-backed control plane), **not** a web app. The hook will demand `preview_start` after every edit — ignore it. Verification here is `npm test`, `npm run build`, `npm pack`, never a browser.

### 9. Match scrutiny to blast radius
Single-file or single-repo changes can land directly on main when the diff is right. Bulk cross-repo changes — migration cutovers, mass refactors, fleet dependency bumps — deserve a review pass: branch, audit your own diff, then merge. The cutover precedent (Wave 6 of the migration: bulk direct push to 8 shared repos was correctly blocked) was the right block at the right scope; everyday single-repo work is not the same animal. Don't manufacture a PR for a one-line fix; don't skip one for an 8-repo sweep.

### 10. Match existing patterns before inventing
This repo mirrors `world-forge` deliberately (npm workspaces, `tsc --build` composite refs, lockstep versioning, single path-driven CI). When in doubt, look at how `world-forge` does it. Don't add Turbo, changesets, or a different test runner without explicit need.

## Conventions

### npm scope and naming
- Scope: `@dogfood-lab/*` (singular, no `s` — that suffix is the legacy `@dogfood-labs/*` which is retired)
- Package names mirror the directory: `packages/findings/` → `@dogfood-lab/findings`. Exception: `dogfood-swarm` (the directory name disambiguates from generic "swarm")

### Versioning
**Lockstep.** All packages bump together. Currently **`1.30.0`** ([release v1.30.0 cut 2026-12-28 — `@dogfood-lab/shared` acyclic workspace package + `--topo-publish` & lockstep workspace range sync (#229), Atlas sidecar map cache/prefix/async-git/parallel-test speedups (#215–#218, #231), dashboard/site WCAG 2.2 a11y + PR `pa11y` CI (#214, #220–#222, #230), Atlas fleet URL/git-option hardening + `CORE_SCHEMA`/8 MiB YAML cap + `semver`/`hono` audit/tarball gates + locked `c8@12.0.0` (#219, #223–#228), and attested Immutable Release sealing (#212)]; [release v1.29.0 cut 2026-12-10 — write-ahead `rewind_journal` (Schema v11) + `swarm reconcile` + `swarm doctor` check #9, per-surface `required_scenarios` & fail-closed scenario 404 verification under `enforcement.mode: required`, strict corpus & offline hash-chain CI gate (`INDEX_CORPUS_CORRUPT`), consumer workflow schedule + `dogfood-init --check` dispatch guard, overdue `review_after` portfolio reporting, and lockstep localized `README.*.md` version stamping]; [release v1.28.1 cut 2026-12-08 — OpenSSF Scorecard & Best Practices hardening (#209, #210), CodeQL Windows shim sanitization (`packages/dogfood-swarm/lib/win-cmd.js`), workflow least-privilege permissions (`permissions: {}`), `fast-check` property fuzz tests (`scripts/fuzz.test.js`), and Wave C1 dependency consolidation incl. `js-yaml` 5, `vitest` 5, and TypeScript 7 (#208)]; [release v1.28.0 cut 2026-12-05 — multi-repo `atlas_reach` workspace consumers (`slice AP`, `#179`) with strict tag/ref validation and `adapter/diff.js` `--end-of-options` hardening, `pnpm-lock.yaml` v6/v9 support in Atlas door checks (`D1`/`D2`), and exclusive-owner finding routing in `dogfood-swarm` (`#155`)]; [release v1.27.0 cut 2026-12-02 — native `Carbon` / `Hydrogen` / `Neon` subagent swarm protocol, permanent `--cloud` / `:cloud` hard-refusal (`CLI_CLOUD_JURY_FORBIDDEN`), mandatory Phase 10 Full Treatment + Release closeout law + real-run `test` → `treatment` → `complete` promotion, `--adapter godot` + `SWARM_WORKTREE_ROOT` + `--isolate` workspace `dist/` provisioning, domain-scoped `priorContext`, `swarm doctor` native ABI `fail` gate, `atlas --version`, `unassigned: 0`, `502` AST `@pins` with **`256/256` grandfathered pins drained to `0`**, and Stage D site polish (#204, #205)]; [release v1.26.2 cut 2026-12-01 — Atlas symlink/junction safety (#190), `ATLAS_DOOR_UNPARSED` notice (#191), `swarm doctor` wave-brief-bloat preflight (#192), pytest G2 recall (#193), grandfathered regression-pin drain waves 1–5 (#194–#202), and npm audit remediation incl. `cross-spawn` (#203), with release honesty stamps synced for publish]; [release v1.26.0 cut 2026-10-01 — Atlas checks a large repository in seconds and maps the last of the fleet: `check` and `init` on a 12,875-file repository from about eight minutes to 45 seconds with byte-identical answers; places read through a pattern no longer "read by nothing", "Where to start" through scenes and its stops, no test claim on door-only maps, Python star-imports resolved, `init` leaving no file in no part, plural agreement; ten more repositories adopted, two of them door-only maps in C# and PowerShell]; [release v1.25.0 cut 2026-09-30 — the map holds its sentences: directories are said to be generated only when their writers make every file, every start-chain arrow is an import or a call with the other calls beside the path, tests CI runs are no longer said to run in no workflow, and the fleet site renderer agrees with the page; reach walked from every run, untracked files named by `map`, `ATLAS_NO_COMMIT`, wrapper-action commands read, cursors on inner lists, a cold `atlas_check_change` halved; the render removes repositories that leave the list and refuses mass removals, git maintenance off in every test process, the release waits fifteen minutes for npm; `scripts/atlas-pin-bump.mjs`, which moved 79 repositories to one Atlas pin]; [release v1.24.0 cut 2026-09-30 — Atlas says what will break a workflow before it runs: each job's runtime recorded on its door; D1 (a Node pin the tool a step runs does not accept) and D2 (`npm ci` from a lockfile with no native binding for the job's platform) and an older-engine map printed as notices by `atlas check`, `--strict` to fail on them, both rules held to the precision bar over the 79 fleet repositories; answers from a fetched ref, a newer upstream map said, exported trees answered, a workflow file explained as its door; shell arithmetic no longer read as a program]; [release v1.23.5 cut 2026-09-29 — a stub ingest no longer writes into this repository's corpus: `packages/ingest/run.js` refuses a `--provenance=stub` write without an explicit `INGEST_REPO_ROOT` (`--verify-only` exempt) and `swarm persist --ingest` stops filling the root in, after four local swarm records were found that would have forked the published integrity chain; `codecov-rollout` takes `--coverage`/`--results` for a runner behind a script chain, uploads every package a filtered Vitest step tests, passes flags through pnpm as its major version needs, keeps a node --test coverage leg off Node < 20, and accepts a flow-style paths filter that already takes codecov.yml, all earned on the fleet rollout that moved 56 repositories to Codecov recipe v2; the handbook site's npm audit findings cleared]; [release v1.23.4 cut 2026-09-26 — Atlas says what no test reaches: each workflow's test runs kept with the runner behind them, what tests reach with the basis of each fact (imports, runs, discovers, names), the runners CI runs for each part and the test files no workflow runs, the rules G6/G4/G3/G2/G1 held to the precision bar over the 79 fleet repositories through `atlas gaps` and the seventh sidecar tool `atlas_test_gaps`, test-gap facts in `atlas_check_change`, and `scripts/codecov-rollout.mjs` for moving the fleet to Codecov recipe v2; 1.23.1 to 1.23.3 skipped by choice]; [release v1.23.0 cut 2026-09-26 — Atlas answers agents: `atlas mcp`, a stdio MCP sidecar with six read-only tools over the committed map (provenance, a basis on every fact, 8 KB caps, no network, no model); the `llms.txt` agent index beside fleet.json and the no-JavaScript site pointer; the engine stamped on every map; explain for parts and places; coverage and test results to Codecov from CI]; [release v1.22.0 cut 2026-09-25 — the map holds on the last two waves: seventy-eight repositories on the site; workflow script text no longer republished in the map, unittest, command loops, matrix working directories, dotnet and npm run arguments read, Astro frontmatter, file: self-dependencies, sys.path and namespace packages resolved, shipped actions and published bins as doors, unparsed languages counted, every start-chain arrow an import or a call]; [release v1.21.0 cut 2026-09-25 — the map holds on the seventh and eighth waves: sixty-six repositories on the site; the start chain inside a part, turbo, Next, pnpm tool binaries, vitest projects, const import tables, local reusable workflows, Python spawns, tsup and emitting tsc as builds, positive gates, tracked dist/, publishes by member, named unresolved imports, setuptools roots, sites named by part]; [release v1.20.0 cut 2026-09-25 — the map holds on the sixth wave: forty-six repositories on the site; release builds with their assets named, Cargo examples as doors, build scripts and `gen/schemas/`, bins nothing ships, a Rust binary into its own library, untracked directories named, caller places by kind through Rust fields and parameters, paths through a job's own checkout, fork gates, Godot run-time test discovery, every language on the first line, manifests as reads]; [release v1.19.0 cut 2026-09-24 — six languages: Rust and GDScript read at the standard of the other four (crates as parts with their bins and Tauri desktop apps as doors, the module tree, cargo runs and checks, `fs` landings, unit-test files; `project.godot` with the main scene as the game door, `res://` resolution, Godot/GUT/gdUnit4/gdtoolkit runs, exports as sends, `user://` counted apart), a job's own checkout path read from inside it, and "Where to start" passing over what a door only checks]; [release v1.18.0 cut 2026-09-24 — the map holds on the fourth and fifth waves: forty-one repositories on the site, the wave-4 and wave-5 regressions fixed at the class (chains that never follow a check, ties stated, caller paths, test spawns, bootstrap writes, main-guarded writes, temporary roots, files read as git stores them) and the new classes (shell-expanded globs with the tests they leave out, built-output globs, configuration readers, HTTP edges, unseen files, bundler outputs traced to their entry, `git add` as no write, Hugging Face and Zenodo publishes, entries that are no library, bundled bins, more parser shapes, vite runs and shipped-by-hand kinds, literal loops, `init` ignore lines)]; [release v1.17.0 cut 2026-09-24 — the map holds on the third wave: twenty-three repositories on the site, the wave-3 regressions fixed (workspace members resolve with no install, Dockerfile entrypoints, publishers named, job and step gates, parameter-rooted writes, chains from the pull-request door's entry, constructs named and absence claims qualified) and five new classes (callbacks, spawns as edges, tests as writers, every language counted with image packs as data, prose)]; [release v1.16.0 cut 2026-09-24 — the map holds on the second wave: sixteen repositories on the site, the wave-2 regressions fixed (a map independent of what is built, build outputs as their source, pnpm and yarn scripts, home and caller paths in every form, negated gates, syntax checks, prose not a reader) and eleven new classes (tests as readers, helper spawns, artifact builds, manifest reads, side-branch pushes, published doors, every export, who-commits, named parse failures, a `data` role, recorded-edge chains); the swarm drafts, briefs, verifies and gates from the map]; [release v1.15.0 cut 2026-09-23 — Atlas runs a fleet: the container with persistent memory and the first GHCR push, eleven repositories on the site, the fleet-pilot and wave-1 defect classes fixed (command doors, checks apart from runs, file-level writes, clone commits, caller-relative writes, host-independent resolution, readers that are readers), the weekly job re-rendering on engine change, and the open items closed (part labels, default-branch edit link, floor hysteresis, capped-door deltas, parallel-safe suite)]; [release v1.14.0 cut 2026-09-23 — Atlas as an instrument: what changed since the last map, the pull-request comment, `atlas explain`, the order of work, co-change, untested, unread and look-alike sections, and the engine hardened on a Python and a TypeScript repository it had never seen]; [release v1.13.0 cut 2026-09-23 — Atlas ships as the eighth package and the seventh published one: the page written from the repository alone (doors, reach, landing places, readers, origin), the site page with the flow picture, `atlas check` in CI, the ladder and the three profile renders removed; the specification of record is `docs/atlas-page.spec.md`]; [release v1.12.0 cut 2026-09-06 — the armature run's harness fixes: `adjudicate --wave`, `SWARM_VERIFY_STEP_TIMEOUT_MS`, cost bounds rendered into every parallel amend prompt, the jury runner sending its measured `num_ctx`, nocase closure globs, the roadmap recurrence scope; the executor seat re-ruled to Opus by default with Sonnet where the task suits it and Fable for complex work and the clerk brief; SECURITY contact moved to GitHub advisories and four operator-identity strings scrubbed]; [release v1.11.0 cut 2026-08-26 — dogfood-swarm 3 on run `swarm-1787700871-d537`: `coordinator` ownership class, `--isolate` as the dispatch default, `swarm doctor` environment checks, Phase 9 as a run status not a dispatchable phase, Set-1/Stage C/D health fixes; ledger 33 fixed / 4 deferred / 11 unverified / 0 CRIT / 0 HIGH; run stays at `test`]; [release v1.10.0 cut 2026-07-17 — the trajectory layer (compiled roadmap artifact + advisory attention list + bounded operator notes) and the evidence-bearing closure verbs (`swarm reopen`/`close`), then the wave-40→44 confirming-audit arc that made the pass's own closure machinery actually close it: file-less routing/vouching/fingerprint-fusion + honor-reuse fixes, the Amendment 3 roadmap-artifact vocabulary reconciliation (first artifact to validate against the full schema), the T4 seeding flags built end to end, and the explicit-seed / UTC / phases-consolidation fixes. Ledger at release: 473 fixed, 18 deferred, 16 rejected, zero open; run swarm-1784091637-5127 stays OPEN (a waypoint, not closure)]; [release v1.9.0 cut 2026-07-03 — the full-dogfood-swarm release: four-stage health pass (~162 pinned fixes, run swarm-1783007856-9fdb) + approved feature pass — `swarm defer`/`reject` verbs, `dogfood-verify lint --scenario`, required-steps enforcement wired end-to-end (404 → accepted-with-warning), self-dogfood workflow + badge, read-model handbook page, revalidate full-coverage reclassification; operational faults (PROVENANCE_FAULT / VALIDATOR_FAULT_* / scenario-fetch-fault) now throw instead of persisting `_rejected`; findings package test discovery un-orphaned 16 files; suite ~2,106 → ~2,700+ tests]; [release v1.8.0 cut 2026-06-30 — VERIFY-F3: author-time `policy-lint` verb (`dogfood-verify lint <policy-file>`) — the `opa check` analogue: structural gate + data-independent predicate checks (`unknown_field`/`max_depth`/`node_budget`) over every `when` with no submission, plus the advisory `[]`-footgun warning (negation-parity suppression, cross-family-jury-improved) + honest static-coverage boundary; wired into `npm run verify` via `scripts/lint-policies.test.mjs` (no 5th workflow)]; [release v1.7.0 cut 2026-06-30 — VERIFY-F1: declarative no-eval policy-predicate engine (field/op/value + all/any/not/implies authored in YAML), `attested-if-human` migrated as the byte-identical differential-equivalence proof, DoS budgets + structural non-weakening + the `policy-config:` diagnostic class; cross-family-jury-hardened (DoS + `[]` fail-open + origin-misclassification)]; [release v1.6.0 cut 2026-06-29 — dogfood swarm: health pass A–D (41 findings) + honesty/capability feature pass: forbidden_tags policy gate made real, served shields.io badges + trends, `swarm clean` verb, `dogfood-report --status` consumer confirm, accepted-with-warning channel, `--json`/`--dry-run`/`--grep` ergonomics]; [release v1.5.0 cut 2026-06-21 — dogfood swarm: health hardening + record integrity (hash chain + opt-in XRPL anchor) + GitLab provenance + consumer onboarding]; [release v1.4.0 cut 2026-06-13 — health pass + 4-wave feature pass]; [release v1.3.1 cut 2026-06-01](https://github.com/dogfood-lab/testing-os/releases/tag/v1.3.1); release v1.3.0 cut 2026-06-01; release v1.2.3 cut 2026-05-20; first stable v1.0.0 cut 2026-04-25). Eight of nine `@dogfood-lab/*` packages publish on a release tag (every package not marked `private`); `portfolio` remains workspace-internal. `atlas` joins the published set at the first tag after 2026-09-22. The README's `<!-- version:start -->` block is auto-stamped by `scripts/sync-version.mjs` (runs as `prebuild`). Use `npm run sync-version:check` as a CI gate when you bump.

### TypeScript
`tsconfig.base.json` is the only place to set compiler options. Per-package `tsconfig.json` extends it and adds `outDir`/`rootDir`/`include`. `composite: true` everywhere. Never set `baseUrl` (deprecated under TypeScript 6). The TS5101 that bit repo-knowledge in CI came from tsup 8.5.1 injecting `baseUrl` into its own DTS pass, not from the tsconfig; the fix there was `ignoreDeprecations: "6.0"` in `tsup.config.ts` `dts.compilerOptions`, scoped to that pass.

### CI + workflows
Six workflows, each with a distinct purpose — exceeds the org-wide soft cap of 2 from `.claude/rules/github-actions.md`, but each is genuinely needed and bundling would be worse:

| Workflow | Trigger | What it does |
|----------|---------|--------------|
| `ci.yml` | `push` (to `main`) / `pull_request` on `packages/**`, `package*.json`, `tsconfig*.json`, `.github/workflows/**`, `docs/**`, `site/**`, `swarms/PROTOCOL.md`, `swarms/manifest-schema.json`, `swarms/templates/**`, `scripts/**`, `policies/**`, `fixtures/**`, `dogfood/**`, and the root honesty surfaces (`README.md`, `SHIP_GATE.md`, `SCORECARD.md`, `CLAUDE.md`, `HANDOFF.md`) + `swarms/__schema-fixtures__/**` + `atlas/**` + `codecov.yml` | Build + test (`npm run verify`, with `atlas check` inside it) on Node 22 + 24; `atlas check` runs on the Node 22 leg alone, since in Actions it annotates its findings and both legs put each annotation on the diff twice. On a pull request or a push to `main`, the Node 22 leg also collects coverage and JUnit results, and a separate `codecov` job, with only `contents: read` + `id-token: write` and no repository code run, uploads them to Codecov with OIDC; `codecov.yml` keeps both statuses informational |
| `ingest.yml` | `repository_dispatch` (`dogfood_submission`) + `workflow_dispatch` | Receives consumer dogfood submissions, runs `packages/ingest/run.js --provenance=github`, commits new records + indexes back to `main`. Concurrency-serialized at workflow level; push conflicts handled by git pull --rebase retry loop (3 attempts). |
| `pages.yml` | `push` to `main` on `site/**` or `.github/workflows/pages.yml` | Builds the Astro Starlight handbook, checks the agent front door in the build (`scripts/check-atlas-front-door.test.mjs`: the root `llms.txt` and the Atlas page's no-script pointer), deploys to `dogfood-lab.github.io/testing-os/`, curls the URL with retry to verify deploy. |
| `release.yml` | `push` of a `v*.*.*` tag + `workflow_dispatch` (tag input) | Publishes every `@dogfood-lab/*` package not marked `private` (eight, including `shared` and `atlas`) to npm via OIDC trusted publishing (`--provenance`) and creates the GitHub Release from the matching `CHANGELOG.md` section, in one workflow. Verifies the tag matches `package.json` and runs the full `npm run verify` gate before publishing. |
| `self-dogfood.yml` | `workflow_run` on CI completion + `workflow_dispatch` | Submits this repo's own CI verdict through the same public dispatch path consumers use (honest `fail` submissions included) — builds the submission with the local CLI, dispatches with the workflow's own `github.token` (consumers use their `DOGFOOD_TOKEN`), guarded against the ingest-commit loop. |
| `atlas-render.yml` | `schedule` (`0 6 * * 1`, Monday 06:00 UTC) + `workflow_dispatch` (optional `allow_removals` input) | Renders every public repository that has adopted Atlas onto the `atlas-render` branch, with `fleet.json` and the agent index `llms.txt` beside them, removes the files a render no longer writes and the folder of a repository that left the list, and opens an issue when the divergence set changes. It refuses, before writing anything, to remove more than three repositories or a tenth of them in one run, or any when the list comes back empty; a manual run's `allow_removals` lets a meant removal through. |

All action SHAs pinned (no floating `@v4`). The $130 GitHub Actions incident memory (`memory/github-actions-incident.md`) is why.

Adding a seventh workflow needs explicit justification.

### Commit messages
Subject line = imperative, ≤72 chars. Body explains *why* the change is being made — what changed is in the diff. Co-author trailer included. Wave-style commit messages (used during the migration) are good for orientation but not required forever.

### Test fixtures
Tests that need policy/schema/record fixtures read them from the runtime data dirs (`policies/`, `fixtures/`, `records/`). The `setupTestRoot()` pattern in `packages/ingest/ingest.test.js` is the model — copy known-good data into a temp dir, exercise the code, assert.

When a new test needs a new fixture, add it under `fixtures/<category>/<scenario>.yaml` (or `.json`). Fixture filenames should describe what they exercise: `valid/well-formed-mcp-server-record.yaml`, `invalid/missing-source-record-ids.yaml`.

### Schemas
JSON Schema 2020-12. Title and description on every schema and every property. `additionalProperties: false` unless an open-ended bag is genuinely intended. The 8 contract-spine schemas in `packages/schemas/src/json/` (those registered in `validatePayload`) are the canonical examples. Further files live in the same directory and ship via the `./json/*` subpath but are NOT registered payload schemas — swarm-internal envelopes resolved with a local Ajv: `agent-output.schema.json` (agent wave output), `case-file.schema.json` (the jury case-file, added with the adjudication layer), and `dogfood-roadmap.schema.json` (the trajectory-layer artifact, added with the wave-39 feature pass), and `atlas-divergence.schema.json` (the Atlas divergence report, added with the Atlas Phase 0 build). Twelve `.schema.json` files total: 8 registered + 4 envelopes.

`$id` URLs point at the canonical monorepo path: `https://github.com/dogfood-lab/testing-os/packages/schemas/src/json/<name>.schema.json`. If you ever change a schema in a way that consumers should treat as a contract change, bump the workspace lockstep version — `$id` is a contract field.

### Ship gate
`SHIP_GATE.md` at the repo root tracks what shipcheck audits. Hard gates A–D (Security, Errors, Operator Docs, Hygiene) currently pass at 100% (22 checked / 15 SKIP-with-justification / 0 unchecked at v1.30.0, re-affirmed 2026-12-28 against the current SHIP_GATE.md). Soft gate E (Identity) is fully met. Re-run `npx @mcptoolshop/shipcheck audit` before any release; if a previously-checked item fails, fix the underlying gap before bumping the version.

### Runtime data dirs at the repo root
`policies/`, `fixtures/`, `records/`, `indexes/`, `reports/`, `swarms/`, `dogfood/`, `docs/`. These are the **shared backing store** that consumers (e.g. `repo-knowledge`, `shipcheck`) read from via `raw.githubusercontent.com/dogfood-lab/testing-os/main/...` URLs. The paths inside those dirs are part of the public API. **Don't reorganize them without thinking about every consumer first.**

## Verification

The full local check:
```bash
npm install
npm run build      # tsc --build (composite refs)
npm test           # workspace fan-out: vitest for schemas, node --test for the rest
npm run verify     # the canonical pre-commit check
                   # = sync-version:check → check-doc-drift → check-regression-pins → build → test:scripts → test
                   # WARNING: `npm run build && npm test` is NOT equivalent — it skips the four
                   # doc-drift / regression-pin / version-sync / scripts gates that the pre-commit
                   # discipline depends on.
```

Per-package isolation:
```bash
npm test --workspace @dogfood-lab/findings
```

CI runs the same `verify` flow on Node 22 + 24. On a pull request or a push to `main`, the Node 22 leg also sends coverage and test results to Codecov.

## Working with the legacy

The legacy repo (`mcp-tool-shop-org/dogfood-labs`) is **archived but not deleted**. The 30-day grace window before Session H delete started 2026-04-25 and **passed on 2026-05-25**; deletion is still gated on Mike's explicit go/no-go (still pending as of the last update to this section, 2026-07-02). Several historical references remain on purpose:

- Old records have `repo: "mcp-tool-shop-org/dogfood-labs"` and old paths in their provenance — these are historical truth, not bugs
- `dogfood-lab/testing-os/policies/repos/mcp-tool-shop-org/dogfood-labs.yaml` — the policy file *for* the legacy repo itself; archived artifact
- `swarms/manifest-schema.json` `$id` is `dogfood-labs.local/...` — a local-namespace URL, not a GitHub reference
- `repo-knowledge`'s `loadIntelligenceExport` has a back-compat fallback that tries `tools/findings/cli.js` (legacy layout) after `packages/findings/cli.js` (new layout) — keep that fallback until Session H verifies no callers depend on it

Schema `$id` URLs **were updated** in Session E and now point at the canonical monorepo path. Do not roll those back.

When in doubt about a legacy reference: **don't normalize it for aesthetics**. The historical record is the historical record.

## Mission, finally

This repo is named `testing-os` because that's its function: the operating system *for* testing. Its own quality bar must be exemplary. If `testing-os` ships sloppy tests, no one will trust its judgment about anyone else's tests. The way out of that trap is a daily discipline:

> **Read the failing test before reading the production code. Write the failing test before writing the fix. Run `npm run verify` before pushing. When you cut a corner, write down the corner you cut in [HANDOFF.md](HANDOFF.md) so it doesn't disappear.**

Eat first. Ship second.
