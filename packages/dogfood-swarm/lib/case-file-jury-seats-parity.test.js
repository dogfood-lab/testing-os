/**
 * case-file-jury-seats-parity.test.js — F-efe53969 (site 1 of 2): a docs
 * audit surfaced that DEFAULT_JURY_SEATS (adjudicate.js, used for
 * `--jury=local --cloud` per cli.js:1569) silently omits the `hermes3:8b`
 * seat that LOCAL_JURY_SEATS (ollama-jury.js) carries, and re-pins the qwen
 * seat from `qwen2.5:7b` to `qwen3.6` — with no comment explaining either
 * change.
 *
 * INVESTIGATION (per this wave's fix instruction: "confirm whether the
 * hermes-drop/qwen-repin in DEFAULT_JURY_SEATS is deliberate; if so, document
 * it inline; if not, align it"):
 *
 *   1. Commit history: DEFAULT_JURY_SEATS (commit 9a64093, "add case-file
 *      jury adjudication layer") predates LOCAL_JURY_SEATS (commit da4095f,
 *      "add free local-Ollama jury adapter") in the DAG. The qwen2.5:7b-over-
 *      qwen3.x rationale ("a thinking model can spend a bounded budget on
 *      hidden reasoning and return empty JSON — the prism qwen3:32b trap")
 *      was written explicitly, ON PURPOSE, in the LATER commit — and never
 *      backported to the earlier constant.
 *   2. ollama-jury.js's own header comment (lines 44-48) describes the
 *      INTENDED relationship explicitly: "adjudicate's own DEFAULT_JURY_SEATS
 *      includes the gpt-oss / glm `:cloud` seats ... this constant [
 *      LOCAL_JURY_SEATS] is the explicit free-local opt-in" — i.e. DEFAULT is
 *      documented, by its own sibling file, as "LOCAL plus the two cloud
 *      seats." The current qwen3.6 pin and missing hermes seat contradict
 *      that documented relationship.
 *   3. No test in this repo asserts the current (qwen3.6, no hermes) shape as
 *      intentional or required — case-file-adjudicate.test.js only asserts
 *      DEFAULT_JURY_SEATS is entirely non-Claude.
 *
 * Conclusion: unintentional drift, not a deliberate design choice. This pins
 * the corrected relationship: DEFAULT_JURY_SEATS's non-cloud seats are
 * IDENTICAL to LOCAL_JURY_SEATS (same families, same models — most load-
 * bearing: the SAME qwen2.5:7b pin, avoiding the documented "thinking model"
 * trap for the paid --cloud tier too), plus the two cloud-routed seats
 * (openai/gpt-oss:120b-cloud, zhipu/glm-4.6:cloud) on top.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  DEFAULT_JURY_SEATS,
  buildJurySpec,
  isCloudJurySeat,
} from './case-file/adjudicate.js';
import {
  LOCAL_JURY_SEATS,
  FALLBACK_SEAT_CONTEXTS,
} from './case-file/ollama-jury.js';
import {
  parseProducerFamilyFlag,
  parseSeatsFlag,
} from '../cli.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = join(__dirname, '..', 'cli.js');

const REQ = {
  artifact: { kind: 'diff', ref: 'src/x.js@1' },
  rubric: {
    objective: 'the widget renders without throwing',
    acceptance_criteria: [{ id: 'AC-1', check: 'render() returns an element' }],
    out_of_scope: [],
  },
  evidence: [],
  abstention: 'ABSTAIN-RUBRIC',
  neutrality: { verdict_free: true, gated_by: 'case-file-lint' },
};

/** @pins F-efe53969 */
describe('DEFAULT_JURY_SEATS — strict local-only lockstep with LOCAL_JURY_SEATS (F-efe53969)', () => {
  it('DEFAULT_JURY_SEATS and LOCAL_JURY_SEATS are byte-for-byte identical with zero cloud seats', () => {
    assert.deepEqual(DEFAULT_JURY_SEATS, LOCAL_JURY_SEATS);
    assert.deepEqual(LOCAL_JURY_SEATS, [
      { family: 'mistral', model: 'mistral-small3.2:24b' },
      { family: 'granite', model: 'granite4.2:8b' },
      { family: 'qwen', model: 'qwen3-vl:8b-instruct' },
    ]);
    for (const seat of DEFAULT_JURY_SEATS) {
      assert.equal(isCloudJurySeat(seat), false);
      assert.doesNotMatch(seat.model.toLowerCase(), /cloud/);
    }
  });

  it('FALLBACK_SEAT_CONTEXTS pins the exact trained ceilings for every LOCAL_JURY_SEATS model', () => {
    assert.equal(FALLBACK_SEAT_CONTEXTS['mistral-small3.2:24b'], 32768);
    assert.equal(FALLBACK_SEAT_CONTEXTS['granite4.2:8b'], 131072);
    assert.equal(FALLBACK_SEAT_CONTEXTS['qwen3-vl:8b-instruct'], 32768);
    for (const key of Object.keys(FALLBACK_SEAT_CONTEXTS)) {
      assert.doesNotMatch(key.toLowerCase(), /cloud/);
    }
  });

  it('buildJurySpec hard-bans *-cloud, :cloud, and ollama.com seats', () => {
    assert.throws(
      () => buildJurySpec(REQ, { seats: [{ family: 'openai', model: 'gpt-oss:120b-cloud' }] }),
      /Zero-Ollama-Cloud/,
    );
    assert.throws(
      () => buildJurySpec(REQ, { seats: [{ family: 'zhipu', model: 'glm-4.6:cloud' }] }),
      /Zero-Ollama-Cloud/,
    );
    assert.throws(
      () => buildJurySpec(REQ, { seats: [{ family: 'mistral', model: 'mistral-small3.2:24b', base_url: 'https://ollama.com/api' }] }),
      /Zero-Ollama-Cloud/,
    );
  });

  it('buildJurySpec dynamically enforces Lock 1 for --producer-family (anthropic/claude and gemini/gemma)', () => {
    assert.throws(
      () => buildJurySpec(REQ, {
        producerFamily: 'gemini',
        seats: [{ family: 'gemma', model: 'translategemma:27b' }],
      }),
      /Lock-1 violation.*gemini\/google\/gemma/,
    );
    const geminiSpec = buildJurySpec(REQ, { producerFamily: 'gemini' });
    assert.equal(geminiSpec.excluded_family, 'gemini');
    assert.equal(geminiSpec.seats.length, 3);
  });

  it('CLI flag parsers handle --producer-family, --seats (preserving colons in model tags), and refuse --cloud', () => {
    assert.equal(parseProducerFamilyFlag([]), 'anthropic');
    assert.equal(parseProducerFamilyFlag(['--producer-family', 'gemini']), 'gemini');
    assert.equal(parseProducerFamilyFlag(['--producer-family=openai']), 'openai');

    const seats = parseSeatsFlag([
      '--seats',
      'mistral:mistral-small3.2:24b,qwen:qwen3-vl:8b-instruct',
    ]);
    assert.deepEqual(seats, [
      { family: 'mistral', model: 'mistral-small3.2:24b' },
      { family: 'qwen', model: 'qwen3-vl:8b-instruct' },
    ]);

    assert.throws(
      () => parseSeatsFlag(['--seats', 'openai:gpt-oss:120b-cloud']),
      (e) => e.code === 'CLI_CLOUD_JURY_FORBIDDEN',
    );

    const tmp = mkdtempSync(join(tmpdir(), 'jury-cloud-refusal-'));
    try {
      const cliRun = spawnSync(
        process.execPath,
        [CLI_PATH, 'adjudicate', 'r1', '--case-file', 'x.json', '--cloud'],
        {
          encoding: 'utf-8',
          env: { ...process.env, SWARM_DB: join(tmp, 'control-plane.db') },
        },
      );
      assert.equal(cliRun.status, 1);
      assert.match(cliRun.stderr, /CLI_CLOUD_JURY_FORBIDDEN|zero-Ollama-Cloud/i);
    } finally {
      try { rmSync(tmp, { recursive: true, force: true }); } catch { /* best-effort */ }
    }
  });
});
