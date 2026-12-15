# asset-forge: how it works

Mapped at 2026-12-15 from commit 4074543 by Atlas 1.29.0.

## What this is

8 parts, mostly Rust (36 files), CSS (2), TypeScript (2), Astro (1) and JavaScript (1). Work enters through 6 doors; CI, glb_export and spec_pipeline each reach 4 parts, and CI is followed because a pull request goes through it. curve_eval, glb_export and spec_pipeline are commands built from fuzz (nothing ships them).

## What changed since 2026-12-08 (4ab68df)

Nothing structural changed since 2026-12-08; 1 file changed content.

## What comes in

1. **CI.** On a pull request to main; on a push to main touching 9 paths; or by hand. Runs crates/ship-export/src/gltf.rs, crates/ship-hull/src/caps.rs, crates/ship-hull/src/curves.rs and 16 more; checks crates/ship-export/examples/export_all.rs, crates/ship-export/src/lib.rs, crates/ship-hull/src/lib.rs and 2 more.
2. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`23 19 * * 1`), Monday at 19:23 UTC; or by hand. Runs no file this map can see.
3. **glb_export** (a command built from fuzz, which nothing ships). Runs fuzz/fuzz_targets/glb_export.rs.
4. **spec_pipeline** (a command built from fuzz, which nothing ships). Runs fuzz/fuzz_targets/spec_pipeline.rs.
5. **export_all** (a command people run with `cargo run --example export_all`). Runs crates/ship-export/examples/export_all.rs.
6. **curve_eval** (a command built from fuzz, which nothing ships). Runs fuzz/fuzz_targets/curve_eval.rs.

## What happens through CI

1. The workflow runs crates/ship-export/src/gltf.rs in ship-export, 12 files in ship-hull, 4 files in ship-schema, and crates/ship-testkit/tests/ in ship-testkit; it checks crates/ship-export/examples/export_all.rs and crates/ship-export/src/lib.rs in ship-export, crates/ship-hull/src/lib.rs in ship-hull, crates/ship-schema/src/lib.rs in ship-schema, and crates/ship-testkit/src/lib.rs in ship-testkit.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**glb_export** (a command built from fuzz, which nothing ships) runs fuzz/fuzz_targets/glb_export.rs and reaches ship-export, ship-hull and ship-schema.

**spec_pipeline** (a command built from fuzz, which nothing ships) runs fuzz/fuzz_targets/spec_pipeline.rs and reaches ship-export, ship-hull and ship-schema.

**export_all** (a command people run with `cargo run --example export_all`) runs crates/ship-export/examples/export_all.rs, reaches ship-hull and ship-schema, and writes to output/, which is not tracked.

**curve_eval** (a command built from fuzz, which nothing ships) runs fuzz/fuzz_targets/curve_eval.rs and reaches ship-hull.

## What breaks what

- **ship-schema** is imported by 4 parts (fuzz, ship-export, ship-hull, ship-testkit) and sits on the path of 4 doors.
- **ship-hull** is imported by 3 parts (fuzz, ship-export, ship-testkit) and sits on the path of 5 doors.
- **ship-export** is imported by 1 part (fuzz), and by 1 more only from tests; it sits on the path of 4 doors.
- **fuzz** is imported by no other part and sits on the path of 3 doors.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

- **fuzz** is imported by no test.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, the repository root and site/. Nothing in this repository writes to them.

## Where to start

fuzz/fuzz_targets/glb_export.rs → crates/ship-hull/src/generate.rs → crates/ship-schema/src/validate.rs → crates/ship-schema/src/defaults.rs → crates/ship-schema/src/spec.rs

Read those in order to follow one run of glb_export end to end. This path follows glb_export (a command built from fuzz, which nothing ships) from its entry, since CI runs only tests and checks.

## What this map cannot see

- 1 write goes to places this repository does not track, so it is not listed as generated.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
