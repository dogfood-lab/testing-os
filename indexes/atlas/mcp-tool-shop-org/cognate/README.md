# cognate: how it works

Mapped at 2026-12-15 from commit dd9a27c by Atlas 1.29.0.

## What this is

15 parts, mostly TypeScript (125 files), JavaScript (7), CSS (2) and Astro (1). Work enters through 6 doors; the busiest is Release, which reaches 11 parts. It publishes @mcptoolshop/cognate to npm and a container image. It deploys a site to GitHub Pages. People import @mcptoolshop/cognate.

## What changed since 2026-12-10 (a090b58)

Nothing structural changed since 2026-12-10; no file changed.

## What comes in

1. **Release.** When a tag matching `v*` is pushed; or by hand. Runs packages/cognate/scripts/vendor-types.mjs, packages/node/src/index.ts, scripts/check-bundle-types.mjs and 48 more; builds packages/cognate/src/agent-identity.ts, packages/cognate/src/civility-kernel.ts, packages/cognate/src/index.ts and 61 more; packs package.json, packages/, packages/agent-identity/package.json and 11 more into an image.
2. **CI.** On a pull request to main; on a push to main touching 10 paths; or by hand. Runs packages/cognate/scripts/vendor-types.mjs, scripts/check-bundle-types.mjs, scripts/check-site-version.mjs and 50 more; builds packages/cognate/src/agent-identity.ts, packages/cognate/src/civility-kernel.ts, packages/cognate/src/index.ts and 61 more.
3. **Publish to GHCR.** When a release is published; on a `workflow_call` event; or by hand. Runs packages/node/src/index.ts; builds packages/agent-identity/src/, packages/civility-kernel/src/, packages/model-registry/src/ and 30 more; packs package.json, packages/, packages/agent-identity/package.json and 11 more into an image.
4. **Deploy site to GitHub Pages.** On a push to main touching 3 paths; or by hand. Runs site/astro.config.mjs and site/src/.
5. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`47 6 * * 2`), Tuesday at 06:47 UTC; or by hand. Runs no file this map can see.
6. **@mcptoolshop/cognate** (the package people import). Loads packages/cognate/dist/index.d.ts, built from a source this map cannot place.

## What happens through Release

1. The workflow runs packages/cognate/scripts/vendor-types.mjs and packages/cognate/tests/ in cognate, 14 files in node, scripts/check-bundle-types.mjs in scripts, packages/agent-identity/tests/ in agent-identity, packages/civility-kernel/tests/ in civility-kernel, and 12 files in 4 more parts; it builds 8 files in cognate, packages/agent-identity/src/ in agent-identity, packages/civility-kernel/src/ in civility-kernel, packages/model-registry/src/ in model-registry, packages/node/src/ in node, and 12 files in 4 more parts; it packs packages/agent-identity/package.json in agent-identity, packages/civility-kernel/package.json in civility-kernel, packages/cognate/package.json in cognate, packages/model-registry/package.json in model-registry, packages/node/package.json in node, and 131 files in 6 more places into an image.
   1. Inside packages/node/src/index.ts, `start` does, in order: `openRuntime`, `releaseConfigFromEnv`, `signedRequestsConfigFromEnv`, `citationRuleFromEnv` and `createCognateServer`.
2. It writes to packages/cognate/dist/, which is not tracked.
3. It publishes @mcptoolshop/cognate to npm.
4. It creates a GitHub release.
5. It publishes a container image on a tag push.

## Who reads the results

Release writes only to packages/cognate/dist/, which is not tracked.

## The other doors

**CI** runs packages/cognate/scripts/vendor-types.mjs, scripts/check-bundle-types.mjs, scripts/check-site-version.mjs and 50 more, builds packages/cognate/src/agent-identity.ts, packages/cognate/src/civility-kernel.ts, packages/cognate/src/index.ts and 61 more, writes to packages/cognate/dist/, which is not tracked, and runs git.

**Publish to GHCR** runs packages/node/src/index.ts, builds packages/agent-identity/src/, packages/civility-kernel/src/, packages/model-registry/src/ and 30 more, packs package.json, packages/, packages/agent-identity/package.json and 11 more into an image, and publishes a container image on a tag push.

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**@mcptoolshop/cognate** (the package people import) loads packages/cognate/dist/index.d.ts, built from a source this map cannot place.

## What breaks what

- **types** is imported by 7 parts (agent-identity, civility-kernel, cognate, model-registry, node, policy, prompt-store) and sits on the path of 3 doors.
- **model-registry** is imported by 2 parts (cognate, node), and by 1 more only from tests; it sits on the path of 3 doors.
- **agent-identity** is imported by 2 parts (cognate, node) and sits on the path of 3 doors.
- **policy** is imported by 2 parts (cognate, node) and sits on the path of 3 doors.
- **prompt-store** is imported by 2 parts (cognate, node) and sits on the path of 3 doors.
- **repomesh-bridge** is imported by 2 parts (cognate, node) and sits on the path of 3 doors.
- **civility-kernel** is imported by 1 part (cognate), and by 1 more only from tests; it sits on the path of 3 doors.
- **node** is imported by 1 part (scripts) and sits on the path of 3 doors.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since 1 source file reaches 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

Every code part is imported by at least one test.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, docs/, the repository root, site/ and specs/; 1 write with a path built at run time may land here.

## Where to start

.github/workflows/ci.yml → packages/agent-identity/src/index.ts → packages/agent-identity/src/identity.ts → packages/types/src/index.ts

Read those in order to follow one pull request end to end.

## What this map cannot see

- 8 imports could not be resolved: `scripts/bundle-types-fixture/consumer.ts` imports `@mcptoolshop/cognate`, which a build generates; `scripts/bundle-types-fixture/consumer.ts` imports `@mcptoolshop/cognate/policy`, which a build generates; `scripts/bundle-types-fixture/consumer.ts` imports `@mcptoolshop/cognate/types`, which a build generates; and 5 more.
- 1 write and 5 reads use paths built at run time and are not named here.
- 3 writes go to places this repository does not track, so they are not listed as generated.
- 6 writes and 26 reads go to a path their caller passes, not to this repository.
- 3 reads go to the directory the command is run in, not to this repository.
- 4 commands are built at run time and not followed.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
