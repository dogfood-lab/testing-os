# door-lockfile-pnpm

An Atlas fixture for D2, the lockfile-platform check
(docs/atlas-production.spec.md, Part 3), in the shape of a `pnpm-lock.yaml`
written on Windows that holds only this platform's optional bindings. It
mirrors `fixtures/atlas/door-lockfile`, the npm form, for both pnpm lockfile
versions.

`v9/pnpm-lock.yaml` (lockfileVersion 9, metadata under `packages:` and the
dependency graph under `snapshots:`) and `v6/pnpm-lock.yaml` (lockfileVersion
6, the two together under `packages:`, keyed with a leading slash) each list
`esbuild`, `rollup` and `lightningcss`, every one declaring a darwin, a linux
and a win32 optional binding and holding only the `win32-x64` one.
`complete/pnpm-lock.yaml` holds `esbuild`'s darwin, linux and win32 bindings
all three. `bad/pnpm-lock.yaml` is lockfileVersion 5.4, which the reader does
not read.

- `pages-v9.yml` (Deploy v9) and `pages-v6.yml` (Deploy v6) run
  `pnpm install --frozen-lockfile` on `ubuntu-latest`: each fires once,
  naming the three packages.
- `windows-v9.yml` runs it on `windows-latest`: it does not.
- `matrix.yml` runs it on both legs twice: it fires once, for the Linux leg.
- `complete.yml` runs on Linux against the complete lock: it does not.
- `install-v9.yml` runs a plain `pnpm install`, which may add the missing
  binding: no finding, listed unresolved.
- `own.yml` runs on a self-hosted runner: no finding, listed unresolved.
- `bad.yml` installs the lockfileVersion 5.4 lock: no finding, listed
  unresolved.

The locks are written with pnpm's own layout.
