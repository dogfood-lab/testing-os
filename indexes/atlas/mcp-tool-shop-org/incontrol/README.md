# incontrol: how it works

Mapped at 2026-12-15 from commit 7725834 by Atlas 1.29.0.

## What this is

13 parts, mostly C# (294 files), PowerShell (9), shell (3), CSS (2), TypeScript (2), Astro (1), HTML (1), JavaScript (1) and Python (1). Work enters through 7 doors; Publish to NuGet and Signed Release each reach 2 parts, and Publish to NuGet is followed because it comes first by name. It deploys a site to GitHub Pages.

## What changed since 2026-12-08 (bd516c1)

Nothing structural changed since 2026-12-08; 13 files changed content.

## What comes in

1. **Publish to NuGet.** By hand. Builds src/InControl.Core/InControl.Core.csproj and src/InControl.Inference/InControl.Inference.csproj.
2. **Signed Release.** By hand. Builds src/InControl.App/InControl.App.csproj; checks packaging/AppxManifest.template.xml.
3. **CI.** On a pull request except when only **/*.md or docs/** change; on a push to main except when only **/*.md or docs/** change; or by hand. Runs tests/InControl.Core.Tests/InControl.Core.Tests.csproj, tests/InControl.Inference.Tests/InControl.Inference.Tests.csproj and tests/InControl.Services.Tests/InControl.Services.Tests.csproj.
4. **Deploy site to GitHub Pages.** On a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
5. **Release.** When a tag matching `v*` is pushed; or by hand. Runs tests/InControl.Core.Tests/InControl.Core.Tests.csproj.
6. **Release Portable.** On a release event; or by hand. Builds src/InControl.App/InControl.App.csproj.
7. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`37 7 * * 5`), Friday at 07:37 UTC; or by hand. Runs no file this map can see.

## What happens through Publish to NuGet

1. The workflow builds src/InControl.Core/InControl.Core.csproj in InControl.Core and src/InControl.Inference/InControl.Inference.csproj in InControl.Inference.

## Who reads the results

Publish to NuGet writes nothing this map can see.

## The other doors

**Signed Release** builds src/InControl.App/InControl.App.csproj, checks packaging/AppxManifest.template.xml, and creates a GitHub release and uploads artifacts/*.msix, artifacts/*.sigstore.json, artifacts/checksums-*.txt and artifacts/signature-info-*.json to the release, on a tag push.

**CI** runs tests/InControl.Core.Tests/InControl.Core.Tests.csproj, tests/InControl.Inference.Tests/InControl.Inference.Tests.csproj and tests/InControl.Services.Tests/InControl.Services.Tests.csproj, and uploads coverage to Codecov.

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**Release** runs tests/InControl.Core.Tests/InControl.Core.Tests.csproj.

**Release Portable** builds src/InControl.App/InControl.App.csproj, creates a GitHub release, and uploads dist/* and files named at run time to the release.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

## What breaks what

- **InControl.App** is imported by no other part and sits on the path of 2 doors.
- **tests** is imported by no other part and sits on the path of 2 doors.

InControl.App, InControl.Core, InControl.Inference, InControl.Services and InControl.ViewModels hold only C# and PowerShell files, which this map does not read, so what uses them cannot be seen.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since 0 source files reach 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

- **scripts** is imported by no test.

InControl.App, InControl.Core, InControl.Inference, InControl.Services and InControl.ViewModels hold only C# and PowerShell files, which this map does not read, so whether a test touches them cannot be seen.

## Written but never read

- **assets/icon-mark.png** is written by scripts/generate-icons.py and read by nothing else in this repository.
- **src/InControl.App/Assets/*.png** is written by scripts/generate-icons.py and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **assets/icon-mark.png** is written by scripts/generate-icons.py.
- **src/InControl.App/Assets/*.png** is written by scripts/generate-icons.py.

## Hand-authored

People write .github/, docs/, packaging/, the repository root and site/. Nothing in this repository writes to them.

## Where to start

CI runs no code this map can follow, so there is no path of files to read in order.

## What this map cannot see

- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
