/**
 * Structural regression pins for .github/workflows/ci.yml — token scope
 * (F-W1-CI-002), the Node version test matrix (F-W1-CI-010), and the
 * windows-latest win32 proof-of-life job (F-92a05b18).
 *
 * F-W1-CI-002 — ci.yml runs untrusted PR code via `npm ci` + `npm test`, so
 * the GITHUB_TOKEN scope is part of the attack surface. The workflow
 * declares `permissions: contents: read` explicitly at the workflow level
 * rather than inheriting whatever repo-default scope is configured —
 * `contents: read` is the floor `actions/checkout` needs, nothing more (no
 * job in this workflow writes back to the repo). A future edit widening this
 * (or dropping it back to an unstated, potentially-broader repo default)
 * would silently expand what a compromised transitive dependency executing
 * during `npm ci`/`npm test` could do with the token.
 *
 * F-W1-CI-010 — the Node test matrix is `[22, 24]`: Node 20 hit EOL on
 * 2026-04-30 and was dropped; 22 is current Maintenance LTS, 24 is Active
 * LTS. Bumping the matrix surfaces Node 24 native-test-runner / permission-
 * model / fetch behavior drift before downstream consumers hit it. A
 * regression back to including 20 would test an unsupported runtime;
 * `fail-fast: false` stays so both legs always complete and a version-
 * specific failure is distinguishable from a real bug (rather than Node 24
 * cancelling mid-flight when Node 22 fails first).
 *
 * F-92a05b18 — scripts/check-step-fixtures.test.mjs's win32-only resolveSh()
 * branch (Git-for-Windows bundled sh.exe discovery) had zero CI proof-of-life:
 * build-and-test above is ubuntu-latest only, and on Linux the branch is
 * never reached (the preceding plain spawnSync('sh', ...) probe always
 * succeeds first). windows-step-fixtures-proof-of-life is a SEPARATE job,
 * gated `if: github.event_name == 'workflow_dispatch'` so it costs nothing on
 * push/PR (github-actions.md: avoid a standing windows-latest leg — roughly
 * 2x the per-minute cost of ubuntu-latest), running ONLY
 * scripts/check-step-fixtures.test.mjs, not the full suite. A regression
 * either removing the job, widening it to push/PR, or broadening it past the
 * one named test file would defeat the narrow, deliberately-bounded cost
 * tradeoff this finding's recommendation asked for.
 *
 * Why text/structure assertions and not a YAML parse: same rationale as the
 * sibling stageA-check-ci-honesty-paths.test.mjs / stageC-check-release-
 * resilience.test.mjs — parsing YAML in a regression test pulls in a
 * dependency just for one fixture. (self-dogfood-workflow.test.mjs uses a
 * real js-yaml parse instead, for a file with indentation-sensitive inline
 * steps where a text scan cannot tell well-formed from broken; ci.yml has no
 * such step, so the lighter text-token convention applies here too.)
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const ciPath = resolve(repoRoot, '.github/workflows/ci.yml');

test('ci.yml exists', () => {
  assert.ok(existsSync(ciPath), `expected workflow at ${ciPath}`);
});

/** @pins F-W1-CI-002 */
test('F-W1-CI-002: workflow-level permissions declares {} explicitly, not inherited', () => {
  const text = readFileSync(ciPath, 'utf8');
  // Scope to the workflow-level block (before the top-level `jobs:` key) so
  // a future job-level permissions override elsewhere in the file cannot
  // satisfy this assertion by accident.
  const jobsIdx = text.indexOf('\njobs:');
  assert.ok(jobsIdx > 0, 'expected a top-level `jobs:` key in ci.yml');
  const workflowLevel = text.slice(0, jobsIdx);
  assert.match(
    workflowLevel,
    /^permissions:\s*\{\}\s*$/m,
    'ci.yml must declare `permissions: {}` at the workflow level (F-W1-CI-002) — ci.yml runs untrusted PR code via npm ci + npm test, so each job declares the minimum GITHUB_TOKEN scope it needs',
  );
});

/** @pins F-W1-CI-010 */
test('F-W1-CI-010: the Node test matrix is exactly [22, 24] — Node 20 (EOL 2026-04-30) is excluded, fail-fast stays false', () => {
  const text = readFileSync(ciPath, 'utf8');
  const jobsIdx = text.indexOf('\njobs:');
  const jobsBlock = text.slice(jobsIdx);
  assert.match(
    jobsBlock,
    /node-version:\s*\[22,\s*24\]/,
    'ci.yml matrix must be exactly node-version: [22, 24] (F-W1-CI-010)',
  );
  assert.doesNotMatch(
    jobsBlock,
    /node-version:\s*\[[^\]]*\b20\b[^\]]*\]/,
    'the Node matrix must not include 20 — it hit EOL on 2026-04-30 (F-W1-CI-010)',
  );
  assert.match(
    jobsBlock,
    /fail-fast:\s*false/,
    'the matrix strategy must keep fail-fast: false so both Node legs always complete and a version-specific failure is distinguishable from a real cross-version bug',
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// F-92a05b18 — windows-step-fixtures-proof-of-life. Scoped to the new job's
// own block via the same jobsIdx-slicing technique the tests above use, so an
// assertion here cannot accidentally match text inside build-and-test.
// ─────────────────────────────────────────────────────────────────────────────

function windowsJobBlock(text) {
  const idx = text.indexOf('\n  windows-step-fixtures-proof-of-life:');
  assert.ok(idx > 0, 'expected a windows-step-fixtures-proof-of-life job in ci.yml');
  return text.slice(idx);
}

/** @pins F-92a05b18 */
test('F-92a05b18: windows-step-fixtures-proof-of-life job exists, runs on windows-latest, and is gated to workflow_dispatch only — zero standing cost on push or pull_request', () => {
  const text = readFileSync(ciPath, 'utf8');
  const jobBlock = windowsJobBlock(text);
  assert.match(
    jobBlock,
    /runs-on:\s*windows-latest/,
    'the whole point of this job is exercising the win32-only resolveSh() and git-test-env branches — it must run on windows-latest',
  );
  assert.match(
    jobBlock,
    /if:\s*github\.event_name\s*==\s*'workflow_dispatch'/,
    "the job must be gated to workflow_dispatch only — a push/PR/schedule trigger would add a standing ~2x-cost windows-latest leg this finding's recommendation explicitly rejected",
  );
});

test('F-92a05b18: the proof-of-life job runs ONLY the win32-safe targeted script tests — checkout, setup-node, npm ci, and exactly check-step-fixtures + git-test-env, never the full suite or a build step', () => {
  const text = readFileSync(ciPath, 'utf8');
  const jobBlock = windowsJobBlock(text);
  assert.match(jobBlock, /uses:\s*actions\/checkout@/, 'must check out the repo');
  assert.match(jobBlock, /uses:\s*actions\/setup-node@/, 'must set up node');
  assert.match(jobBlock, /run:\s*npm ci\s*$/m, 'must install dependencies via npm ci');
  assert.match(
    jobBlock,
    /run:\s*node --test --import=\.\/scripts\/lib\/git-test-env\.mjs scripts\/check-step-fixtures\.test\.mjs scripts\/git-test-env\.test\.mjs\s*$/m,
    'must run exactly the two win32-safe targeted test files',
  );
  assert.doesNotMatch(jobBlock, /run:\s*npm test\s*$/m, 'must not run the full suite — narrow proof-of-life only');
  assert.doesNotMatch(jobBlock, /run:\s*npm run test:scripts\s*$/m, 'must not run full test:scripts on windows-latest');
  assert.doesNotMatch(jobBlock, /run:\s*npm run build/, 'the target test files need no build step (packages/portfolio is plain JS, not compiled)');
  assert.doesNotMatch(jobBlock, /run:\s*npm run verify/, 'must not run the full verify gate');
  assert.doesNotMatch(jobBlock, /\bstrategy\s*:/, 'a single-purpose proof-of-life job must not carry a matrix — one Node version is enough to exercise the win32 branches');
});

test('Coverage report runs locked c8 from devDependencies with npx --no-install', () => {
  const text = readFileSync(ciPath, 'utf8');
  assert.match(
    text,
    /run:\s*npx --no-install c8 report\b/,
    'ci.yml must invoke locked c8 via `npx --no-install c8 report` rather than downloading at runtime',
  );
  assert.doesNotMatch(text, /npx --yes c8/, 'ci.yml must not fetch c8 dynamically via npx --yes');
});

test('F-92a05b18: the proof-of-life job pins the exact same actions/checkout and actions/setup-node SHAs as build-and-test — one pin source, not a second one that can silently drift out of sync', () => {
  const text = readFileSync(ciPath, 'utf8');
  const buildJobIdx = text.indexOf('\n  build-and-test:');
  const windowsJobIdx = text.indexOf('\n  windows-step-fixtures-proof-of-life:');
  assert.ok(buildJobIdx > 0 && windowsJobIdx > buildJobIdx, 'expected build-and-test before windows-step-fixtures-proof-of-life');
  const buildBlock = text.slice(buildJobIdx, windowsJobIdx);
  const windowsBlock = text.slice(windowsJobIdx);

  const extractSha = (block, action) => {
    const m = block.match(new RegExp(`uses:\\s*${action.replace('/', '\\/')}@([0-9a-f]{40})`));
    return m ? m[1] : null;
  };
  const checkoutShaBuild = extractSha(buildBlock, 'actions/checkout');
  const checkoutShaWindows = extractSha(windowsBlock, 'actions/checkout');
  const setupNodeShaBuild = extractSha(buildBlock, 'actions/setup-node');
  const setupNodeShaWindows = extractSha(windowsBlock, 'actions/setup-node');

  assert.ok(checkoutShaBuild, 'expected a 40-char SHA-pinned actions/checkout in build-and-test');
  assert.ok(setupNodeShaBuild, 'expected a 40-char SHA-pinned actions/setup-node in build-and-test');
  assert.equal(checkoutShaWindows, checkoutShaBuild, 'the proof-of-life job must pin the SAME actions/checkout SHA as build-and-test, not an independent (and potentially unpinned or stale) one');
  assert.equal(setupNodeShaWindows, setupNodeShaBuild, 'the proof-of-life job must pin the SAME actions/setup-node SHA as build-and-test');
});

// The codecov job came with the Codecov upload: it is the one job that holds
// an OIDC token, and scripts/ci-atlas-diff.test.mjs pins its permissions.
// The site job validates site/ on pull requests with read-only permissions.
// atlas-self-repo runs the whole-repository Atlas suites independently of
// build-and-test so PR feedback stays fast.
test('F-92a05b18: exactly five top-level jobs exist — build-and-test, the codecov upload job, the site validation job, atlas-self-repo, and the proof-of-life job', () => {
  const text = readFileSync(ciPath, 'utf8');
  const jobsIdx = text.indexOf('\njobs:');
  const jobsBlock = text.slice(jobsIdx);
  const jobNames = [...jobsBlock.matchAll(/^  ([a-zA-Z_][a-zA-Z0-9_-]*):\s*$/gm)].map((m) => m[1]);
  assert.deepEqual(
    jobNames,
    ['build-and-test', 'codecov', 'site', 'atlas-self-repo', 'windows-step-fixtures-proof-of-life'],
    'exactly these five top-level jobs, in this order — a new job must not silently multiply, and build-and-test must not be renamed or removed',
  );
});

test('atlas-self-repo runs independently with read-only permissions, pinned SHAs matching build-and-test, and npm run test:self-repo', () => {
  const text = readFileSync(ciPath, 'utf8');
  const buildIdx = text.indexOf('\n  build-and-test:');
  const selfRepoIdx = text.indexOf('\n  atlas-self-repo:');
  const windowsIdx = text.indexOf('\n  windows-step-fixtures-proof-of-life:');
  assert.ok(selfRepoIdx > buildIdx && windowsIdx > selfRepoIdx, 'expected atlas-self-repo between build-and-test and windows-step-fixtures-proof-of-life');
  const buildBlock = text.slice(buildIdx, selfRepoIdx);
  const selfRepoBlock = text.slice(selfRepoIdx, windowsIdx);

  assert.match(selfRepoBlock, /runs-on:\s*ubuntu-latest/);
  assert.match(selfRepoBlock, /\n {4}permissions:\n {6}contents: read\n {4}steps:/);
  assert.doesNotMatch(selfRepoBlock, /pull-requests:|id-token:/, 'atlas-self-repo keeps a read-only token');
  assert.doesNotMatch(selfRepoBlock, /\bneeds:/, 'atlas-self-repo runs independently of build-and-test');
  assert.match(selfRepoBlock, /persist-credentials:\s*false/);
  assert.match(selfRepoBlock, /run:\s*npm run test:self-repo --workspace @dogfood-lab\/atlas\s*$/m);

  const extractSha = (block, action) => {
    const m = block.match(new RegExp(`uses:\\s*${action.replace('/', '\\/')}@([0-9a-f]{40})`));
    return m ? m[1] : null;
  };
  assert.equal(extractSha(selfRepoBlock, 'actions/checkout'), extractSha(buildBlock, 'actions/checkout'));
  assert.equal(extractSha(selfRepoBlock, 'actions/setup-node'), extractSha(buildBlock, 'actions/setup-node'));
});
