# Dogfood Swarm Protocol v2.0

## Overview

The Dogfood Swarm Protocol orchestrates a **model-tiered** fleet of native Antigravity subagents (`Carbon`, `Hydrogen`, and `Neon`) through a 10-phase play (Stage A Bug + Stage B Proactive + Stage C Humanization + Stage D Visual Polish, then Feature Pass phases 5-8, Final test phase 9, and Full Treatment + Release phase 10) that first establishes a clean bill of health, then builds features to production readiness, and finally ships a complete, polished release.

> **Standing Studio Law — "Every swarm ends with a full treatment and release."** Every dogfood swarm campaign runs all the way through **Phase 10 Full Treatment + Release** (`test` → `treatment` → `complete`). Never leave a finished swarm parked on `test`: once Phase 9 passes and the campaign PR lands (or on `release/<version>`), the Coordinator promotes `test` → `treatment`, executes all 7 Full-Treatment phases (including local RTX 5090 `polyglot-mcp` 7-language README translations with `ollama serve` started strictly locally and stopped immediately afterward), opens the `release/<version>` PR for Studio Orchestrator review/merge + `publisher check` (`READY 0 blocks`) + tag/release cut, and promotes `treatment` → `complete` once post-deploy verification passes.

**Studio Delegation & Single-Swarm Law (Carbon Control Plane):**
- **Antigravity (`Carbon`) is the Studio Orchestrator** and delegates active campaigns to a dedicated **Swarm Coordinator (`Carbon`)** (`1` active dogfood swarm at a time on the local rig — never run concurrent swarms competing for disk I/O or GPU resources).
- Cross-project Orchestrator <-> Coordinator orders and checkpoint reports flow over the atomic Swarm Bus (`orders` / `reports`), while the Swarm Coordinator dispatches bounded `Hydrogen` and `Neon` worker subagents via `invoke_subagent` / `run_workflow` (`parallel()`) inside per-agent isolated git worktrees (`--isolate` default; set `SWARM_WORKTREE_ROOT` to keep worktrees outside the target repo tree, and `.swarm/.gdignore` is written automatically when `project.godot` is present).
- **Hard escalation gates:** The Coordinator escalates to the Orchestrator (and Director for public release actions) before any `git merge` to `main`, `git push origin main`, public git tag / GitHub release, or `npm publish`.

**Wave Verification Gate (`swarm verify` + Coordinator Code Review is LAW):**
- **`swarm verify` (deterministic adapter suite: `node`, `python`, `rust`, or `godot` + real-entrypoint CLI/UI proof) + Coordinator code review** is the **sole wave verification gate**.
- Parallel subagent waves always run with `--skip-verify`; the Coordinator runs **one** authoritative serial `swarm verify` on the merged tree after `swarm collect`.
- **Zero Local Text/Code LLMs in Swarms:** Do **not** use local Ollama text/code LLMs for auditing, amending, clerking, or `swarm adjudicate` juries during dogfood swarms. The mandatory Clerk + Multi-LLM Jury wave ceremony is retired (`lib/advance.js` treats absent adjudication as non-blocking, and `--cloud` / `*-cloud` / `:cloud` / `ollama.com` remain hard-refused in `lib/case-file/adjudicate.js` + `cli.js` so nothing can ever bill Ollama Cloud).
- **Creative & Translation GPU Lanes:** The local RTX 5090 **is** authorized and encouraged for creative and translation workloads — art generation (local ComfyUI + studio LoRAs), sound/audio synthesis, and Phase 10 7-language README translations (`translategemma:27b-16k` via `polyglot-mcp` with local `ollama serve` started and cleanly stopped afterward so 5090 VRAM returns to idle). In addition, **Nano Banana Pro** and the full **Google AI Studio** suite are available via the Studio Orchestrator's browser pane for Stage D / Phase 10 logos, crests, icons, and hero visuals (escalate via `reports/` anytime a swarm needs AI Studio assets).

All artifacts live under `swarms/<run-id>/` (relative to repo root), where `<run-id>` is minted by `swarm init` as `swarm-<unix-timestamp>-<4-hex>`. Each wave writes agent prompts to `swarms/<run-id>/wave-N/<domain>.md`, and each agent drops its result at `swarms/<run-id>/wave-N/<domain>/output.json` — the layout `swarm collect --all` auto-discovers. The control plane itself is `swarms/control-plane.db`, and it — not any file on disk — is the source of truth for run state.

## Model tiers & wave verification gate (read this before dispatching anything)

> **This section is load-bearing.** All domain waves run on native Antigravity `Hydrogen` and `Neon` subagents (`invoke_subagent` / `run_workflow`). **`swarm verify` + real-entrypoint proof + Coordinator code review** is the sole wave verification gate; local text/code LLMs and Clerk/Jury wave ceremony are not used in live swarms.

The swarm's seats and model tiers are strictly defined:

| Seat | Model Tier | Role | Authority |
|------|------------|------|-----------|
| **Studio Orchestrator** | `Carbon` (Antigravity) | Cross-repo priority, PR/merge & release approval, and Google AI Studio / Nano Banana Pro browser-pane visual assets on Coordinator escalation. | studio control plane & final disposition |
| **Swarm Coordinator** | `Carbon` (Antigravity) | Runs `swarm` CLI control plane (`1` active swarm at a time), authors all public surfaces personally (Law 0), dispatches waves via `invoke_subagent` / `run_workflow` (`parallel()`), reviews diffs, and runs the single authoritative serial `swarm verify`. | campaign execution & diff review |
| **High-Fan-Out Audit / Mechanical Amend / Scout** | `Hydrogen` (`Model: "flash"` or `"flash_lite"`) | Default worker tier for parallel domain audits (Stages A–D), mechanical/well-specified amends, and path/enum/count sweeps (`--skip-verify` in parallel waves). | proposes |
| **Complex Amend / Deep Architectural Audit / Feature Execution** | `Neon` (`Model: "pro"`) | Reserved for multi-file invariants, concurrency/state-machine fixes, and heavy `feature-execute` lanes (`--skip-verify` in parallel waves). | proposes |
| **Creative & Translation Lanes (Stage D / Phase 10)** | Local RTX 5090 (ComfyUI + LoRAs, sound/audio, `translategemma:27b-16k`) + AI Studio / Nano Banana Pro | Art generation, sound synthesis, opt-in Phase 10 README translations (`polyglot-mcp`), and Orchestrator browser-pane brand/hero visuals. **Zero local text/code LLMs in swarm waves.** | creative & localization assets |
| **Floor** | `swarm verify` + real-entrypoint CLI/UI proof + Coordinator code review | Deterministic suite (`node` / `python` / `rust` / `godot`) + real binary/UI proof + personal diff review | **LAW — sole wave verification gate** |

**Why deterministic verification + real-entrypoint proof outranks multi-LLM ceremony.** Knight & Leveson 1986 (DOI 10.1109/TSE.1986.6312924) and its coding-agent replication (Ron/Baudry/Monperrus 2026, arXiv:2606.20158 — **429 coincident failures vs 115 predicted, z=29.20**) show correlated LLM blind spots cannot be reliably voted away by adding prose clerks or local small-model juries. Instead, every wave enforces deterministic `swarm verify` on the merged tree, real-entrypoint CLI/UI execution with raw output and `path:line` citations, exclusive `--isolate` worktree attribution, and Coordinator code review.

**Zero-Ollama-Cloud safety guard (`adjudicate`).** `swarm adjudicate` is unused in live swarm waves (`checkAdjudication` in `lib/advance.js` passes non-blocking whenever no adjudication row exists). For historical compatibility and safety, `lib/case-file/adjudicate.js` (`buildJurySpec`) and `cli.js` (`cmdAdjudicate`) remain tested in-tree and **hard-refuse** `--cloud`, `*-cloud`, `:cloud`, and `ollama.com` (`CLI_CLOUD_JURY_FORBIDDEN`) so no invocation can ever incur Ollama Cloud spend.

## Standards compliance

Scored against the six [workflow standards](../.claude/rules/workflow-standards.md), 0–3. **Total: 12 / 18** for a repository with an Atlas map, **11 / 18** without an Atlas map. Last scored 2026-07-15 (run `swarm-1784091637-5127`, Stage A); DECOMPOSE_BY_SECRETS re-scored 2026-09-23 for the Atlas-drafted domain map.

| Standard | Score | Evidence | Remediation |
|---|---|---|---|
| PIN_PER_STEP | **2** | Each wave writes its agent prompts to `swarms/<run-id>/wave-N/<domain>.md` (the byte-exact brief is on disk), captures a `domain_snapshot_id` at dispatch that `collect` validates against, and records output artifacts with a SHA-256. So the *prompt* and the *domain contract* are pinned and enforced. | **The resolved model id is not recorded anywhere**, so a wave is reproducible in brief but not byte-for-byte replayable. P1: persist `model` + prompt SHA-256 per `agent_run`. |
| ANDON_AUTHORITY | **2** | Real and firing: `collect` moves a bad output to `invalid_output` / `ownership_violation` — BLOCKED statuses with no outbound transition that require an explicit coordinator override carrying a reason; the wave flips to `failed` on any validation error; `doctor` exits non-zero on hard FAIL. Trial C of the 2026-04-11 dogfood proved a malformed output is blocked, not silently retried. In a repository with an Atlas map, an amend wave that adds an import between parts, a cycle or a writer to a place stops at the `atlas_delta` advance gate until the Director disposes of it ([The structural delta](#the-structural-delta-before-the-confirming-audit); `packages/dogfood-swarm/atlas-delta.test.js` proves each kind blocks and plain content passes). | **Not a 3, because this run proved four gates certified success in exactly the state they exist to catch** (`redrive` receipt-integrity, `fingerprint` deferred-protection, `check-finding-regression-pins`, `PROVENANCE_ADAPTERS`) — all four have since been fixed with mutation-proof pins (waves 2 and 4), but the class outlives its instances. An andon that cannot fire is not authority. P0: every gate ships a meta-test that mutates the protected thing and asserts RED — see [Proving a gate](#proving-a-gate). |
| NAMED_COMPENSATORS | **2** | The compensators table below is now complete and every swarm-state action has a named, dry-run-by-default, reason-required undo (`rewind` / `redrive` / `revalidate` / `clean`), each writing its own audit row. | **Not a 3: no rollback meta-test exists.** A compensator that has never been proven to restore is prose. P1: a drill that mutates state, runs the compensator, and asserts the pre-state is restored. (`redrive`'s integrity assert, previously listed here as running after its transaction commits, now runs inside the transaction and rolls back on mismatch — F-ad3004f4, wave 2.) |
| DECOMPOSE_BY_SECRETS | **3** with an Atlas map, **2** without | The frozen domain map is exactly this standard: draft → edit → freeze, exclusive file ownership, glob-specificity arbitration via `resolveExclusiveOwner`, enforced at collect time against the snapshot captured at dispatch. Every change is logged to `domain_events`. **With an Atlas map the decomposition is derived and checked, not asserted:** the domains are unions of the repository's own parts, the draft is proven to cover every tracked file exactly once, and the freeze records a passing `atlas check` and the map commit (see [When the repository has an Atlas map](#when-the-repository-has-an-atlas-map); `packages/dogfood-swarm/atlas-domain-map.test.js` proves it on a fixture, twice: by minimatch over `git ls-files`, and by the Atlas engine reading the derived domains as a boundary file). Without a map it stays a hand draft, so a 2. | **`--isolate` is the CLI default** (F-80afe435). Omitted flag creates per-agent git worktrees so collect can independently attribute edits. `--no-isolate` is the explicit shared-worktree escape (unsound for multi-domain amends: an agent that silently edits out-of-domain *and* omits the file from `files_changed` is not independently caught). Ji et al. 2026 (arXiv:2607.02294) measured **55.8–67.8% of coding-agent runs violating at least one boundary**. See §Ownership attribution in non-isolated parallel amend waves. |
| UNCERTAINTY_GATED_HUMANS | **1** | The `[!] OWNERSHIP PROBE DEGRADED [!]` banner is a genuine uncertainty surface: it tells the operator the guarantee weakened and names the remedy. In a repository with an Atlas map, every audit brief carries the map's "What this map cannot see" list, which names the unknowns (unresolved imports, run-time paths, unparsed files) a lane must not read as absences. | **The review gates fire on phase boundary, not uncertainty** — Phase 2 and Phase 6 checkpoint every time regardless of how certain the wave is, which trains the operator to rubber-stamp. No checkpoint uses contrastive framing ("you probably expected X; I did Y because…"). P1: gate the review on disagreement/uncertainty, and frame contrastively (Buçinca et al. 2024, arXiv:2410.04253). |
| EXTERNAL_VERIFIER | **2** | Deterministic `swarm verify` (`node` / `python` / `rust` / `godot`) + independent git ownership attribution (`lib/git-touched-files.js` across `--isolate` worktrees) + Coordinator code review verify every wave outside the generator subagent's own session (`Hydrogen` / `Neon` -> `Carbon`). Historical `swarm adjudicate` retains its `AMBIENT_PASSTHROUGH_KEYS` allowlist (Saltzer & Schroeder 1975) and hard-refuses cloud endpoints while remaining unused in live waves. | OPEN (P0): **severity is assigned by the same agent that authored the finding** — the self-preference configuration Panickssery et al. 2024 (arXiv:2404.13076) predicts inflates; Coordinator triage during Phase 2 (`swarm approve` / `defer` / `reject`) currently bounds this manually. Remedy: an anchored deterministic severity rubric (Kim et al. 2024, arXiv:2310.08491); keep pointwise labels — Tripathi et al. 2025 (arXiv:2504.14716) measures pairwise flipping 35% vs pointwise 9%. |

> **A retracted number, kept visible on purpose (2026-07-15).** Earlier revisions of this table
> cited "this repo's measured 16→6 HIGH deflation" as established history, and it circulated for a
> full session as the local evidence for the severity remediation above. **It is unsubstantiated.**
> A wave-3 audit queried the control plane directly: the cited run shows **9 HIGH / 35 MEDIUM /
> 16 LOW**, all `approved`, with **no evidence of any re-rating** — and no 16, and no 6.
>
> The reason it could never have been checked is the useful part: **`findings` has no
> `severity_original` column.** The schema cannot record that a severity ever changed, so a
> deflation claim is unfalsifiable here *by construction*. The number wasn't measured and couldn't
> have been. It reached a public spec because a coordinator propagated it from a memory file
> without running the one query that refutes it — while, in the same session, instructing agents to
> verify a finding's named mechanism against source before trusting its severity.
>
> **The remediation above still stands, on the literature rather than on us.** Panickssery et al.
> 2024 predicts inflation for exactly this configuration; that citation was independently verified
> against the paper, as were the other two 2026 arXiv citations in this document. What died is only
> the "and we measured it ourselves" claim. **If the repo wants that evidence, it has to build the
> column first** — which is itself a finding: this protocol cannot currently measure the bias it
> names as a P0.

### Compensators

Every world-touching action this protocol performs, its named undo, the post-rollback state, and the owner. **No skip** — the org rule forbids it for any workflow with irreversible calls, and Phase 10 has several.

**Swarm execution (Phases 1–9).** All reversible; all dry-run by default and reason-required.

| Action | Irreversible? | Compensator | Post-rollback state | Owner |
|---|---|---|---|---|
| Agents edit the working tree | No | **`swarm rewind <save-point-tag> --reason "<text>" --apply`** | Tree restored to the save point; orphaned in-flight rows → `aborted_for_rewind`, preserved as forensic evidence | coordinator |
| Wave dispatched; a subset of agents failed | No | **`swarm redrive <run-id> --reason "<text>" --apply`** | Same `wave_id` resumed; completed receipts survive byte-identical; only the failure tail is re-dispatchable | coordinator |
| `agent_run` blocked (`invalid_output` / `ownership_violation`) | No | **`swarm revalidate <run-id> --domain=… --reason "<text>" --apply`** | Agent → `complete` via the override path, with the reason recorded in `agent_state_events`; refuses if the corrected state still fails the checks | coordinator |
| `--isolate` created per-agent git worktrees | No | **`swarm clean <run-id> --apply`** | Worktrees removed; unchanged ones auto-pruned | coordinator |
| Control-plane rows written | Append-only by design | **none needed** — `*_state_events` is the audit trail; never `UPDATE` around it | History is the record; correct forward via the verbs above | coordinator |
| N paid LLM agents dispatched | **Yes** — spent tokens have no undo | **`none` — bounded, owner-accepted cost** (honest treatment of an unavoidable spend, not a real undo) | Tokens spent | coordinator — bounds via ≤10 agents/wave and the per-wave finding cap |

**Full Treatment (Phase 10).** These leave the machine. Each one needs its named undo *before* it is invoked.

| Action | Irreversible? | Compensator | Post-rollback state | Owner |
|---|---|---|---|---|
| `npm publish` | **Yes** — unpublish is only permitted within 72h, and the name@version is burned permanently either way | **`npm deprecate <pkg>@<version> "<reason>"`** + publish a corrected patch | Version still resolvable but flagged at install; consumers steered to the patch. **You cannot un-ship it** | coordinator |
| `gh release create` | Mostly | **`gh release delete <tag> --yes`** | Release page gone; the git tag survives unless also deleted | coordinator |
| `git push <tag>` | Mostly | **`git push --delete origin <tag>`** | Tag gone from the remote; anyone who already fetched it keeps it | coordinator |
| `git push` to `main` | Mostly | **`git revert <sha> && git push`** — never force-push a shared branch | Change reverted forward; history preserved | coordinator |
| GitHub Pages deploy | No | **Re-run `pages.yml` from the prior commit** | Previous site restored | coordinator |
| `gh repo edit` (description/homepage/topics) | No | **Re-apply the prior values** (capture them first) | Metadata restored | coordinator |
| repo-knowledge DB write | No | **Re-run `scan`** | DB regenerated from source | coordinator |
| Atlas adoption pull request (a repository without a boundary file that the engine cannot read gets none) | Mostly — the pull-request page stays | **`gh pr close <n> --delete-branch`**; after a merge, **`git revert <sha> && git push`** | No `atlas/` and no CI step; the conversation remains on the closed pull request | coordinator |
| A consumer submission committed to `main` by `ingest.yml` | Mostly | **`git revert <sha>` + `rebuild-indexes`** | Record removed and indexes rebuilt; the commit stays in history | coordinator |

### Proving a gate

A gate is not verified because its suite is green. **"Passes N/N" ≠ "seals."** A gate is verified when a **meta-test mutates the thing it protects and asserts the gate goes RED** — delete the documented code and the drift check must fire; force a second module instance and the counter must tick 1→2; empty the watch-set and the integrity check must report `not_applicable`, never a vacuous `true`.

Include **deletion and emptiness** operators explicitly, not just value perturbation. Just et al. 2014 (DOI 10.1145/2635868.2635929) measured that mutant detection tracks real-fault detection more strongly than coverage does — **but that 17% of real faults couple to no mutant at all, "mostly involving algorithmic changes or code deletion."** Every vacuous gate this protocol has shipped was deletion-shaped: an empty watch-set, an empty agent list, a pattern matching nothing. Value-perturbing mutation is blind to exactly that class.

Keep it cheap. Petrovic et al. 2022 (DOI 10.1109/TSE.2021.3107634) report Google made mutation testing viable at scale by surfacing **one mutant per covered line in code review and reporting no mutation score** — no overhead complaints from thousands of developers. Mutate one gate per diff; do not build a mutation matrix.

### Fixing a class, not an instance

**An amend is not done when the named instance is green. It is done when you have swept for siblings and found none.** This is the single most expensive lesson this protocol has: run `swarm-1784091637-5127` spent waves 16→21 rediscovering it, and every wave's confirming audit caught the previous wave's fixes patching the one instance in front of them. The audit is not a formality that finds churn — **it is the mechanism that catches instance-patches masquerading as class-fixes**, and it worked every single time.

This repo already encoded this lesson **for documentation** — doc-drift Class #11, "multi-occurrence fix completeness … per-instance fixes are anti-pattern" (see the comment above `## The 10-Phase Play`). It was never generalized to code. Generalize it:

**Before writing any fix, grep for the defect's shape across the whole tree. Put the sweep's result in your output — including "swept, found none."** A sweep that finds nothing is evidence; a sweep you didn't run is a finding waiting to be filed against you. Measured on the run above: a coordinator sweep for one bad identifier found it in **four** files where the audit had named one; a sweep for a stale claim found it inside the gate's own console output, echoed on every run for two waves after the "fix."

Five sub-laws, each earned by a real defect on that run:

1. **The authoritative source, never memory.** Finding ids come from the control-plane DB (the brief is generated from it) — never from an audit's `output.json`, whose ids are agent-local labels. Scope comes from the frozen domain map — never from a coordinator's prose. Coverage comes from the gate's own output — never from recollection. Three consecutive waves shipped auditor-local ids into briefs, and one reached four code artifacts as an id that does not exist.
2. **A detector's blind spot IS the defect.** When a sweep misses an instance, the instance is the symptom; fix the sweep. A sweep searching for `spawnSync` missed `execFileSync` twice — and when it was made call-shape-agnostic it immediately surfaced a further instance using **the very name the original searched for**, proving the gap was never the spelling but that no sweep had enumerated the population. **Enumerate the population independently and diff it against what your detector sees.**
3. **Prose is not code.** Any gate that greps raw source will eventually credit a comment (false grant) or trip on one (false positive). Both happened here: the pin matcher leaked on seven consecutive audits crediting prose, and a wave-2 pin false-positived when a comment mentioned the very call it forbids. **Strip comments before asserting** — `packages/dogfood-swarm/test-support/strip-comments.js` exists for this.
4. **"Passes against real data" can be true and useless.** A verification that cannot fail is not a verification. One wave claimed "zero false rejections against the real corpus" — true, and worthless: the corpus contained zero records of the shape under test. The next wave's matrix varied every axis except the one its own warning was about. **Exercise the shape, not the corpus** — and state which axes you varied.
5. **A fix is not done until its consumer is wired, and a count is not integrity.** A helper exported and unit-tested but imported by zero production code does not close its finding (the finding's own stated goal went unmet for two waves). A frozen manifest guarded by `length === 256` is guarded by a headcount: swap a drained id for a fresh one and the count holds. **Content-address what must not change** (RFC 8785 + SHA-256 — as the grandfather-manifest gate now does via `EXPECTED_GRANDFATHER_MANIFEST_HASH`, and as `packages/ingest/lib/integrity.js` does for the record hash-chain), and check the consumer, not just the artifact.

---

## Prerequisites

- Target repo exists under `mcp-tool-shop-org` or `dogfood-lab` (or `mcp-tool-shop` for marketing repos)
- Local clone of the target repo on disk; `origin` points to the correct remote
- Git working tree clean on the target repo (no uncommitted changes)
- Save point tag created before first wave for easy revert

---

<!-- drift-checked by scripts/check-doc-drift.mjs — see Class #11 (multi-occurrence fix completeness). Update all Stage D / 10-Phase mentions together; per-instance fixes are anti-pattern. -->

## The 10-Phase Play

The protocol has two repeating passes plus a final test phase and full treatment:

- **Health Pass** (Phases 1-4) — Audit and fix bugs, security, code quality, type safety, test coverage, doc accuracy across **four pre-feature stages** (A bug/security, B proactive health, C humanization, D visual polish). Repeat until clean bill of health.
- **Feature Pass** (Phases 5-8) — Audit and build missing capabilities, feature gaps, UX improvements. Repeat until production-ready.
- **Final** (Phase 9) — Comprehensive test validation.
- **Full Treatment** (Phase 10) — Shipcheck, branding, landing page, handbook, translations, repo-knowledge DB. The repo is not "done" until it's whole.

---

## Health Pass (Phases 1-4) — Four stages to clean bill of health

The Health Pass has four distinct stages, each applying a different lens. Stages A and D each run a full Audit → Review → Amend → Repeat cycle (Phases 1-4) within the stage itself. Stages B and C instead split one such cycle across the stage boundary — B audits and reviews, C amends what B found — rather than each independently repeating the whole cycle:

- **Stage A: Bug/Security Fix** — Find and fix defects. Repeat until 0 CRITICAL + 0 HIGH.
- **Stage B: Proactive Health** — Fresh audit with proactive lens (defensive coding, observability, graceful degradation, future-proofing). Review findings.
- **Stage C: Humanization** — Amend the proactive findings with emphasis on USER EXPERIENCE: error messages that help, reconnection feedback, responsive layouts, loading states, state persistence, accessibility. This is the bridge between "not broken" and "actually good to use."
- **Stage D: Visual Polish** — Final pre-feature pass focused on the visual surface: typography/spacing/layout, iconography & assets, color/theming/dark-mode, animated demonstrations, command palette presentation, status bar integration, first-run welcome, settings UI grouping, marketplace/landing-page visuals.

**Key insight:** Proactive health, humanization, and visual polish findings are NOT afterthoughts — they represent the gap between "code that works" and "code that respects the user." The Stage C and Stage D amend waves treat these findings with the same rigor as bug fixes because polish IS quality.

---

### Phase 1: HEALTH AUDIT

Launch 5 parallel agents, one per domain, to audit all components.

1. Create a save point tag before the first wave:
   ```bash
   cd <repo-root>
   git tag swarm-save-$(date +%s)
   ```

2. Launch 5 agents with these domain assignments:

   | Domain | Scope | Typical Files |
   |--------|-------|---------------|
   | Backend | Core server logic | server.py, main modules |
   | Bridge | Secondary services | ws_bridge.py, API bridges |
   | Tests | Test suite | tests/*.py, conftest.py |
   | CI/Docs | Infrastructure + docs | .github/workflows/, *.md, config |
   | Frontend | UI layer | *.html, *.css, *.js |

   For larger repos, expand up to 10 agents by splitting domains.

   When the repository has adopted Atlas (`atlas/boundaries.yaml`), `swarm init` drafts the domains from its parts instead of this table, and the freeze runs `atlas check`. See [When the repository has an Atlas map](#when-the-repository-has-an-atlas-map). A repository without a boundary file uses this table exactly as before.

3. Each agent audits its domain. When the repository has an Atlas map, each lane's brief also carries its **blast radius**, derived, not written: the "What breaks what" rows for the parts its domain holds (who imports each part in production, who only from tests, which doors pass through it), `atlas explain <file> --json` for each entry point in its domain (five at most, the rest named), and the page's "What this map cannot see" list with the instruction to read an absence as unknown. `swarm dispatch` builds it once per wave, keeps each lane's section on the wave so `swarm resume` briefs a redispatched lane with the same text, and leaves it out, never fails, when the map cannot be read or `atlas explain` cannot run. The section is context, not scope; the domain contract still bounds what a lane reads. A repository without a boundary file gets briefs without it.

   The audit lens depends on the current stage:

   **Stage A (Bug/Security Fix):**
   - Bugs and logic errors
   - Security vulnerabilities
   - Code quality issues
   - Type safety violations
   - Test coverage gaps
   - Documentation accuracy

   **Stage B (Proactive Health):**
   - Defensive coding gaps (missing guards, unchecked returns)
   - Observability (logging, metrics, health checks)
   - Graceful degradation (offline behavior, partial failure handling)
   - Future-proofing (extensibility, migration paths)

   **Stage C (Humanization):**
   - Error messages: do they help the user fix the problem?
   - Reconnection/retry feedback: does the user know what's happening?
   - Responsive layouts: does the UI work at all breakpoints?
   - Loading states: is there feedback during async operations?
   - State persistence: does the app remember user context across sessions?
   - Accessibility: keyboard navigation, screen reader support, contrast

   **Stage D (Visual Polish):**
   - Typography, spacing, and layout consistency across surfaces
   - Iconography and asset quality (logos, screenshots, social cards, favicons)
   - Color, theming, and dark-mode parity
   - Animated demonstrations / GIFs / motion
   - Command palette and status bar presentation (for editor-integrated tools)
   - First-run welcome and onboarding visuals
   - Settings UI grouping and labeling
   - Marketplace listing visuals and landing-page polish

4. Agent output format:
   ```json
   {
     "domain": "backend",
     "stage": "A|B|C|D",
     "findings": [
       {
         "id": "F-001",
         "severity": "CRITICAL|HIGH|MEDIUM|LOW",
         "category": "bug|security|quality|types|tests|docs|defensive|observability|degradation|future-proofing|ux|accessibility|hygiene|error_message_quality|cli_help_quality|silent_failure|tests_coverage",
         "file": "path/to/file.py",
         "line": 42,
         "description": "What is wrong",
         "recommendation": "How to fix it"
       }
     ],
     "summary": "Brief domain health assessment"
   }
   ```

### Phase 2: REVIEW

Coordinator presents consolidated findings to the user.

1. Merge all agent outputs into a single findings list.
2. Sort by severity: CRITICAL > HIGH > MEDIUM > LOW.
3. Present to user with counts per severity level.
4. User approves, modifies, or rejects findings before any code is written.
5. Record the approvals in the control plane: `swarm approve <run-id> --ids F-…` (or `--all`).

### Phase 3: AMEND

Launch 5 parallel agents with exclusive file ownership to fix all approved findings.

1. Map approved findings back to domain agents. Each agent only edits files within its domain.
2. HARD RULE: No agent edits a file outside its assignment. Validate with:
   ```bash
   cd <repo-root>
   git diff --name-only | sort > /tmp/changed-files.txt
   ```
   Cross-reference every changed file against domain assignments.

3. After all agents complete, verify build passes:
   ```bash
   # Node/TypeScript
   npm run lint && tsc --noEmit && npm test

   # Rust
   cargo check && cargo test

   # Python
   ruff check . && pytest
   ```

4. If build fails, dispatch targeted fix agents for the failing domain only.

5. In a repository with an Atlas map, the wave's **structural delta** is recorded and reviewed before the confirming audit. See [The structural delta](#the-structural-delta-before-the-confirming-audit). A repository without a boundary file goes straight to Phase 4.

### Phase 4: REPEAT

Return to Phase 1 for a fresh audit against the remediated codebase.

- Each cycle is a clean audit — agents do not carry forward prior findings.
- **Checkpoint with user every 3 iterations** to confirm direction.
- **Stage A:** Continue until audit returns 0 CRITICAL + 0 HIGH. Then `swarm advance` to Stage B (`health-audit-b`).
- **Stage B:** Run one proactive audit cycle. Review findings. **`swarm advance` is not how Stage C starts.** Live advancement law (`lib/advance.js`) only routes `health-audit-b` → `health-amend-b` when open CRITICAL/HIGH remain; otherwise it promotes to `health-audit-c` and **skips** the humanization amend. Stage B findings are usually MED/LOW. That skip is a verb fact, not a waiver of Stage C.
- **Stage C:** Amend the proactive findings through the humanization lens. After approve, dispatch it: `swarm dispatch <run-id> health-amend-b --isolate --skip-verify`. Do not type `swarm advance` and expect `health-amend-b`. When that amend is complete, proceed to Stage D.
- **Stage D:** Run one visual-polish audit cycle, then a visual-amend wave. When complete = **clean bill of health**. Proceed to Feature Pass.

---

## Feature Pass (Phases 5-8) — Repeat until production-ready

### Phase 5: FEATURE-FOCUSED AUDIT

Agents audit for capabilities, not defects.

1. Launch 5 agents (same domain split; in a repository with an Atlas map each brief carries the lane's blast radius, as in Phase 1, and a repository without a boundary file gets the briefs it always did) to evaluate:
   - Missing capabilities and feature gaps
   - Production readiness (error handling, logging, graceful degradation)
   - UX improvements (CLI ergonomics, API surface, user-facing messages)
   - Performance opportunities
   - Integration completeness

2. Agent output format:
   ```json
   {
     "domain": "backend",
     "features": [
       {
         "id": "F-001",
         "priority": "CRITICAL|HIGH|MEDIUM|LOW",
         "category": "missing-feature|ux|performance|integration|production-readiness",
         "description": "What is needed",
         "scope": ["file1.py", "file2.py"],
         "effort": "small|medium|large",
         "recommendation": "How to implement"
       }
     ],
     "summary": "Domain feature assessment"
   }
   ```

### Phase 6: REVIEW

Coordinator presents feature findings to user BEFORE any code is written.

1. Merge all feature findings, sorted by priority.
2. Present to user with effort estimates.
3. User approves which features to build in this wave.
4. **No code is written until user approves the feature list.**

### Phase 7: EXECUTION

Agents build/improve approved features with exclusive file ownership.

1. Map approved features to domain agents.
2. HARD RULE: No agent edits a file outside its assignment.
3. Launch up to 5 agents in parallel.
4. After all agents complete, verify build passes (lint + typecheck + tests). In a repository with an Atlas map the verify also records the wave's [structural delta](#the-structural-delta-before-the-confirming-audit) before the next feature audit; without a boundary file the verify is what it always was.
5. If new tests are needed for new features, the Tests domain agent writes them.

### Phase 8: REPEAT

Return to Phase 5 for a fresh feature audit.

- **Checkpoint with user every 3 iterations.**
- Continue until the codebase is production-ready (no CRITICAL or HIGH feature gaps remain).

---

## Final (Phase 9)

### Phase 9: TEST

`test` is a **run status**, not a dispatchable phase. It is not in `AUDIT_PHASES` / `AMEND_PHASES`. `swarm dispatch <run-id> test` is `DISPATCH_INVALID_PHASE`. `swarm advance` after a verified confirming `feature-audit` is the only lawful promotion (`PHASE_MAP`: `feature-audit` → `test`).

Coordinator Phase 9 (no agent wave):

```bash
swarm advance <run-id>   # promotes feature-audit -> test
npm run verify
swarm doctor
```

On this repo, `npm run verify` is the comprehensive pass (sync-version, doc-drift, Class #14 pins, build, `atlas check`, script tests, workspace tests). Unpiped. Keep the log. In another repository with an Atlas map, run `npx --yes @dogfood-lab/atlas@1.28.0 check` as part of the pass unless its own verify already does; a repository without a boundary file has nothing to check. `swarm doctor` is part of the pass (stranded-worktrees WARN is not a delete; reclaim with `swarm clean`).

Once Phase 9 passes and the campaign PR merges (or on `release/<version>`), promote the run into Phase 10 (`swarm advance <run-id>` records `test` → `treatment`) and execute Full Treatment + Release immediately. Do **not** skip straight to `complete`, and never leave a campaign permanently parked on `test`.

If verify fails, file and fix as coordinator or a targeted amend — do not invent a `test` wave.

---

## Full Treatment (Phase 10)

> **Standing Studio Law:** **"Every swarm ends with a full treatment and release."** Every dogfood swarm campaign runs all the way through **Phase 10 Full Treatment + Release** (`test` → `treatment` → `complete`). The swarm is not complete until the repo receives all 7 Full-Treatment phases, passes leak/publisher gates, ships its release, and passes post-deploy verification.

### Prerequisites

- Phase 9 tests must be green, and `swarm advance <run-id>` has promoted `test` → `treatment` (plus `swarm persist` / `swarm roadmap compile` where applicable).
- Read `memory/full-treatment.md` AND `memory/handbook-playbook.md` from the canonical memory path before starting.
- Shipcheck must pass: `npx @mcptoolshop/shipcheck audit` — if it fails, fix before proceeding.

### Execution

Follow all 7 Full-Treatment phases from `full-treatment.md` in order on `release/<version>`:

1. **Phase 0 — Shipcheck gate & lockstep stamps**: `npx @mcptoolshop/shipcheck init` + `npx @mcptoolshop/shipcheck audit` (`100%` pass, `0` unchecked), lockstep version & honesty stamps (`CHANGELOG.md`, `README.md`, `SHIP_GATE.md`, `SCORECARD.md`, `CLAUDE.md`, `SECURITY.md` — `0.x` stays `0.x` until genuinely `1.0`), and Phase 0 `identity-scan.py` (`RESULT CLEAN`).
2. **Phase 1 — README + local 5090 7-language translations**: Finalize English `README.md` (logo, badges, footer — brand crests/hero visuals may use local RTX 5090 ComfyUI + studio LoRAs or escalate via `reports/` for Nano Banana Pro / Google AI Studio on the Orchestrator browser pane), stage `README.md` first, start local headless `ollama serve` (`OLLAMA_MODELS=E:\AI-Models\Ollama`, zero `:cloud`), run `node E:/AI/polyglot-mcp/scripts/translate-all.mjs` (`translategemma:27b-16k`, `7/7` `POLYGLOT_COMPLETE`, `0` lost spans, non-degenerate `README.ja.md`), **immediately stop `ollama serve`** so 5090 VRAM returns to idle, and verify `README.{es,fr,hi,it,ja,pt-BR,zh}.md` have newer `LastWriteTime` than `README.md`.
3. **Phase 2 — Landing page**: `npx @mcptoolshop/site-theme init`, verify `site/src/site-config.ts` and base path.
4. **Phase 3 — Handbook + Pagefind**: `npx @mcptoolshop/site-theme handbook --accent <color>`, maintain 3–7 real doc pages from current CLI/API truth, and run `npm --prefix site test` + `npm --prefix site run build` (`0` errors across Astro + Starlight + Pagefind).
5. **Phase 4 — Repo metadata + coverage**: Verify/update GitHub `description`, `homepage`, and `topics` (`gh repo view` / `gh repo edit`), plus coverage badge if applicable.
6. **Phase 5 — Repo Knowledge DB**: Run `repo-knowledge` `scan`, `classify` (`--status active --version v<X.Y.Z>`), `sync-dogfood`, and `release_summary` / thesis / architecture / relationship notes; verify via `show <slug>`.
7. **Phase 6 — Atlas refresh, verify, leak scans, & release PR**: Re-run `atlas map` + `atlas check` where `atlas/boundaries.yaml` exists, run full `npm run verify` (`exit 0`, without touching `README.md` after `README.*.md`), export `git archive --format=tar HEAD` and run both `identity-scan.py` (`RESULT CLEAN`) and `homepath-check.py` (`HOMEPATH CLEAN`), stage explicitly (never `git add .`) with sole `mcp-tool-shop` noreply git author, push `release/<version>`, and open the release PR for Studio Orchestrator review/merge + `publisher check` (`READY 0 blocks`) + tag/release cut.

**Atlas adoption (its own pull request, merged before Phase 6).**

The treatment leaves the repository mapped, so the next swarm on it drafts its domains from the parts, briefs its lanes with their blast radius, and records each amend wave's structural delta. The engine reads JavaScript, TypeScript, TSX and Python; a repository in another language completes the treatment without a boundary file, and the completion record says so. Atlas is never a prerequisite for the treatment, only its result where the engine can read the code. A repository that already has `atlas/` re-maps and checks, and skips 1.

1. **Map it.** `npx --yes @dogfood-lab/atlas@1.28.0 init` proposes `atlas/boundaries.yaml`; correct the names and globs where the proposal is wrong (the one line a person may add is `summary`). Then `npx --yes @dogfood-lab/atlas@1.28.0 map` and `npx --yes @dogfood-lab/atlas@1.28.0 check`, and commit `atlas/`.
2. **The CI step.** `npx --yes @dogfood-lab/atlas@1.28.0 check` in the existing test job, right after its Node setup (a job with no Node gets `actions/setup-node` pinned to the SHA the repository already uses, on one matrix cell only), and `atlas/**` added to the push paths filter and to any pull-request paths filter. No new workflow file; the check costs seconds on most repositories, and under a minute on the largest the fleet has (12,875 files, from Atlas 1.26.0; it took eight minutes before), so it is a step, not a job.
3. **The pull request, in the fleet shape.** One paragraph saying what Atlas is (a generated map, regenerated with `atlas map`, never written by a person) and what the CI step does; the page's "What this is" and "What comes in" sections as `atlas map` wrote them; one line that the weekly render puts the page on the testing-os site once the pull request merges; then the **Odd:** paragraph.
4. **Odd:** read the page as a newcomer would, and name every sentence that misleads: a part called generated that people edit, an entry point the page misses, a door counted wrong, a role that does not fit. Those findings go to testing-os as a slice brief for the engine, fixed at the class there with a fixture that fails against the old engine. They are never edited into the page by hand, and the code is never bent to suit the map.

### Completion

After the release PR merges, `publisher check` reports `READY 0 blocks`, the release tag/workflow + Pages deploy succeed, and post-deploy verification passes:
- Advance the run to `complete`: `swarm advance <run-id>` promotes `treatment` → `complete` (`completed_at` stamped + run worktrees swept).
- Record final metrics: release tag, test count, findings fixed, features shipped, and all 7 treatment phases completed (`swarm verify` receipt + `swarm status`).

### Do NOT

- Leave a finished swarm parked on `test` — every swarm ends with Phase 10 Full Treatment + Release (`test` → `treatment` → `complete`).
- Skip any treatment phase — they are sequential and interdependent.
- Generate translations via cloud/subagent prose or leave `ollama serve` running afterward — Phase 10 translations run strictly on local RTX 5090 `translategemma:27b-16k` (`polyglot-mcp`, zero API cost), and `ollama serve` is stopped immediately after `POLYGLOT_COMPLETE`.
- Edit `README.md` after `README.*.md` are generated without re-running `translate-all.mjs` (`publisher check` enforces `TRANSLATIONS_STALE` on mtimes).
- Skip the repo-knowledge DB entry or tarball `identity-scan.py` + `homepath-check.py` gates.
- Merge to `main`, push tags, or run `npm publish` from the Coordinator without Orchestrator/Director approval, or mark the swarm `complete` before the release + landing page + handbook are live.

---

## Serial final verification after parallel agents

When parallel agents each run `npm test` / `npm run verify` against a worktree containing other agents' WIP edits, the verify reads against cumulative state. Sibling agents see "failures" that are not contract violations but measurement artifacts: an integration test fails because backend hasn't yet landed its half of a coordinated fix; `check-regression-pins` fails because the source pin landed and the sibling pin hasn't yet. This is a Class #14 fractal at the verifier layer — the verifier is in the thing being verified.

The serial-final-verify discipline closes the gap:

1. **Coordinator dispatches with `--skip-verify`** when running an amend wave with parallel agents: `swarm dispatch <run-id> health-amend-a --skip-verify` (see `packages/dogfood-swarm/commands/dispatch.js` SKIP_VERIFY_DIRECTIVE).
2. **Agents make edits, write their output JSON, and stop.** No per-agent `npm test`. Agents emit `verification_skipped: true` at the top level of their output JSON to make the contract explicit (`packages/schemas/src/json/agent-output.schema.json` `verification_skipped`).
3. **`swarm collect` propagates the flag.** When any agent marks `verification_skipped: true`, the collect report sets `serial_verify_required: true` and the CLI surfaces a Next-step hint (`packages/dogfood-swarm/commands/collect.js` `serial_verify_required`).
4. **Coordinator runs ONE `npm run verify` against the cumulative tree** before promoting the wave. This is the only authoritative verification for the wave.

Skip the directive when dispatching a single-agent wave or when agents are not running in parallel — the per-agent verify is then a legitimate independent check, not a vantage-point artifact.

## The structural delta, before the confirming audit

An amend lane is sent to fix findings. When its fix also rearranges the system (a part that now imports another, a cycle, a second writer to a place), the tests can pass and the confirming audit can still miss it, because each lane audits its own domain and the change lives between two. A repository that has adopted Atlas records its structure, so the serial verify compares it. **Atlas is never a prerequisite:** in a repository without `atlas/boundaries.yaml` none of this runs, and `swarm verify` is what it always was.

1. **After the amend wave's collect and the merge of its worktrees, regenerate the map**: `npx --yes @dogfood-lab/atlas@1.28.0 map`. The page belongs to the `atlas-map` coordinator domain; no lane edits it.
2. **`swarm verify <run-id>` runs `atlas check` as a required step.** A map that no longer matches the tree fails the verify, whatever the tests said. The verify is LAW; a stale map is a failing floor.
3. **On an amend wave, the same verify records the structural delta**: `atlas diff --base <the commit the wave was dispatched at> --json`, kept on the wave and printed with the verify. The base is the wave's dispatch commit, not the run's save point, so each wave is compared with the tree it started from and an earlier wave's disposed change does not fire again.
4. **A delta that adds an import between parts, closes or extends a cycle, or gives a place a new writer is an andon.** `swarm advance` blocks on the `atlas_delta` gate (the seventh gate, overridable) until the wave is reviewed. Whether an approved finding asked for the change is the Director's call, not the verb's: if one did, `swarm advance <run-id> --override --reason "<finding id> asked for <the change>"` records that in the promotion; if none did, the change goes back as a finding. Every other delta (content, readers, file counts, "nothing structural changed") is information, and passes.
5. **Then the confirming audit runs** against the tree the delta describes.

Standards compliance for this step: ANDON_AUTHORITY gains the delta gate, a halt that fires on a structural surprise rather than on every wave; UNCERTAINTY_GATED_HUMANS gains a human checkpoint that fires only when the delta holds one, framed with the sentence Atlas wrote for it.

## Cost bounds for parallel amend waves (earned armature, 2026-09-06; updated 2026-12-02)

Three historical waves in one day on a 7,500-test repo — seven parallel heavy-tier agents, two full suite legs per agent, a
pre-edit floor run per agent, per-agent pin re-derivation, multi-thousand-word relay posts, and a per-wave clerk
rebuilding a case-file — consumed an entire weekly token budget (≈ 1.8M subagent tokens for a seven-domain audit,
≈ 2.9M for a six-domain amend, ≈ 0.3–0.6M per clerk, plus coordinator context). The serial-final-verify section above already forbade per-agent
verification; the coordinator's briefs overrode it. These bounds are the harness's own law and the
dispatch directive carries them into every parallel amend prompt (`SKIP_VERIFY_DIRECTIVE`,
`packages/dogfood-swarm/commands/dispatch.js`):

1. **An agent never runs the full suite** — no pre-edit floor, no post-fix full leg, no `-O` leg. Parallel waves run with `--skip-verify`; the coordinator's serial `swarm verify` on the merged tree is the one authoritative run (`verify.ps1` / `npm run verify`).
2. **Pins are measured once, at the merge, by the coordinator** with each module's own derivation. Agents update only a literal inside a module they own and say so.
3. **Relay posts are bounded** — one before the first edit only when a shared surface is at stake, one at commit, each under 300 words, facts only.
4. **Tier subagents deliberately (`Hydrogen` default, `Neon` reserved) & zero Clerk/Jury ceremony** — parallel domain audits, mechanical amends, and sweeps dispatch on `Hydrogen` (`Model: "flash"` / `"flash_lite"`), reserving `Neon` (`Model: "pro"`) for complex multi-file invariants, concurrency/state-machine fixes, and heavy `feature-execute` lanes; per-wave Clerk/Multi-LLM Jury ceremony is retired (`2026-12-02`).
5. **The shape is the bound.** Under 1–4 a wave costs a fraction of the old one by construction; nothing is written or read before a dispatch beyond the brief.

*Withdrawn the same day it was written (2026-09-06): a rule capping a wave at three agents. Wave width is the
operator's call — one agent per domain with work — and the harness's own defaults never changed; the cap was an
inference from the token arithmetic, not part of what was asked.*

## CI-minute bounds for what a wave WRITES (earned armature, 2026-09-07)

The bounds above meter **tokens**. They say nothing about **Actions minutes**. Measured 2026-09-07 from the
org billing API: armature was burning **441 CI min/day — 1,324 of the org's 3,010 Actions minutes for the
month, 44%** — out of a `ci.yml` the swarm itself wrote. Free only because the repo is public; the same
shape on a private repo consumes a Free org's entire 2,000-minute monthly allowance in under five days.

**The mechanism: the coordinator's rig-local verification ritual gets transcribed into `ci.yml`.**
`verify.ps1` runs the suite twice — plain, then `-O` with `PYTHONOPTIMIZE=1` — which is correct on the rig,
where it is one authoritative serial run per wave on free hardware. armature's `ci.yml` carries both legs
across a 2-version matrix, so the once-per-wave ritual became **four full suite runs per push**. Run
`34106483511`: 22.2 + 22.2 min on 3.11, 18.4 + 19.4 on 3.13 — **82 of 84 minutes, 97.6%, is one pytest
suite executed four times.**

Bound 1 above forbids an agent an `-O` leg. It governs the agent's shell. These govern what the wave commits,
because a shape written into `ci.yml` outlives every wave that produced it.

6. **A full-suite re-run is a rig ritual, not a CI shape.** A second full-suite leg in `ci.yml` (`-O`, a flag
   sweep, a re-run under a different env) runs **the subset that asserts the property, on one matrix cell.**
   armature's `-O` obligation is 94 lines across **19 of 196** test files: the leg re-runs all 4,497 tests to
   check what 9.7% of them assert, on both interpreters — when assert-stripping is interpreter-wide behaviour
   a second Python version cannot disprove. Narrowing takes the run from ~84 min to ~43.
7. **Every workflow a wave writes states its per-push minute cost in a comment**, measured from real job
   timings (`gh api repos/<r>/actions/runs/<id>/jobs`), never estimated. These files are otherwise densely
   commented; the cost is the one fact that went unwritten, which is why it grew unchallenged.
8. **`push` + `pull_request` on the same paths double-fires**, and `group: <workflow>-<github.ref>` cannot
   collapse it — push sees `refs/heads/<branch>`, the PR sees `refs/pull/N/merge`. Verified on armature runs
   `34111791960` (push) and `34111797073` (pull_request): same `head_sha` `783e1219`, four seconds apart,
   both running the full 84-minute matrix. Use `group: ${{ github.workflow }}-${{ github.head_ref || github.ref }}`.
9. **A wave that leaves Dependabot enabled owns the doubled bill** from 8. Studio rule is no `dependabot.yml`
   unless requested; if a repo keeps it, set `interval: monthly`, `open-pull-requests-limit: 3`, and `groups`.

**The check, once per wave, before the push:** `gh api repos/<owner>/<repo>/actions/runs/<id>/jobs` on the
wave's own CI run, with per-job minutes recorded in the FACTS receipt beside the test counts. A wave already
records what it proved; this records what proving it cost.

## Ownership attribution in non-isolated parallel amend waves

`swarm collect` enforces exclusive file ownership (Key Principle #1) against the **union** of two sets: the agent's self-reported `files_changed`, and an **independently-computed** touched-file set probed straight from git via `lib/git-touched-files.js` — `git status --porcelain` (uncommitted + untracked) **plus a committed-delta diff against the dispatch base** (the worktree's fork point under `--isolate`, `runs.commit_sha` otherwise; F-4ba6036b — without the committed half, an agent that `git commit`ed inside its worktree vanished from the probe entirely). The independent probe is the part that catches an agent which under-reports `files_changed` — it is the external check on a self-reported field (a Class #14 "verifier in the thing being verified" surface).

That independent check has a **hard prerequisite: per-agent isolation.** When a wave runs WITHOUT `--isolate`, every agent shares one worktree (`run.local_path`), so the git probe returns the cumulative whole-tree diff of *all* agents' edits. git cannot attribute a given file to a given agent. Attributing that union to each agent would flag every *other* domain's legitimate edits as ownership violations and fail a clean wave on phantom cross-domain edits (the bug fixed in `d3b-collect-A-002`). To avoid that, in a non-isolated wave `collect` narrows each agent's independent contribution to the files that agent **exclusively owns** — resolved by the same glob-specificity arbitration `checkOwnership` enforces with (`resolveExclusiveOwner`), NOT by bare glob membership. (`wave2-live-001`: membership-narrowing over-collects when globs overlap — a `**/*.test.*` domain was phantom-flagged for sibling package domains' test-file edits, because membership admitted files whose *exclusive* owner was the package domain.)

The narrowing is correct for the phantom-violation problem, but it carries a **deliberate, documented soundness reduction**:

> **In a non-isolated amend wave, ownership enforcement is sound only for an agent's SELF-REPORTED edits.** An agent that silently edits a file **outside** its domain **and** omits that file from its `files_changed` is no longer caught by the independent probe — the out-of-domain file is filtered out of the independent set because another domain exclusively owns it. The self-reported `files_changed` is still checked in full, so a self-confessed out-of-domain edit is still caught; only the *silent + unreported* case slips through.

**`--isolate` is the CLI default** (F-80afe435). Each agent gets its own git worktree (`dispatch.js` → `lib/worktree.js`), so the worktree diff holds only that agent's edits, the full diff is attributable, and the independent under-report catch is preserved across domains. `--no-isolate` is the explicit shared-worktree escape — use it only for a single-domain wave or when you will hand-review every agent's diff yourself. Bare `swarm dispatch <run> <phase>` isolates.

How the weakened guarantee is surfaced (so it is never silent):

- **Per agent:** the agent's collect record carries an `ownership_probe_degraded` note (`{ isolated: false, reason: … }`) pointing the operator at `--isolate` (`packages/dogfood-swarm/commands/collect.js`).
- **Per wave:** when two or more domains were degraded in one shared worktree, the collect report sets `ownership_probe_degraded.multi_domain = true` and the CLI prints an `[!] OWNERSHIP PROBE DEGRADED [!]` banner recommending `--isolate`. This is observability only — like the `files_changed` divergence note, it never changes the exit code or the wave gate.

The gate itself is unchanged: a real, self-reported out-of-domain edit still flips the agent to `ownership_violation` and the wave to `failed` in either mode. `--isolate` widens *what the independent probe can prove*, not what the gate does once a violation is known.

## Recovery from blocked agent_runs: `swarm revalidate`

Sometimes an amend wave's `swarm collect` rejects every agent's output for a schema or ownership reason that is real but **recoverable**: the agent did the work, the work is correct on disk, the JSON envelope drifted from the canonical shape (`fixes_applied` vs `fixes`; `files_edited` vs `files_changed`), or the coordinator-frozen domain map omitted a glob the brief told the agent to edit. In those cases the four `agent_runs` move to a blocked status, the wave moves to `failed`, and nothing in the audit lane offers a path back. The lawful recovery verb for that exact shape is `swarm revalidate`.

### The two blocked statuses

`packages/dogfood-swarm/lib/state-machine.js` defines a 9-status state machine for `agent_runs` (pending, dispatched, running, complete, failed, timed_out, invalid_output, ownership_violation, aborted_for_rewind — matching the handbook's "The 9 canonical statuses"). Two of those statuses form the BLOCKED_STATUSES set declared in the same module — `invalid_output` and `ownership_violation`. Neither has any outbound transition in the normal `TRANSITIONS` map; the state-machine deliberately requires explicit coordinator override to move them.

- **`invalid_output`** — the agent's JSON failed the canonical `agent-output.schema.json` envelope, the legacy `validateAuditOutput` / `validateFeatureOutput` / `validateAmendOutput`, or one of the legacy normalization passes downstream. The output is on disk; the gate refused it.
- **`ownership_violation`** — the agent's `files_changed` set contains paths that lie outside the agent's frozen domain map. The work landed in the worktree; ownership accounting refused to claim it.

These are repairable but never auto-retryable: the source of failure was not transient, and any retry without operator review would either repeat the violation or paper over a real drift.

### The override primitive (library level)

The canonical override has lived in `packages/dogfood-swarm/lib/state-machine.js` since the BLOCKED_STATUSES set was introduced:

```text
transitionAgent(
  db,
  agentRunId,
  'complete',
  reason,
  /* override */ true
)
```

Override requires a non-empty `reason` (`state-machine.js` line 106: `throw new Error('Override requires a reason …')`). The transition writes a row to `agent_state_events` capturing `from_status`, `to_status`, the reason, and the timestamp — the same audit trail every normal transition produces, but explicitly flagged as an override. Until `v1.1.7-…`, this primitive had no operator-facing CLI surface; recovery required raw SQL.

### The CLI verb

`swarm revalidate` exposes the override lawfully:

```text
Usage: swarm revalidate <run-id>
  --reason "<text>"
  --domain=name:path
  [--domain=name:path ...]
  [--apply]
```

Behavior (from `packages/dogfood-swarm/commands/revalidate.js`):

1. **Dry-run by default.** No `--apply` ⇒ revalidate inspects each corrected output JSON against the same envelope schema + legacy validator + ownership check that `collect` would have run, builds a `report.repairs[]` list of "would transition", and returns without touching the DB. The repair preview lets the operator see what would change before any state leaves disk.
2. **`--apply` is required to mutate.** With `--apply` and at least one repair planned, revalidate opens a single SQLite transaction and per repair: calls `transitionAgent(db, ar.id, 'complete', reason, true)`, records the output artifact with its SHA-256, mirrors the `file_claims` rows `collect` would have written for amend outputs.
3. **`--reason "<text>"` is mandatory.** The library rejects empty/whitespace reasons before any DB connection is opened. The reason is recorded verbatim in `agent_state_events` for every override transition in the wave.
4. **Refusals are first-class.** If the corrected JSON still fails the envelope, the legacy validator, or the ownership check, revalidate refuses the repair and records the refusal in `report.refusals[]` — the agent_run stays in its blocked status, and the operator sees a structured reason rather than a silent ignore. Already-complete rows are skipped idempotently.
5. **Wave-level rollback in the same transaction.** `collect.js:373-377` sets `waves.status='failed'` when `validation_errors > 0`. Revalidate mirrors the inverse direction: after every per-repair override, if every latest `agent_run` in the wave is now `complete` AND the wave was `failed`, the same transaction also runs `UPDATE waves SET status='collected', completed_at=datetime('now') WHERE id = ?`. Same transaction prevents the torn-state regression (agents complete, wave still `failed`) if the process crashes mid-flight. Partial repair (N=4 blocked, repair N-1) keeps the wave in `failed` deliberately — only full repair flips the wave back.

### When to use it (and when not)

Use `swarm revalidate` when:

- `swarm collect` reports `validation_errors > 0` and the wave is `failed`.
- The output JSON on disk is correct (or has been hand-corrected) and reflects work the agent actually did.
- The reason is documentable in one sentence (it becomes part of the run's audit history).

Do NOT use `swarm revalidate` to bypass a real ownership violation. If an agent genuinely edited files outside its domain, the lawful response is to roll back the work, fix the domain map (or the brief), and re-dispatch — not to override the gate. Revalidate refuses repairs that still fail ownership checks for exactly this reason: the override path only opens when the corrected state passes the same checks `collect` would have applied.

### Architectural grounding

The shape — "executed but produced invalid output is repairable in place, with a required reason captured in audit history" — appears across the workflow-orchestration field: AWS Step Functions Redrive, Temporal workflow reset, Airflow `clear` / `set-state`, Argo retry, GitHub Actions `rerun --failed`. Direct DB intervention is universally last-resort; toolchains mediate state mutation through tooled commands that emit an event-sourced audit row alongside the UPDATE (Stripe Ledger correction-event pattern). `swarm revalidate` is the testing-os instance of that family.

### Cross-references

- State-machine contract and override primitive: [Handbook → State Machines](../site/src/content/docs/handbook/state-machines.md) `agent_runs` section.
- Source: `packages/dogfood-swarm/commands/revalidate.js` (file header documents the architectural grounding in line-numbered detail).
- Tests: `packages/dogfood-swarm/revalidate.test.js` (11 cases; the partial-vs-full-repair wave-rollback is the regression anchor for this section).

---

## Key Principles

0. **Public surfaces are coordinator-authored (LAW)** — README + translations, docs/handbook, landing page, CHANGELOG, repo metadata, package descriptions, and any marketing copy are authored PERSONALLY by the coordinator. Never assign a public-surface file to a subagent or spawn a docs/readme/landing-page/marketing agent. The docs domain may be a frozen domain (so no other agent touches it) but the coordinator executes it by hand. In-code user-facing strings (CLI `--help`, error messages) a feature agent drafts get a personal coordinator review-and-rewrite pass. Earned 2026-06-20 (backpropagate v1.7).
1. **Exclusive File Ownership** — No agent edits a file outside its assignment. Violations trigger revert. The *independent* (non-self-reported) ownership check is sound across domains only under `--isolate`; in a non-isolated parallel amend wave it covers each agent's self-reported edits plus its own domain's files — see §Ownership attribution in non-isolated parallel amend waves.
2. **Wave Size** — Max 5 agents per wave (one per domain). Expand to max 10 for large repos by splitting domains.
3. **Severity Triage** — All findings are triaged CRITICAL/HIGH/MEDIUM/LOW. Remediation follows severity order.
4. **Build After Every Wave** — Build must pass after every amend/execution wave (lint + typecheck + tests).
5. **Save Point** — Tag before first wave for easy revert.
6. **Four-Stage Pre-Feature** — Stage A fixes bugs/security, Stage B applies proactive hardening, Stage C humanizes behavior/text, Stage D polishes visuals. All four complete before features.
7. **Health Before Features** — Feature execution only begins after clean bill of health.
8. **User Reviews First** — User reviews feature audit BEFORE execution begins. No code without approval.
9. **Control-Plane Checkpoint** — the SQLite control plane (`swarms/control-plane.db`) is the single source of swarm state for resumability. See §Run state — there is no `manifest.json`.
10. **Evidence Persisted** — Evidence persisted to repo-knowledge DB after each wave.

---

## Domain Agent Assignments

| Domain | Scope | Typical Files |
|--------|-------|---------------|
| Backend | Core server logic | server.py, main modules, core packages |
| Bridge | Secondary services, APIs | ws_bridge.py, API bridges, middleware |
| Tests | Test suite, fixtures | tests/*.py, conftest.py, test helpers |
| CI/Docs | Infrastructure + documentation | .github/workflows/, *.md, config files |
| Frontend | UI layer | *.html, *.css, *.js, templates |

Adjust domains to match the repo's architecture. The key constraint is that every file belongs to exactly one domain, and no two agents share files.

### When the repository has an Atlas map

A repository that has adopted Atlas already states its architecture: `atlas/boundaries.yaml` names its parts and the globs that own them, and `atlas check` in its CI proves no file is in two parts and no new file is in none. The domain map starts from those parts instead of the table above. **Atlas is never a prerequisite:** a repository without a boundary file is drafted from the table exactly as before, `swarm init --no-atlas` keeps the table on a mapped repository, and a map that cannot be used (absent `atlas/structure.json`, a file new since the map) degrades the draft to the table with a printed note rather than failing `init`.

The draft rule, as `swarm init` and `swarm domains <run-id> --from-atlas` apply it:

1. **The parts are read from the committed map**, `atlas/structure.json`: the boundary file's parts as `atlas map` wrote them (`atlas check` fails if the two differ), with the per-file roster and the part-level import edges. The swarm reads the files; it does not import Atlas.
2. **A test part joins the part it tests.** A part whose role is `test` joins the part it imports most, unless `--tests-domain` asks for one tests domain, which then holds test parts only.
3. **Parts merge until there are five domains** (`--domains <n>` up to ten, Key Principle #2). The smallest goes first and joins the domain that imports it most: production importers, then importers only from tests, then the domain it imports, then one with the same role, then the smallest. A domain is named after its largest part, and its description lists its parts.
4. **Every domain's globs are the union of its parts' globs**, so exclusivity is inherited from the boundary file, not argued again. A file the committed map lists as unassigned joins the domain owning the most files in its nearest directory, as a literal path, and the draft names it. `atlas/` itself becomes the `coordinator` domain `atlas-map`: the page is regenerated with `atlas map` by the coordinator after the serial verify, never edited by a lane.
5. **The draft is checked against `git ls-files`**, not against the map: every tracked file is in exactly one domain, or the draft refuses and names the files. A file that is new since the map needs a part first: add it to the boundary file, run `atlas map`, commit `atlas/`.
6. **The freeze is the receipt.** `swarm domains <run-id> --freeze` (and `dispatch --auto-freeze`) re-runs the coverage check, since a hand edit after the draft can break it, then runs `atlas check` with the pinned `@dogfood-lab/atlas@1.28.0`, fetched by npx into its cache and run from there, so a repository whose own workspace holds Atlas still gets the pinned version. A failed check refuses the freeze. A passing one records, in every domain's `frozen` event and in the run's `atlas_map:<run-id>` record, the map commit the draft came from, the HEAD it was checked at, and whether the draft was edited by hand before the freeze.

The coordinator still reviews the draft before freezing it, as with the table: the rule decides where a part goes, not whether the result suits the run. `--edit`, `--add` and `--remove` work on an Atlas draft as on any other, and the freeze says when they were used.

---

## Run state — the control plane, not a manifest

**There is no `manifest.json`.** Run state lives in the SQLite control plane at `swarms/control-plane.db`, created by `swarm init` and mutated only through the CLI verbs. The DB is canonical; every JSON artifact on disk (wave receipts, collect reports, adjudication receipts) is a derived export of it.

This supersedes the hand-maintained manifest the protocol described before the control plane existed; Key Principle #9 (Control-Plane Checkpoint) states the same rule. The vestigial `swarms/manifest-schema.json` — the schema for the artifact this section retires — carries a deprecation `$comment` and is kept only because paths under `swarms/` are published API.

Read state with `swarm status <run-id>` — it renders the run, the frozen domain map, the current wave, per-agent status, finding counts by severity, and the next action. Add `--format=json` for the structured object. `swarm runs` lists every run; `swarm history <wave-id>` renders a wave's transition chain, including any override-and-reason record.

---

## Resuming an Interrupted Swarm

```bash
swarm status <run-id>              # READ-ONLY: phase/wave, which agents completed
                                   # vs. missing, and which are [STALE] past the
                                   # timeout policy. Start here.
swarm resume <run-id> --dry-run    # READ-ONLY: what a real resume WOULD time out
                                   # and redispatch. Writes nothing.
swarm resume <run-id>              # MUTATES: redispatch the incomplete agents
```

`swarm resume` is state-machine-driven: it reads `agent_runs` from the control plane, applies the run's timeout policy to transition stale agents deterministically, and redispatches only what is genuinely incomplete. Agents already `complete` are never re-run.

**The wave moves with the agents.** If resume redispatches at least one agent on a wave that is not already `dispatched` — most often a `failed` wave, the state a missing or rejected output leaves behind — it returns the wave to `dispatched` too, in the same transaction, audited in `wave_state_events` with a `resume:` reason. This is the same contract the Three R's carry, read from the other end: a partial write must not leave agents in flight while the wave stays `failed`. It is what makes resume's own closing line ("run the redispatched agent(s), then `swarm collect`") true, since `swarm collect` requires a `dispatched` wave. Redispatching nothing moves nothing — a wave resume did not put back into flight is not resume's to un-fail.

### ⚠ `swarm resume` is NOT a liveness probe

"Are these agents still alive?" and "redispatch the dead ones" are different
questions, and the bare verb only knows how to answer the second. Applying the
timeout policy **transitions** overdue agents to `timed_out`, which is the first
domino of a redispatch — so an operator who runs `swarm resume` in order to
*look* gets a redispatch as a side effect. This has happened in a live run: a
liveness check on `swarm-1785831762-2a42` printed
`Action: redispatched — Redispatched 9 agents` when nothing was meant to re-run.

Use the read-only surfaces instead:

| Question | Verb | Writes? |
|---|---|---|
| Which agents are overdue right now? | `swarm status <run-id>` — overdue rows render `[STALE — past timeout policy]`, and the summary carries `stalePastTimeout` | no |
| What exactly would a resume DO right now? | `swarm resume <run-id> --dry-run` (alias `--preview`) — reports `wouldTimeOut` / `wouldRedispatch` | no |
| Redispatch the dead agents. | `swarm resume <run-id>` | **yes** — new `agent_runs`, new state events, prompts, and any `--isolate` worktrees **recreated from HEAD** |

Both read-only paths and the mutating pass share **one** timeout predicate
(`classifyTimeouts` in `lib/state-machine.js`; `applyTimeoutPolicy` is a thin
mutating wrapper over it), so a preview cannot disagree with the outcome it is
predicting. That property is pinned by `liveness-probe.test.js`, which asserts
the predicted set equals the set actually reaped.

Reserve `swarm resume` for when you have already decided to redispatch.

Three distinct recovery verbs exist, and picking the wrong one wastes a wave — see [Recovery verbs](#recovery-verbs) below for when each applies.

---

## Recovery verbs

**Rewind erases. Redrive resumes. Revalidate ratifies.** They are siblings, not synonyms.

| Verb | Use it when | Effect |
|------|-------------|--------|
| `swarm revalidate <run-id>` | An agent did the work correctly but its output JSON was rejected by the schema or ownership gate, and the JSON on disk is now correct | Repairs blocked `agent_runs` in place (BLOCKED → `complete`); flips the wave back to `collected` only when every latest agent_run is `complete` |
| `swarm rewind <save-point-tag>` | The slice itself was a wrong turn and you want the working tree back at the save point | Restores the tree to the tag and lawfully aborts orphaned in-flight rows (status → `aborted_for_rewind`, preserved as forensic evidence) |
| `swarm redrive <wave-id>` | The slice was right but a subset of agents failed mid-flight | Resumes the same `wave_id`; completed receipts survive byte-identical, only eligible failed/unstarted agents become re-dispatchable |

`swarm resume` is not a fourth R — it is the ordinary in-wave verb — but it overlaps `redrive` on one state, so pick deliberately: **redrive re-opens, resume re-issues.** Both return a failed wave and its failure tail to `dispatched`. Redrive takes a `wave_id`, moves the existing `agent_runs` in place, and preserves every `complete` receipt byte-identical. Resume takes a `run_id`, applies the timeout policy first, and creates *fresh* `agent_runs` with rebuilt prompts and re-created `--isolate` worktrees. Want the same agents re-run against the briefs they already had — redrive. Want new briefs and clean worktrees for the ones that never reported — resume.

All three share four contracts: **dry-run by default** (`--apply` required to mutate), **`--reason "<text>"` is mandatory** (recorded verbatim in the audit row, prefixed by verb name so the trail is greppable by intent), **zero raw SQL** (all mutations go through `transitionAgent` / `transitionWave` so no write skips its audit row), and **single transaction** (a partial write cannot leave agents `complete` while the wave stays `failed`).

Do NOT use `revalidate` to bypass a real ownership violation. If an agent genuinely edited outside its domain, roll back, fix the domain map or the brief, and re-dispatch. Revalidate refuses repairs that still fail the checks `collect` would have applied — the override path opens only when the corrected state passes those same checks.

The full contract, including the state machine and the `--force-arbitrary-ref` edge, lives in the handbook: [Recovery — The Three R's](../site/src/content/docs/handbook/recovery.md).

### The rest of the verb surface

`swarm --help` is authoritative. The verbs this protocol leans on most: `init`, `domains` (show/edit/freeze/unfreeze/history), `dispatch`, `collect`, `approve`, `defer`, `reject`, `findings`, `status`, `receipt`, `verify`, `adjudicate`, `persist`, `clean`, `doctor`, `runs`, `trends`, `history`.

Two are worth calling out because they are easy to miss:

- **`swarm doctor`** — read-only preflight. Run it before `init` on a new rig: it checks Node ≥ 22, that the control-plane dir is writable **and hardlink-capable** (the file-lock CAS needs `link(2)`; exFAT/FAT32 fail), that `better-sqlite3` loads cleanly (hard FAIL on `ERR_DLOPEN_FAILED` / `MODULE_NOT_FOUND`) and the on-disk schema is not newer than the build, that git is available, and whether stranded `--isolate` worktrees exist under `.swarm/worktrees` or `SWARM_WORKTREE_ROOT`.
- **`swarm defer` / `swarm reject`** — dispose of a finding without a fix. `defer` = consciously accepted/postponed; `reject` = triaged away as not-a-defect. Both close the finding for the gate, both require `--ids` and `--reason`, and neither has an `--all`. Use them instead of leaving a finding open to keep failing the exit gate.

---

## Proven Results

| Repo | Waves | Start Tests | End Tests | Findings Fixed | Evidence |
|------|-------|-------------|-----------|----------------|----------|
| testing-os v1.9.0 | Stage A–D health pass + feature pass | ~2,106 | ~2,700+ | ~162 pinned | run `swarm-1783007856-9fdb` in `swarms/control-plane.db` (`swarm status`, `swarm receipt`) |
| claude-collaborate | Stage A (2) + B (1) + C (1) | 35 | 71 | 106 | pre-control-plane; hand-recorded, not reconstructible |
| stillpoint | Stage A (3) + B (1) + C (2) + Feature (3) | 26 | 136 | 70 health + ~50 features | pre-control-plane; hand-recorded, not reconstructible |

The two 2026-03 rows predate the control plane, so their numbers cannot be re-derived from any artifact — they are reported here as history, not as evidence. The `testing-os` row is the first that a reader can independently check: the run is in the control plane, and `swarm status <run-id>` / `swarm receipt <run-id>` will render it. Prefer control-plane-backed rows when adding to this table; a number nobody can recompute is a claim, not a proof.

---

## Coordinator Checklist (Quick Reference)

```
HEALTH PASS — STAGE A (Bug/Security Fix)
 1. [ ] Create save point tag
 2. [ ] Launch 5 health audit agents (bug/security lens)
 3. [ ] Collect findings, sort by severity
 4. [ ] Present findings to user for approval
 5. [ ] Launch 5 amend agents with exclusive file ownership
 6. [ ] Verify build passes (lint + typecheck + tests); with an Atlas map: `atlas map`, then `swarm verify` (atlas check + structural delta; an andon is reviewed before the confirming audit). Without a boundary file: as always
 7. [ ] Repeat until 0 CRITICAL + 0 HIGH
 8. [ ] Checkpoint with user every 3 iterations

HEALTH PASS — STAGE B (Proactive Health)
 9. [ ] Launch 5 audit agents (proactive lens: defensive coding, observability, degradation, future-proofing)
10. [ ] Present proactive findings to user for approval

HEALTH PASS — STAGE C (Humanization)
11. [ ] After approve, `swarm dispatch <run-id> health-amend-b --isolate --skip-verify` — NOT `swarm advance` (advance skips this amend when only MED/LOW are open)
12. [ ] Focus: error messages, reconnection feedback, loading states, state persistence, accessibility
13. [ ] Verify build passes (with an Atlas map, as in 6)
14. [ ] Stage C complete — proceed to Stage D

HEALTH PASS — STAGE D (Visual Polish)
15. [ ] Launch 5 visual-polish audit agents (typography/spacing, iconography, color/theming, motion, command palette, status bar, first-run, settings UI, marketplace visuals)
16. [ ] Present visual findings to user for approval
17. [ ] Launch 5 stage-d-amend agents with exclusive file ownership
18. [ ] Verify build passes (with an Atlas map, as in 6)
19. [ ] Clean bill of health confirmed — proceed to Feature Pass

FEATURE PASS
20. [ ] Launch 5 feature audit agents
21. [ ] Present feature findings to user for approval
22. [ ] Launch 5 execution agents for approved features
23. [ ] Verify build passes (with an Atlas map, as in 6)
24. [ ] Repeat until production-ready
25. [ ] Checkpoint with user every 3 iterations

FINAL (Phase 9)
26. [ ] Promote feature-audit -> test (swarm advance <run-id>), run comprehensive verify + swarm doctor
27. [ ] Record final test count and pass rate; promote test -> treatment (swarm advance <run-id>) once campaign PR lands

FULL TREATMENT + RELEASE (Phase 10 — Mandatory Closeout: "Every swarm ends with a full treatment and release.")
28. [ ] Read full-treatment.md + handbook-playbook.md
29. [ ] Phase 0 — Shipcheck: npx @mcptoolshop/shipcheck audit (100% pass, 0 unchecked), lockstep version & honesty stamps (`0.x` stays `0.x` until genuinely `1.0`), and identity-scan.py (`RESULT CLEAN`)
30. [ ] Phase 1a — Logo/crest to brand repo & English README finalized (5090 ComfyUI or escalate to Orchestrator AI Studio / Nano Banana Pro); stage README.md first
31. [ ] Phase 1b — 7-language README translations on local 5090 (`translategemma:27b-16k` via `polyglot-mcp` with local `ollama serve` started and stopped immediately afterward; verify README.*.md mtimes > README.md)
32. [ ] Phase 2 — Landing page (`site-theme init` / `site-config.ts` verified)
33. [ ] Phase 3 — Starlight handbook + Pagefind (`site` test + `npm --prefix site run build` 0 errors)
34. [ ] Phase 4 — GitHub metadata: description, homepage, topics (+ coverage badge if applicable)
35. [ ] Phase 5 — Repo-knowledge DB: scan, classify (`--status active --version vX.Y.Z`), sync-dogfood, release_summary/thesis/architecture/relationships (`show <slug>`)
36. [ ] Atlas (JS/TS/TSX/Python): atlas init → correct boundaries → atlas map → atlas check, the CI step + atlas/** paths, PR in the fleet shape with the Odd: read (its findings → a testing-os slice brief). Other languages: without a boundary file, noted in the record
37. [ ] Phase 6 — Full verify (`npm run verify`), tarball `identity-scan.py` (`RESULT CLEAN`) + `homepath-check.py` (`HOMEPATH CLEAN`), explicit staging (never `git add .`), and `release/<version>` PR for Orchestrator review/merge + `publisher check` (`READY 0 blocks`) + tag/release cut
38. [ ] Post-deploy verify: release workflow, landing page, handbook, Pagefind, published artifact scan `CLEAN`
39. [ ] Advance the run to complete (swarm advance <run-id> — promotes treatment -> complete)
```
