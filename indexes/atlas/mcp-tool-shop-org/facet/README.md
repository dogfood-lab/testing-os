# facet: how it works

Mapped at 2026-12-15 from commit 703e106 by Atlas 1.29.0.

## What this is

11 parts, mostly Markdown (492 files); code in Python (294), CSS (2), JavaScript (2), TypeScript (2), Astro (1), PowerShell (1) and shell (1). Work enters through 7 doors; the busiest is ci, which reaches 4 parts. It publishes to npm and PyPI. It deploys a site to GitHub Pages. People run facet, facet-index and facet-mcp.

## What changed since 2026-12-08 (d834510)

Nothing structural changed since 2026-12-08; 1 file added and 10 changed content.

## What comes in

1. **ci.** On a pull request; on a push to main touching 14 paths; or by hand. Runs tests/; checks docs/, fuzz/ and tools/.
2. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
3. **Release.** When a tag matching `v*` is pushed; or by hand. Runs tools/record_mcp.py; checks tools/diagnostics/ and tools/verify/.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`41 9 * * 5`), Friday at 09:41 UTC; or by hand. Runs no file this map can see.
5. **facet** (a command people run). Runs bin/facet.js.
6. **facet-index** (a command people run). Runs tools/facet_index.py.
7. **facet-mcp** (a command people run). Runs tools/record_mcp.py.

## What happens through ci

1. The workflow runs tests/ in tests; it checks docs/ in docs, fuzz/ in fuzz and tools/ in tools.

## Who reads the results

ci writes nothing this map can see.

## The other doors

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**Release** runs tools/record_mcp.py, checks tools/diagnostics/ and tools/verify/, publishes to npm and PyPI, and creates a GitHub release.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**facet** (a command people run) runs bin/facet.js.

**facet-index** (a command people run) runs tools/facet_index.py.

**facet-mcp** (a command people run) runs tools/record_mcp.py.

## What breaks what

- **tools** is imported by 1 part (fuzz), and by 1 more only from tests; it sits on the path of 4 doors.

## What tends to change together

- **tests/test_t41_instrument_census.py** and **tools/instrument_census.py** changed together in 8 of 9 commits, and the tests part imports the tools part.
- **bin/facet.js** and **tools/record_mcp.py** changed together in 12 of 18 commits, though neither part imports the other.
- **tests/test_t41_instrument_census.py** and **tests/test_t62_recorded_invocation_form.py** changed together in 6 of 10 commits, inside the tests part.
- **tests/test_t87_canon_gate.py** and **tools/canon_gate.py** changed together in 7 of 13 commits, and the tests part imports the tools part.
- **tests/test_t62_recorded_invocation_form.py** and **tools/instrument_census.py** changed together in 5 of 10 commits, and the tests part imports the tools part.

Confidence is low: fewer than 25 source files reach 10 revisions in the window.

Window: 180 days; a pair counts from 3 shared commits, since 10 source files reach 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

- **bin** is imported by no test.

## Written but never read

- **docs/brand/four-accepted-assets.png** is written by docs/brand/make_asset_sheet.py and read by nothing else in this repository.
- **docs/experiments/E04-brush-prompts.json** is written by tools/diagnostics/e04_make_brush_prompts.py and read by nothing else in this repository.
- **docs/experiments/E14-brush-prompts.json** is written by tools/diagnostics/e14_make_brush_prompts.py and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **docs/brand/four-accepted-assets.png** is written by docs/brand/make_asset_sheet.py when run from the repository root, and committed.
- **docs/experiments/E04-brush-prompts.json** is written by tools/diagnostics/e04_make_brush_prompts.py.
- **docs/experiments/E14-brush-prompts.json** is written by tools/diagnostics/e14_make_brush_prompts.py when run from the repository root, and committed.
- **site/src/content/docs/handbook/** is written by docs/handbook/sync_to_site.py.

## Hand-authored

People write .claude/, .github/, canon/, profiles/ and the repository root; 92 writes with paths built at run time may land here.

## Where to start

tools/record_mcp.py → tools/facet_index.py

Read those in order to follow one run of facet-mcp end to end. This path follows facet-mcp (a command people run) from its entry, since ci runs only tests and checks.

## What this map cannot see

- 7 imports could not be resolved: `tests/conftest.py` imports a path built at run time; `tests/test_fuzz_corpus.py` imports `fuzz_facet`, which is no module on its import path and no declared dependency; `tests/test_t25_mask_geometry.py` imports a path built at run time; and 4 more.
- 92 writes and 56 reads use paths built at run time and are not named here.
- 1 write goes to places this repository does not track, so it is not listed as generated.
- 456 writes and 135 reads go to a path their caller passes, not to this repository.
- 6 writes and 12 reads go to the directory the command is run in or a path their caller passes, not to this repository.
- 2 reads go to the directory the command is run in (docs/ and tools/), not to this repository.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
