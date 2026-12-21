# xrpl-rust: how it works

Mapped at 2026-12-21 from commit f21e3de by Atlas 1.29.0.

## What this is

17 parts, mostly Rust (443 files), C (4) and shell (2). Work enters through 17 doors; the busiest is Build & Lint, which reaches 6 parts. It publishes to crates.io. People run xrpl. async_json_rpc, async_websocket, generate_wallet, json_rpc, playground, sign_and_submit, sign_transaction, wallet_from_seed and websocket are commands built from .devcontainer/playground, examples/rp2040 and examples/std (nothing ships them).

## What changed since 2026-12-05 (d0624cd)

- Quality Check's schedule trigger now also names `0 0 * * 1` and no longer names `0 0 * * *`.
- 1 file changed content, across 1 part.

## What comes in

1. **Build & Lint.** On a pull request to dev or main except when only **/*.md, .gitignore or LICENSE change; on a push to main except when only **/*.md, .gitignore or LICENSE change; or by hand. Checks benches/benchmarks.rs, internal/mpt-crypto-sys/src/lib.rs, internal/mpt-crypto-sys/tests/smoke.rs and 9 more.
2. **Integration Test.** On a pull request to dev or main except when only **/*.md, .gitignore or LICENSE change; on a push to main except when only **/*.md, .gitignore or LICENSE change; or by hand. Runs tests/cli_integration.rs, tests/funding.rs, tests/integration_test.rs and 2 more.
3. **Unit Test.** On a pull request to dev or main except when only **/*.md, .gitignore or LICENSE change; on a push to main except when only **/*.md, .gitignore or LICENSE change; or by hand. Runs internal/mpt-crypto-sys/build.rs, internal/mpt-crypto-sys/tests/, internal/mpt-crypto/src/homomorphic.rs and 335 more.
4. **Quality Check.** On a pull request to dev or main except when only **/*.md, .gitignore or LICENSE change; on a push to main except when only **/*.md, .gitignore or LICENSE change; on a schedule (`0 0 * * 1`), Monday at 00:00 UTC; or by hand. Checks src/bin/xrpl.rs and src/lib.rs.
5. **Publish crates.io.** By hand. Runs internal/mpt-crypto-sys/build.rs.
6. **xrpl** (a command people run). Runs src/bin/xrpl.rs.
7. **async_json_rpc** (a command built from examples/rp2040, which nothing ships, from examples/rp2040/Cargo.toml). Runs examples/rp2040/src/bin/asynch/json_rpc.rs.
8. **async_json_rpc** (a command built from examples/std, which nothing ships, from examples/std/Cargo.toml). Runs examples/std/src/bin/asynch/clients/json_rpc.rs.
9. **async_websocket** (a command built from examples/rp2040, which nothing ships, from examples/rp2040/Cargo.toml). Runs examples/rp2040/src/bin/asynch/websocket.rs.
10. **async_websocket** (a command built from examples/std, which nothing ships, from examples/std/Cargo.toml). Runs examples/std/src/bin/asynch/clients/websocket.rs.
11. **generate_wallet** (a command built from examples/std, which nothing ships). Runs examples/std/src/bin/wallet/generate_wallet.rs.
12. **json_rpc** (a command built from examples/std, which nothing ships). Runs examples/std/src/bin/clients/json_rpc.rs.
13. **playground** (a command built from .devcontainer/playground, which nothing ships). Runs .devcontainer/playground/src/main.rs.
14. **sign_and_submit** (a command built from examples/std, which nothing ships). Runs examples/std/src/bin/asynch/transaction/sign_and_submit.rs.
15. **sign_transaction** (a command built from examples/std, which nothing ships). Runs examples/std/src/bin/transaction/sign_transaction.rs.
16. **wallet_from_seed** (a command built from examples/std, which nothing ships). Runs examples/std/src/bin/wallet/wallet_from_seed.rs.
17. **websocket** (a command built from examples/std, which nothing ships). Runs examples/std/src/bin/clients/websocket.rs.

## What happens through Build & Lint

1. The workflow checks benches/benchmarks.rs in benches, internal/mpt-crypto/src/lib.rs and internal/mpt-crypto/tests/integration.rs in mpt-crypto, internal/mpt-crypto-sys/src/lib.rs and internal/mpt-crypto-sys/tests/smoke.rs in mpt-crypto-sys, src/bin/xrpl.rs and src/lib.rs in src, and 5 files in tests.
2. That reaches xrpl-rust-macros (1 file).

## Who reads the results

Build & Lint writes nothing this map can see.

## The other doors

**Integration Test** runs tests/cli_integration.rs, tests/funding.rs, tests/integration_test.rs and 2 more, reaches mpt-crypto, mpt-crypto-sys, src and xrpl-rust-macros, and uploads coverage to Codecov.

**Unit Test** runs internal/mpt-crypto-sys/build.rs, internal/mpt-crypto-sys/tests/, internal/mpt-crypto/src/homomorphic.rs and 335 more, reaches xrpl-rust-macros, and uploads coverage to Codecov.

**Quality Check** checks src/bin/xrpl.rs and src/lib.rs, and reaches mpt-crypto, mpt-crypto-sys and xrpl-rust-macros.

**Publish crates.io** runs internal/mpt-crypto-sys/build.rs, publishes to crates.io, and publishes to crates.io when run by hand with publish_xrpl_rust true.

**xrpl** (a command people run) runs src/bin/xrpl.rs and reaches mpt-crypto, mpt-crypto-sys and xrpl-rust-macros.

**async_json_rpc** (a command built from examples/rp2040, which nothing ships, from examples/rp2040/Cargo.toml) runs examples/rp2040/src/bin/asynch/json_rpc.rs.

**async_json_rpc** (a command built from examples/std, which nothing ships, from examples/std/Cargo.toml) runs examples/std/src/bin/asynch/clients/json_rpc.rs.

**async_websocket** (a command built from examples/rp2040, which nothing ships, from examples/rp2040/Cargo.toml) runs examples/rp2040/src/bin/asynch/websocket.rs.

**async_websocket** (a command built from examples/std, which nothing ships, from examples/std/Cargo.toml) runs examples/std/src/bin/asynch/clients/websocket.rs.

**generate_wallet** (a command built from examples/std, which nothing ships) runs examples/std/src/bin/wallet/generate_wallet.rs.

**json_rpc** (a command built from examples/std, which nothing ships) runs examples/std/src/bin/clients/json_rpc.rs.

**playground** (a command built from .devcontainer/playground, which nothing ships) runs .devcontainer/playground/src/main.rs.

**sign_and_submit** (a command built from examples/std, which nothing ships) runs examples/std/src/bin/asynch/transaction/sign_and_submit.rs.

**sign_transaction** (a command built from examples/std, which nothing ships) runs examples/std/src/bin/transaction/sign_transaction.rs.

**wallet_from_seed** (a command built from examples/std, which nothing ships) runs examples/std/src/bin/wallet/wallet_from_seed.rs.

**websocket** (a command built from examples/std, which nothing ships) runs examples/std/src/bin/clients/websocket.rs.

## What breaks what

- **mpt-crypto-sys** is imported by 1 part (mpt-crypto) and sits on the path of 6 doors.
- **src** is imported by 1 part (benches), and by 1 more only from tests; it sits on the path of 5 doors.
- **mpt-crypto** is imported by 1 part (src) and sits on the path of 5 doors.
- **xrpl-rust-macros** is imported by 1 part (src) and sits on the path of 5 doors.
- **std** is imported by no other part and sits on the path of 8 doors.
- **tests** is imported by no other part and sits on the path of 3 doors.
- **rp2040** is imported by no other part and sits on the path of 2 doors.

## What tends to change together

- **src/models/transactions/mod.rs** and **tests/transactions/mod.rs** changed together in 7 of 7 commits, and the tests part imports the src part.
- **src/models/ledger/objects/mod.rs** and **src/models/requests/account_objects.rs** changed together in 5 of 5 commits, inside the src part.
- **src/models/ledger/objects/mod.rs** and **src/models/transactions/mod.rs** changed together in 5 of 7 commits, inside the src part.
- **src/models/ledger/objects/mod.rs** and **tests/transactions/mod.rs** changed together in 5 of 7 commits, and the tests part imports the src part.
- **src/models/requests/account_objects.rs** and **src/models/transactions/mod.rs** changed together in 5 of 7 commits, inside the src part.

Confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

- **benches** is imported by no test.
- **playground** is imported by no test.
- **rp2040** is imported by no test.
- **std** is imported by no test.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .cargo-husky/, .cargo/, .ci-config/, .devcontainer, .github/, proptest-regressions/ and the repository root. Nothing in this repository writes to them. The data in assets/ is written by no code this map names.

## Where to start

src/bin/xrpl.rs → src/lib.rs → src/cli/mod.rs → src/models/transactions/account_set.rs → xrpl-rust-macros/src/lib.rs

Read those in order to follow one run of xrpl end to end. This path follows xrpl (a command people run) from its entry, since Build & Lint only checks code.

## What this map cannot see

- 97 imports could not be resolved: `examples/std/src/bin/asynch/clients/json_rpc.rs` imports `xrpl::asynch::clients::AsyncJsonRpcClient`; `examples/std/src/bin/asynch/clients/json_rpc.rs` imports `xrpl::asynch::clients::XRPLAsyncClient`; `examples/std/src/bin/asynch/clients/json_rpc.rs` imports `xrpl::models::requests::account_info::AccountInfo`; and 94 more.
- 2 writes and 3 reads go to a path their caller passes, not to this repository.
- There are a Dockerfile at .devcontainer/Dockerfile, a .devcontainer/docker-compose.yml and a docker-compose.yml that no workflow runs; what deploys from them does so from outside this repository, and is not on this page.
- Unit Test runs 330 files and directories; the map records 200 of them, some from every directory, and walks its reach from all 330.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
