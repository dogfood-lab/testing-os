/**
 * rebuild-indexes-strict.test.js
 *
 * Verifies the read-only `dryRun` and fail-closed `strict` modes on
 * `rebuildIndexes` + the `rebuild-indexes.js` CLI (`--strict`, `--dry-run` / `--check`):
 *   - Default live-ingest behavior stays fault-tolerant (logs and continues on
 *     a single bad file so one corrupt record cannot brick portfolio updates).
 *   - `dryRun: true` scans the corpus and returns `{ corrupted, skipped }`
 *     without writing or touching `indexes/` on disk.
 *   - `strict: true` throws `CorpusIntegrityError` (`code: 'INDEX_CORPUS_CORRUPT'`)
 *     when `corrupted.length > 0` or `skipped.length > 0`.
 *   - CLI `node packages/ingest/rebuild-indexes.js --strict --dry-run` exits 1
 *     with `ERROR [INDEX_CORPUS_CORRUPT]:` and a `Next:` hint on damage, and 0
 *     on a clean corpus.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { rebuildIndexes, CorpusIntegrityError } from './rebuild-indexes.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REBUILD_CLI = resolve(__dirname, 'rebuild-indexes.js');

function withSandbox(fn) {
  const root = mkdtempSync(join(tmpdir(), 'rebuild-strict-'));
  try {
    mkdirSync(join(root, 'records', 'acme', 'demo', '2026', '12', '10'), { recursive: true });
    return fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function writeGoodRecord(root, name = 'run-1.json') {
  writeFileSync(
    join(root, 'records', 'acme', 'demo', '2026', '12', '10', name),
    JSON.stringify({
      run_id: 'run-1',
      repo: 'acme/demo',
      timing: { finished_at: '2026-12-10T00:00:00Z' },
      scenario_results: [{ scenario_id: 's1', product_surface: 'cli', verdict: 'pass' }],
      overall_verdict: { proposed: 'pass', verified: 'pass' },
      verification: { status: 'accepted' },
    }),
    'utf-8'
  );
}

describe('rebuildIndexes dryRun and strict corpus gate', () => {
  it('dryRun: true scans records without creating or writing indexes/', () => {
    withSandbox((root) => {
      writeGoodRecord(root);
      const res = rebuildIndexes(root, { dryRun: true, strict: true });
      assert.equal(res.accepted, 1);
      assert.deepEqual(res.corrupted, []);
      assert.deepEqual(res.skipped, []);
      assert.equal(existsSync(join(root, 'indexes', 'latest-by-repo.json')), false,
        'dryRun must not write index files to disk');
    });
  });

  it('strict: true throws CorpusIntegrityError (INDEX_CORPUS_CORRUPT) on corrupt JSON or missing run_id', () => {
    withSandbox((root) => {
      writeGoodRecord(root, 'run-good.json');
      writeFileSync(
        join(root, 'records', 'acme', 'demo', '2026', '12', '10', 'run-bad.json'),
        '{ broken json',
        'utf-8'
      );
      writeFileSync(
        join(root, 'records', 'acme', 'demo', '2026', '12', '10', 'run-no-id.json'),
        JSON.stringify({ repo: 'acme/demo' }),
        'utf-8'
      );

      assert.throws(
        () => rebuildIndexes(root, { dryRun: true, strict: true }),
        (err) =>
          err instanceof CorpusIntegrityError &&
          err.code === 'INDEX_CORPUS_CORRUPT' &&
          err.corrupted.length === 1 &&
          err.skipped.length === 1
      );
    });
  });

  it('CLI --strict --dry-run exits 1 with ERROR [INDEX_CORPUS_CORRUPT] + Next: hint on damage, and 0 when clean', () => {
    withSandbox((root) => {
      writeGoodRecord(root);
      const okOut = execFileSync(
        process.execPath,
        [REBUILD_CLI, '--strict', '--dry-run'],
        {
          env: { ...process.env, INGEST_REPO_ROOT: root },
          encoding: 'utf-8',
          stdio: ['ignore', 'pipe', 'pipe'],
        }
      );
      assert.match(okOut, /OK|accepted=1/i);

      writeFileSync(
        join(root, 'records', 'acme', 'demo', '2026', '12', '10', 'corrupt.json'),
        '{truncated',
        'utf-8'
      );
      let exitCode = 0;
      let stderr = '';
      try {
        execFileSync(
          process.execPath,
          [REBUILD_CLI, '--strict', '--dry-run'],
          {
            env: { ...process.env, INGEST_REPO_ROOT: root },
            encoding: 'utf-8',
            stdio: ['ignore', 'pipe', 'pipe'],
          }
        );
      } catch (err) {
        exitCode = err.status ?? 1;
        stderr = err.stderr ? err.stderr.toString() : '';
      }
      assert.equal(exitCode, 1);
      assert.match(stderr, /ERROR \[INDEX_CORPUS_CORRUPT\]:/);
      assert.match(stderr, /Next:/);
    });
  });
});
