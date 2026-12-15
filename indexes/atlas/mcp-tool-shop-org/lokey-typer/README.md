# lokey-typer: how it works

Mapped at 2026-12-15 from commit fb0f539 by Atlas 1.29.0.

## What this is

LoKey Typer is a calm typing practice app: a browser client, a Windows shell for the Store package, and ambient audio that stays on the device. (written by a person)

12 parts, mostly TypeScript (90 files), JavaScript (16), Python (9), C# (7), HTML (4) and CSS (3). Work enters through 4 doors; the busiest is CI, which reaches 6 parts. It publishes a container image. It deploys a site to GitHub Pages.

## What changed since 2026-12-08 (3dac5dc)

Nothing structural changed since 2026-12-08; 5 files changed content.

## What comes in

1. **CI.** On a pull request touching 18 paths; on a push touching 18 paths; or by hand. Runs scripts/qaAmbientAssets.mjs, scripts/qaSoundDesignManifesto.mjs, scripts/validatePhase2Content.mjs and 90 more; builds desktop/LoKeyTyper.sln; checks scripts/audio/check_bed_policy.py, scripts/audio/check_loudness.py, scripts/audio/check_spectrum.py and 44 more.
2. **Deploy to GitHub Pages.** On a push to main touching 11 paths; or by hand. Runs scripts/qaAmbientAssets.mjs, scripts/qaSoundDesignManifesto.mjs, scripts/validatePhase2Content.mjs and 90 more; checks scripts/audio/check_bed_policy.py, scripts/audio/check_loudness.py, scripts/audio/check_spectrum.py and 1 more.
3. **Docker.** When a release is published; or by hand. Runs site/astro.config.mjs, site/src/, src/ and 1 more; packs docker/nginx.conf, package-lock.json, package.json and 2 more into an image.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`41 12 * * 2`), Tuesday at 12:41 UTC; or by hand. Runs no file this map can see.

## What happens through CI

1. The workflow runs vite.config.ts in the repository root, scripts/qaAmbientAssets.mjs, scripts/qaSoundDesignManifesto.mjs and scripts/validatePhase2Content.mjs in scripts, site/astro.config.mjs and site/src/ in the site, src/ in src, and 28 files in tests; it builds desktop/LoKeyTyper.sln in desktop; it checks desktop/ in desktop, eslint.config.js, postcss.config.js and tailwind.config.js in the repository root, 8 files in scripts, site/ in the site, and tests/ in tests.
2. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Deploy to GitHub Pages** runs scripts/qaAmbientAssets.mjs, scripts/qaSoundDesignManifesto.mjs, scripts/validatePhase2Content.mjs and 90 more, checks scripts/audio/check_bed_policy.py, scripts/audio/check_loudness.py, scripts/audio/check_spectrum.py and 1 more, and deploys the site.

**Docker** runs site/astro.config.mjs, site/src/, src/ and 1 more, packs docker/nginx.conf, package-lock.json, package.json and 2 more into an image, and publishes a container image.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

## What breaks what

- **src** is imported only from tests, by 1 part (tests), and sits on the path of 3 doors.
- **the repository root** is imported by no other part and sits on the path of 3 doors.
- **the site** is imported by no other part and sits on the path of 3 doors.
- **scripts** is imported by no other part and sits on the path of 2 doors.
- **tests** is imported by no other part and sits on the path of 2 doors.
- **src/assets/icons/** is written by scripts and read by scripts; a hand edit reaches every reader.

## What tends to change together

- **src/features/home/pages/HomePage.tsx** and **src/features/modes/pages/ModePage.tsx** changed together in 5 of 7 commits, inside the src part.
- **src/features/daily/pages/DailySetPage.tsx** and **src/features/run/pages/RunPage.tsx** changed together in 10 of 17 commits, inside the src part.
- **tests/pages.test.tsx** and **tests/typingSession.test.tsx** changed together in 8 of 14 commits, inside the tests part.
- **src/app/components/AudioSettingsPanel.tsx** and **src/lib/storage.ts** changed together in 5 of 9 commits, inside the src part.
- **src/features/daily/pages/DailySetPage.tsx** and **src/features/typing/TypingSession.tsx** changed together in 10 of 19 commits, inside the src part.

Confidence is low: fewer than 25 source files reach 10 revisions in the window.

Window: 180 days; a pair counts from 3 shared commits, since 5 source files reach 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

- **desktop** is imported by no test.
- **scripts** is imported by no test.

## Written but never read

- **src/app/components/Icon.tsx** is written by scripts/icons/generate_react_icons.py and read by nothing else in this repository.
- **src/content/packs/** is written by scripts/generatePhase2Content.mjs and read by nothing else in this repository.
- **src/content/phase2/accessibility_presets.json** is written by scripts/generatePhase2Content.mjs and read by nothing else in this repository.
- **src/content/phase2/content_index.json** is written by scripts/generatePhase2Content.mjs and read by nothing else in this repository.
- **src/content/phase2/micro_feedback_rules_v2.json** is written by scripts/generatePhase2Content.mjs and read by nothing else in this repository.
- **src/content/phase2/ui_strings_accessible.json** is written by scripts/generatePhase2Content.mjs and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **src/app/components/Icon.tsx** is written by scripts/icons/generate_react_icons.py.
- **src/assets/icons/** is written by scripts/icons/generate_icons.py and scripts/icons/optimize_icons.py.
- **src/content/packs/** is written by scripts/generatePhase2Content.mjs when run from the repository root, and committed.
- **src/content/phase2/accessibility_presets.json** is written by scripts/generatePhase2Content.mjs when run from the repository root, and committed.
- **src/content/phase2/content_index.json** is written by scripts/generatePhase2Content.mjs when run from the repository root, and committed.
- **src/content/phase2/micro_feedback_rules_v2.json** is written by scripts/generatePhase2Content.mjs when run from the repository root, and committed.
- **src/content/phase2/ui_strings_accessible.json** is written by scripts/generatePhase2Content.mjs when run from the repository root, and committed.

## Hand-authored

People write .github/, assets/, docs/, msix-package/, public/, the repository root, site/ and store-assets/. Nothing in this repository writes to them.

## Where to start

.github/workflows/ci.yml → src/lib/ambient.ts → src/lib/ambient/ambientPlayerV3.ts → src/lib/audioContext.ts

Read those in order to follow one pull request end to end.

## What this map cannot see

- 74 imports could not be resolved: `desktop/LoKeyTyper/WebContent/assets/index-uLDiQ1uZ.js` imports a path built at run time; `src/app/App.tsx` imports `@app/components/Icon`, which is not declared; `src/app/App.tsx` imports `@app/shell`, which is not declared; and 71 more.
- 3 reads use paths built at run time and are not named here.
- 1 write goes to places this repository does not track, so it is not listed as generated.
- 47 reads go to a path their caller passes, not to this repository.
- 3 writes and 21 reads go to the directory the command is run in, not to this repository.
- 2 reads go to the directory the command is run in or a path their caller passes, not to this repository.
- 1 file belongs to no part: docker/nginx.conf.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
