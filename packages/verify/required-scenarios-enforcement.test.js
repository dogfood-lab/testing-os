/**
 * required-scenarios-enforcement.test.js
 *
 * Verifies per-surface `required_scenarios` and `enforcement.mode` evaluation
 * inside `validatePolicy` (`@dogfood-lab/verify`):
 *   - `enforcement.mode === 'required'` (or omitted on a repoPolicy) rejects
 *     submissions omitting a required scenario for any submitted surface.
 *   - Multi-surface policies only enforce `required_scenarios` for surfaces
 *     actually present in `submission.scenario_results`.
 *   - `enforcement.mode === 'warn-only'` emits a warning instead of rejecting.
 *   - `enforcement.mode === 'exempt'` skips repo surface policy gates while
 *     keeping global rules (`attested-if-human`, `blocked-needs-reason`) intact.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';

import { validatePolicy } from './validators/policy.js';
import { verify } from './index.js';
import { stubProvenance } from './validators/provenance.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = resolve(__dirname, 'fixtures');
const POLICIES = resolve(__dirname, '../../policies');

let pilot0;
let globalPolicy;

before(() => {
  pilot0 = JSON.parse(readFileSync(resolve(FIXTURES, 'pilot-0-submission.json'), 'utf-8'));
  globalPolicy = yaml.load(readFileSync(resolve(POLICIES, 'global-policy.yaml'), 'utf-8'), {
    schema: yaml.CORE_SCHEMA,
  });
});

describe('required_scenarios and enforcement.mode in validatePolicy', () => {
  it('rejects under enforcement.mode: required when a submitted surface omits a required scenario', () => {
    const repoPolicy = {
      repo: 'mcp-tool-shop-org/dogfood-labs',
      policy_version: '1.0.0',
      enforcement: { mode: 'required' },
      surfaces: {
        cli: {
          required_scenarios: ['record-ingest-roundtrip', 'cli-help-smoke'],
        },
      },
    };
    const res = validatePolicy(structuredClone(pilot0), { globalPolicy, repoPolicy });
    assert.equal(res.valid, false);
    assert.ok(
      res.errors.some((e) => e.includes('surface[cli]') && e.includes('cli-help-smoke')),
      `expected missing required scenario error, got: ${JSON.stringify(res.errors)}`
    );
  });

  it('defaults omitted enforcement.mode on a repoPolicy to required', () => {
    const repoPolicy = {
      repo: 'mcp-tool-shop-org/dogfood-labs',
      policy_version: '1.0.0',
      surfaces: {
        cli: {
          required_scenarios: ['must-run'],
        },
      },
    };
    const res = validatePolicy(structuredClone(pilot0), { globalPolicy, repoPolicy });
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('must-run')));
  });

  it('does not reject for required_scenarios on unsubmitted surfaces of a multi-surface policy', () => {
    const repoPolicy = {
      repo: 'mcp-tool-shop-org/dogfood-labs',
      policy_version: '1.0.0',
      enforcement: { mode: 'required' },
      surfaces: {
        cli: {
          required_scenarios: ['record-ingest-roundtrip'],
        },
        'npm-package': {
          required_scenarios: ['install-and-run'],
        },
      },
    };
    const res = validatePolicy(structuredClone(pilot0), { globalPolicy, repoPolicy });
    assert.equal(res.valid, true, `unexpected errors: ${JSON.stringify(res.errors)}`);
  });

  it('routes missing required_scenarios to warnings[] under enforcement.mode: warn-only', async () => {
    const repoPolicy = {
      repo: 'mcp-tool-shop-org/dogfood-labs',
      policy_version: '1.0.0',
      enforcement: {
        mode: 'warn-only',
        reason: 'newly onboarded',
        review_after: '2026-12-31',
      },
      surfaces: {
        cli: {
          required_scenarios: ['not-yet-wired'],
        },
      },
    };
    const res = validatePolicy(structuredClone(pilot0), { globalPolicy, repoPolicy });
    assert.equal(res.valid, true, `warn-only must not reject: ${JSON.stringify(res.errors)}`);
    assert.ok(
      res.warnings.some((w) => w.includes('not-yet-wired')),
      `expected warning naming missing required scenario, got: ${JSON.stringify(res.warnings)}`
    );

    const record = await verify(structuredClone(pilot0), {
      globalPolicy,
      repoPolicy,
      provenance: stubProvenance,
      policyVersion: '1.0.0',
    });
    assert.equal(record.verification.status, 'accepted');
    assert.ok(record.verification.warnings?.some((w) => w.includes('not-yet-wired')));
  });

  it('skips repo surface requirements under enforcement.mode: exempt while still enforcing global rules', () => {
    const repoPolicy = {
      repo: 'mcp-tool-shop-org/dogfood-labs',
      policy_version: '1.0.0',
      enforcement: {
        mode: 'exempt',
        reason: 'archived surface',
        review_after: '2026-12-31',
      },
      surfaces: {
        cli: {
          required_scenarios: ['archived-scenario'],
          execution_mode_policy: { allowed: ['human'] },
        },
      },
    };
    const okRes = validatePolicy(structuredClone(pilot0), { globalPolicy, repoPolicy });
    assert.equal(okRes.valid, true, `exempt must skip repo surface gates: ${JSON.stringify(okRes.errors)}`);

    const unattestedHuman = structuredClone(pilot0);
    unattestedHuman.scenario_results[0].execution_mode = 'human';
    const globalRes = validatePolicy(unattestedHuman, { globalPolicy, repoPolicy });
    assert.equal(globalRes.valid, false, 'exempt repoPolicy must never disable non-overridable global rules');
    assert.ok(globalRes.errors.some((e) => e.includes('attested-if-human')));
  });
});
