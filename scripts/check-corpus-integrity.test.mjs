/**
 * check-corpus-integrity.test.mjs
 *
 * CI gate (wired into `npm run verify` via `npm run test:scripts`) enforcing:
 *   1. Zero corrupted or run_id-less JSON files anywhere under `records/`
 *      (read-only `--strict --dry-run` scan — never rewrites `indexes/`).
 *   2. Full offline SHA hash-chain integrity across `indexes/integrity/chain.jsonl`
 *      and `records/` (`verifyChain` with `collectAllBreaks: true`), plus orphan
 *      reconciliation (`collectOrphans: true`) rejecting any new un-ledgered
 *      record beyond the single immutable 2026-09-23 historical `seq: 69` fork.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { rebuildIndexes } from '../packages/ingest/rebuild-indexes.js';
import { verifyChain } from '../packages/ingest/verify-chain.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

// Historical immutability carve-out: commit ac653282 (2026-09-23) persisted
// run-00muegcowt at seq 69 without its chain.jsonl line surviving onto main,
// and commit 7d86f526 two hours later minted seq 69 for run-00muekubx6 (with
// 80+ subsequent records chaining from it). Rewriting seq 69..head would
// falsify historical digests; pinning this exact single path ensures any NEW
// un-ledgered record fails CI immediately.
const KNOWN_HISTORICAL_ORPHAN_PATHS = new Set([
  'records/dogfood-lab/testing-os/2026/09/23/run-00muegcowt-5-k_N5CcsTYIqg.json',
]);

test('committed records/ corpus has zero corrupted or skipped record files (--strict --dry-run)', () => {
  const result = rebuildIndexes(REPO_ROOT, { dryRun: true, strict: true });
  assert.deepEqual(result.corrupted, []);
  assert.deepEqual(result.skipped, []);
  assert.ok(result.accepted > 0, 'expected committed accepted records in corpus');
});

test('committed indexes/integrity/chain.jsonl verifies clean offline with zero breaks and zero new orphans', () => {
  const chain = verifyChain(REPO_ROOT, { collectAllBreaks: true });
  assert.equal(
    chain.ok,
    true,
    `integrity chain failed offline verification: break=${JSON.stringify(chain.break)} breaks=${JSON.stringify(chain.breaks)}`
  );
  assert.equal(chain.break, null);
  assert.ok(chain.count > 0, 'expected non-empty integrity chain');

  const reconcile = verifyChain(REPO_ROOT, { collectAllBreaks: true, collectOrphans: true });
  assert.equal(reconcile.break, null);
  const unexpectedOrphans = (reconcile.orphans ?? []).filter(
    (o) => !KNOWN_HISTORICAL_ORPHAN_PATHS.has(o.path)
  );
  assert.deepEqual(
    unexpectedOrphans,
    [],
    `unexpected un-ledgered orphan record(s) found in records/: ${JSON.stringify(unexpectedOrphans)}`
  );
});
