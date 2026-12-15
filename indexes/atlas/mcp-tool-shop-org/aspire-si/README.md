# aspire-si: how it works

Mapped at 2026-12-15 from commit cec0f99 by Atlas 1.29.0.

## What this is

ASPIRE training system (student, critic, teachers) with a training-dynamics export for ScalarScope (written by a person)

9 parts, mostly Python (189 files), shell (11), CSS (2), TypeScript (2), Astro (1) and JavaScript (1). Work enters through 5 doors; the busiest is CI, which reaches 5 parts. It publishes to PyPI. It deploys a site to GitHub Pages. People run aspire.

## What changed since 2026-12-08 (b5c460f)

Nothing structural changed since 2026-12-08; 7 files changed content.

## What comes in

1. **CI.** On a pull request to main; on a push to main touching 10 paths; or by hand. Runs examples/geometry_demo.py and tests/; checks aspire/ and fuzz/.
2. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
3. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`13 13 * * 5`), Friday at 13:13 UTC; or by hand. Runs no file this map can see.
4. **Release to PyPI.** When a tag matching `v*` is pushed; or by hand. Runs no file this map can see.
5. **aspire** (a command people run). Runs aspire/cli.py.

## What happens through CI

1. The workflow runs examples/geometry_demo.py in examples and tests/ in tests; it checks aspire/ in aspire and fuzz/ in fuzz.
   1. Inside examples/geometry_demo.py, `main` does, in order: `GeometryRecorder` (aspire) and `record_step` (GeometryRecorder).
2. That reaches integrations (16 files).
3. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**Release to PyPI** runs no file this map can see and publishes to PyPI, creates a GitHub release, and uploads dist/* and files named at run time to the release, on a tag push.

**aspire** (a command people run) runs aspire/cli.py.

## What breaks what

- **aspire** is imported by 2 parts (examples, fuzz), and by 1 more only from tests; it sits on the path of 2 doors.
- **integrations** is imported by 1 part (fuzz), and by 1 more only from tests; it sits on the path of 1 door.
- **examples** is imported only from tests, by 1 part (tests), and sits on the path of 1 door.
- **fuzz** is imported only from tests, by 1 part (tests), and sits on the path of 1 door.

## What tends to change together

- **examples/sft-experiment/critic_heads.py** and **examples/sft-experiment/critic_heads_run.py** changed together in 8 of 10 commits, inside the examples part.
- **examples/verifier-distill/s2_grpo_smoke.py** and **tests/test_verifier_s2.py** changed together in 16 of 21 commits, and the tests part imports the examples part.

1 file changed together with its own test, as expected.

Confidence is low: fewer than 25 source files reach 10 revisions in the window.

Window: 180 days; a pair counts from 3 shared commits, since 4 source files reach 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

Every code part is imported by at least one test.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, docs/, the repository root and site/; 13 writes with paths built at run time may land here.

## Where to start

.github/workflows/ci.yml → examples/geometry_demo.py → aspire/geometry.py

Read those in order to follow one pull request end to end.

## What this map cannot see

- 3 import sites name a declared dependency that shares its name with a local module (openai); they are read as the dependency, which is not in this repository.
- 3 imports could not be resolved: `aspire/cli.py` imports a path built at run time; `examples/verifier-distill/s2_v11_config.py` imports a path built at run time; `tests/test_cli_errors.py` imports a path built at run time.
- 13 writes and 33 reads use paths built at run time and are not named here.
- 65 writes and 105 reads go to a path their caller passes, not to this repository.
- 1 read goes to the home directory (.cache/), not to this repository.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
