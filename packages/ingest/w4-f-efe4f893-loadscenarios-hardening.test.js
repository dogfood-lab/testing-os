/**
 * w4-f-efe4f893-loadscenarios-hardening.test.js
 *
 * F-efe4f893 (wave 4 HIGH): loadScenarios runs BEFORE the schema gate on
 * untrusted consumer input (F-3bfc2885 wired the production fetch path), and
 * the old loop was not defensive:
 *   (a) scenario_results: [null] → `sr.scenario_id` threw an unhandled
 *       TypeError, which the CLI's outer catch misrouted as an OPERATIONAL
 *       incident (exit 2) with NO _rejected evidence record — a
 *       submission-bad payload classified as an ops fault, losing evidence.
 *   (b) a STRING scenario_results iterated CHARACTERS, and
 *       `/^[\w-]+$/.test(undefined)` coerced to the string 'undefined' and
 *       PASSED — issuing one real authenticated GitHub API request PER
 *       CHARACTER for dogfood/scenarios/undefined.yaml.
 *
 * Contract (coordinator-adjusted hardening route — no reorder):
 *   - non-array scenario_results → loadScenarios returns empty-handed,
 *     ZERO fetcher calls; verify() lands the authoritative schema rejection
 *     downstream. run.js step 3 additionally gates on Array.isArray in both
 *     ingest() and verifyOnly().
 *   - an entry that is not a non-null object with a string scenario_id is
 *     NEVER fetched; it pushes a typed `malformed_entry` error.
 *
 * DESIGN RULING (wave 4) — also pinned here because it governs this
 * finding: a true-404 definition (typed `not_found`) is NOT a rejection.
 * It surfaces on `warnings` and run.js lands it on verification.warnings
 * (the v1.6.0 accepted-with-warning channel); required-steps enforcement is
 * skipped for that scenario. Malformed committed files keep rejecting.
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stubProvenance } from '@dogfood-lab/verify/validators/provenance.js';
import { loadScenarios } from './load-context.js';
import { verifyOnly } from './run.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');

let pilot0;
before(() => {
  pilot0 = JSON.parse(readFileSync(resolve(__dirname, '../verify/fixtures/pilot-0-submission.json'), 'utf-8'));
});

/** Fetcher that counts every call on both surfaces. */
function countingFetcher(result = { scenario: null, reason: 'not_found' }) {
  const calls = [];
  return {
    calls,
    async fetch(id) { calls.push(id); return null; },
    async fetchWithReason(id) { calls.push(id); return result; }
  };
}

/** @pins F-efe4f893 */
describe('F-efe4f893 — loadScenarios is defensive against malformed pre-schema-gate input', () => {
  it('a [null] entry never crashes and never fetches — typed malformed_entry error', async () => {
    const fetcher = countingFetcher();
    const { scenarios, errors } = await loadScenarios({ scenario_results: [null] }, fetcher);
    assert.equal(scenarios.size, 0);
    assert.equal(fetcher.calls.length, 0, 'a null entry must NEVER reach the fetcher');
    assert.equal(errors.length, 1);
    assert.match(errors[0], /reason: malformed_entry/);
  });

  it('a STRING scenario_results yields zero fetches (the per-character trap)', async () => {
    const fetcher = countingFetcher();
    const { scenarios, errors, warnings } = await loadScenarios({ scenario_results: 'abcde' }, fetcher);
    assert.equal(fetcher.calls.length, 0,
      'pre-fix this issued one authenticated GitHub fetch PER CHARACTER (undefined.yaml x5)');
    assert.equal(scenarios.size, 0);
    assert.deepEqual(errors, [], 'schema validation downstream is the authoritative rejection');
    assert.deepEqual(warnings, []);
  });

  it('a non-array object scenario_results yields zero fetches', async () => {
    const fetcher = countingFetcher();
    const result = await loadScenarios({ scenario_results: { a: 1 } }, fetcher);
    assert.equal(fetcher.calls.length, 0);
    assert.equal(result.scenarios.size, 0);
  });

  it('an entry with a non-string scenario_id is skipped with a typed error, never fetched', async () => {
    const fetcher = countingFetcher();
    const { errors } = await loadScenarios(
      { scenario_results: [{ scenario_id: 42 }, { a: 1 }, ['x']] },
      fetcher
    );
    assert.equal(fetcher.calls.length, 0);
    assert.equal(errors.length, 3);
    for (const e of errors) assert.match(e, /reason: malformed_entry/);
  });

  it('run.js gate: verifyOnly() with a string scenario_results never touches the fetcher and lands the schema rejection (exit-1 class)', async () => {
    const fetcher = countingFetcher();
    const submission = structuredClone(pilot0);
    submission.scenario_results = 'abcde';

    const result = await verifyOnly(submission, {
      repoRoot: REPO_ROOT,
      provenance: stubProvenance,
      scenarioFetcher: fetcher
    });

    assert.equal(fetcher.calls.length, 0, 'the Array.isArray gate must keep a string payload away from the network');
    assert.equal(result.record.verification.status, 'rejected');
    assert.ok(
      result.record.verification.rejection_reasons.some(r => r.startsWith('schema:')),
      `expected the authoritative schema rejection; got ${JSON.stringify(result.record.verification.rejection_reasons)}`
    );
  });
});

describe('scenario definition 404 routing by enforcement.mode', () => {
  it('loadScenarios without repoPolicy routes not_found to warnings[], not errors[]', async () => {
    const fetcher = countingFetcher({ scenario: null, reason: 'not_found' });
    const { scenarios, errors, warnings } = await loadScenarios(
      { scenario_results: [{ scenario_id: 'undeclared' }] },
      fetcher
    );
    assert.equal(scenarios.size, 0);
    assert.deepEqual(errors, [], 'nothing declared, nothing to enforce — not a rejection');
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /scenario definition not found for "undeclared" — required_steps unenforced/);
  });

  it('malformed committed files (parse_error) still reject', async () => {
    const fetcher = countingFetcher({ scenario: null, reason: 'parse_error' });
    const { errors, warnings } = await loadScenarios(
      { scenario_results: [{ scenario_id: 'broken' }] },
      fetcher
    );
    assert.equal(errors.length, 1);
    assert.match(errors[0], /reason: parse_error/);
    assert.deepEqual(warnings, []);
  });

  it('end-to-end: verifyOnly() rejects when a policy-required scenario under enforcement.mode: required returns 404 (not_found)', async () => {
    const fetcher = countingFetcher({ scenario: null, reason: 'not_found' });
    const submission = structuredClone(pilot0);
    submission.run_id = 'w4-notfound-required-reject-001';

    const result = await verifyOnly(submission, {
      repoRoot: REPO_ROOT,
      provenance: stubProvenance,
      scenarioFetcher: fetcher
    });

    assert.equal(result.record.verification.status, 'rejected',
      'enforcement.mode: required must fail closed when a required_scenarios YAML 404s');
    assert.ok(
      result.record.verification.rejection_reasons.some(
        r => r.startsWith('scenario-load:') && r.includes('record-ingest-roundtrip') && r.includes('reason: not_found')
      ),
      `expected scenario-load not_found rejection; got ${JSON.stringify(result.record.verification.rejection_reasons)}`
    );
  });

  it('end-to-end: verifyOnly() accepts with verification.warnings when the repo has no repoPolicy (opt-in by absence)', async () => {
    const fetcher = countingFetcher({ scenario: null, reason: 'not_found' });
    const submission = structuredClone(pilot0);
    submission.run_id = 'w4-notfound-warning-001';
    submission.repo = 'mcp-tool-shop-org/unlisted-starter-repo';
    submission.source.run_url = 'https://github.com/mcp-tool-shop-org/unlisted-starter-repo/actions/runs/9123456789';

    const result = await verifyOnly(submission, {
      repoRoot: REPO_ROOT,
      provenance: stubProvenance,
      scenarioFetcher: fetcher
    });

    assert.equal(result.record.verification.status, 'accepted',
      `reasons: ${JSON.stringify(result.record.verification.rejection_reasons)}`);
    assert.ok(Array.isArray(result.record.verification.warnings),
      'the v1.6.0 accepted-with-warning channel must carry the not-found note');
    assert.ok(
      result.record.verification.warnings.some(w => w.includes('required_steps unenforced')),
      `warnings: ${JSON.stringify(result.record.verification.warnings)}`
    );
  });

  it('loadScenarios routes not_found to warnings[] under enforcement.mode: warn-only even for required_scenarios', async () => {
    const fetcher = countingFetcher({ scenario: null, reason: 'not_found' });
    const warnOnlyPolicy = {
      repo: 'mcp-tool-shop-org/dogfood-labs',
      policy_version: '1.0.0',
      enforcement: { mode: 'warn-only', reason: 'onboarding', review_after: '2026-12-31' },
      surfaces: { cli: { required_scenarios: ['record-ingest-roundtrip'] } }
    };
    const { errors, warnings } = await loadScenarios(structuredClone(pilot0), fetcher, {
      repoPolicy: warnOnlyPolicy
    });
    assert.deepEqual(errors, []);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /required_steps unenforced/);
  });

  it('fetches distinct scenarios concurrently with bounded concurrency while preserving deterministic submission order (b6daf3a0)', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const delays = { 'sc-1': 35, 'sc-2': 5, 'sc-3': 25, 'sc-4': 10, 'sc-5': 15 };
    const fetcher = {
      async fetchWithReason(id) {
        inFlight++;
        if (inFlight > maxInFlight) maxInFlight = inFlight;
        await new Promise((r) => setTimeout(r, delays[id] ?? 5));
        inFlight--;
        if (id === 'sc-1' || id === 'sc-3') {
          return { scenario: null, reason: 'parse_error' };
        }
        if (id === 'sc-2') {
          return { scenario: null, reason: 'not_found' };
        }
        return { scenario: { scenario_id: id, required_steps: [] }, reason: 'ok' };
      }
    };

    const { scenarios, errors, warnings } = await loadScenarios(
      {
        scenario_results: [
          { scenario_id: 'sc-1' },
          { scenario_id: 'sc-2' },
          { scenario_id: 'sc-3' },
          { scenario_id: 'sc-4' },
          { scenario_id: 'sc-5' },
          { scenario_id: 'sc-4' } // duplicate should be fetched only once
        ]
      },
      fetcher,
      { concurrency: 3 }
    );

    assert.ok(maxInFlight >= 2 && maxInFlight <= 3, `expected bounded concurrency 2..3, got ${maxInFlight}`);
    assert.deepEqual([...scenarios.keys()], ['sc-4', 'sc-5']);
    assert.equal(errors.length, 2);
    assert.match(errors[0], /"sc-1"/);
    assert.match(errors[1], /"sc-3"/);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /"sc-2"/);
  });
});
