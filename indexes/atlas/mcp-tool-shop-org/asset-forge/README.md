# asset-forge: how it works

Mapped at 2026-12-07 from commit 4ab68df by Atlas 1.28.0.

## What this is

7 parts, mostly Rust (32 files), CSS (2), TypeScript (2), Astro (1) and JavaScript (1). Work enters through 3 doors; the busiest is CI, which reaches 4 parts.

## What changed since 2026-12-05 (e357914)

- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`23 19 * * 1`), Monday at 19:23 UTC; or by hand. It runs no file this map can see.
- 1 file added, across 1 part.

## What comes in

1. **CI.** On a pull request to main; on a push to main touching 8 paths; or by hand. Runs crates/ship-export/src/gltf.rs, crates/ship-hull/src/caps.rs, crates/ship-hull/src/curves.rs and 15 more; checks crates/ship-export/src/lib.rs, crates/ship-hull/src/lib.rs, crates/ship-schema/src/lib.rs and 1 more.
2. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`23 19 * * 1`), Monday at 19:23 UTC; or by hand. Runs no file this map can see.
3. **export_all** (a command people run with `cargo run --example export_all`). Runs crates/ship-export/examples/export_all.rs.

## What happens through CI

1. The workflow runs crates/ship-export/src/gltf.rs in ship-export, 12 files in ship-hull, 4 files in ship-schema, and crates/ship-testkit/tests/ in ship-testkit; it checks crates/ship-export/src/lib.rs in ship-export, crates/ship-hull/src/lib.rs in ship-hull, crates/ship-schema/src/lib.rs in ship-schema and crates/ship-testkit/src/lib.rs in ship-testkit.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**export_all** (a command people run with `cargo run --example export_all`) runs crates/ship-export/examples/export_all.rs, reaches ship-hull and ship-schema, and writes to output/, which is not tracked.

## What breaks what

- **ship-schema** is imported by 3 parts (ship-export, ship-hull, ship-testkit) and sits on the path of 2 doors.
- **ship-hull** is imported by 2 parts (ship-export, ship-testkit) and sits on the path of 2 doors.
- **ship-export** is imported only from tests, by 1 part (ship-testkit), and sits on the path of 2 doors.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

Every code part is imported by at least one test.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, the repository root and site/. Nothing in this repository writes to them.

## Where to start

.github/workflows/ci.yml → crates/ship-testkit/tests/golden_family.rs → crates/ship-hull/src/generate.rs → crates/ship-schema/src/validate.rs → crates/ship-schema/src/defaults.rs → crates/ship-schema/src/spec.rs

Read those in order to follow one pull request end to end. This path starts at crates/ship-testkit/tests/golden_family.rs, the test CI runs that reaches the most parts, since CI runs only tests.

## What this map cannot see

- 1 write goes to places this repository does not track, so it is not listed as generated.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
