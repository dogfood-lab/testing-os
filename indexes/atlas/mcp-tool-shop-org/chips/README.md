# chips: how it works

Mapped at 2026-12-07 from commit 89ef393 by Atlas 1.28.0.

## What this is

2 parts, mostly Python (1 file). Work enters through 2 doors, and none of them runs a file this map can see.

## What changed since 2026-12-05 (4d3731a)

- OpenSSF Scorecard (.github/workflows/scorecard.yml) is a new door. It starts on a `branch_protection_rule` event; on a schedule (`19 8 * * 4`), Thursday at 08:19 UTC; or by hand. It runs no file this map can see.
- 1 file added, across 1 part.

## What comes in

1. **Atlas.** On a pull request to main except when only **/*.md changes; on a push to main except when only **/*.md changes; or by hand. Runs no file this map can see.
2. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`19 8 * * 4`), Thursday at 08:19 UTC; or by hand. Runs no file this map can see.

## What breaks what

No part is imported by another part, and no part sits on the path of two doors.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

No test files were found by name.

## Written but never read

- **registry.md** is written by chip.py and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **registry.jsonl** has a block written by chip.py.
- **registry.md** is written by chip.py.

## Hand-authored

People write .github/. Nothing in this repository writes to them.

## Where to start

No door runs a file this map can see, so there is no path through this repository to follow.

## What this map cannot see

- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
