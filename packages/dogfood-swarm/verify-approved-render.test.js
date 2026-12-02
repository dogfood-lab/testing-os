/**
 * verify-approved-render.test.js
 *
 * F-VERIFYCLI-001 — verify-approved INVERTS the offending semantic. Its
 * real offending set is drift = summary.verified + summary.regressed, and
 * it overrides thresholdExceeded + exitCode via approvalExitCode(). But it
 * reused renderVerifyFixedDelta verbatim, which computed offending for the
 * verify-fixed semantic (regressed + claimedButStillPresent). The result:
 * an operator running `swarm verify-approved` in a TTY saw a contradictory
 * report — a non-zero/EXCEEDED verdict next to "offending 0" and a "zero
 * claims failed" headline. Exit code was correct; the human-facing text
 * was self-contradictory.
 *
 * These tests pin the FULL invariant: for a verify-approved drift model
 * (verified=1 → exitCode 1 → thresholdExceeded), the rendered offending
 * count and the headline must MATCH the non-zero / EXCEEDED verdict. The
 * verify-fixed path must stay unchanged.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  renderVerifyFixedText,
  renderVerifyFixedMarkdown,
} from './lib/findings-render.js';

// A verify-approved drift model: the approved finding's anchor is gone
// (`verified` = drift), so exitCode is 1 and the threshold is exceeded.
function approvedDriftModel() {
  return {
    schema: 'verify-approved-delta/v1',
    verb: 'verify-approved',
    runId: 'r1',
    waveNumber: 9,
    checkedAt: '2026-06-29T00:00:00.000Z',
    summary: { total: 1, verified: 1, regressed: 0, claimedButStillPresent: 0, unverifiable: 0 },
    threshold: 0,
    thresholdExceeded: true,
    exitCode: 1,
    findings: [{
      finding_id: 'F-DRIFT', fingerprint: 'fpD', classification: 'verified',
      file: 'src/a.js', line: 42, symbol: 'gonePhantom', severity: 'HIGH',
      description: 'leak', evidence: 'anchor /\\bgonePhantom\\b/ no longer present',
    }],
  };
}

describe('verify-approved render — offending semantic is verb-aware (F-VERIFYCLI-001)', () => {
  it('text: drift verdict (exit 1 / EXCEEDED) is not contradicted by offending 0', () => {
    const out = renderVerifyFixedText(approvedDriftModel());

    // The non-zero verdict must be present.
    assert.match(out, /EXCEEDED/, 'EXCEEDED verdict must appear');

    // The threshold line must report the offending DRIFT count (1), not 0.
    const thresholdLine = out.split('\n').find((l) => /^Threshold:/.test(l));
    assert.ok(thresholdLine, 'a Threshold: line must be rendered');
    assert.match(thresholdLine, /offending[^:]*:\s*1\b/, `offending count must be 1, got: ${thresholdLine}`);

    // The headline must NOT claim everything verified / zero failures.
    assert.doesNotMatch(out, /All 1 fix claim\(s\) verified/);
    assert.doesNotMatch(out, /VERDICT:\s*All\b/);
    // It must reflect the drift count.
    assert.match(out, /VERDICT:.*\b1\b/);
  });

  it('markdown: drift verdict (EXCEEDED) is not contradicted by offending 0', () => {
    const out = renderVerifyFixedMarkdown(approvedDriftModel());
    assert.match(out, /EXCEEDED/, 'EXCEEDED verdict must appear');
    const thresholdLine = out.split('\n').find((l) => /\*\*Threshold:\*\*/.test(l));
    assert.ok(thresholdLine, 'a Threshold line must be rendered');
    assert.match(thresholdLine, /offending[^:]*:\s*1\b/, `offending count must be 1, got: ${thresholdLine}`);
    assert.doesNotMatch(out, /All 1 fix claim\(s\) verified/);
  });
});

describe('verify-fixed render — offending semantic unchanged (regression guard)', () => {
  // verify-fixed: regressed + claimedButStillPresent IS the offending set;
  // `verified` is the boring success case and must NOT count as offending.
  function fixedModel() {
    return {
      schema: 'verify-fixed-delta/v1',
      verb: 'verify-fixed',
      runId: 'r1', waveNumber: 5, checkedAt: '2026-06-29T00:00:00.000Z',
      summary: { total: 3, verified: 1, regressed: 1, claimedButStillPresent: 1, unverifiable: 0 },
      threshold: 0, thresholdExceeded: true, exitCode: 1,
      findings: [
        { finding_id: 'F-A', classification: 'regressed', file: 'src/a.js', line: 1,
          symbol: 's', severity: 'HIGH', description: 'd', evidence: 'e' },
        { finding_id: 'F-B', classification: 'claimed-but-still-present', file: 'src/b.js', line: 2,
          symbol: 's', severity: 'HIGH', description: 'd', evidence: 'e' },
        { finding_id: 'F-C', classification: 'verified', file: 'src/c.js', line: 3,
          symbol: 's', severity: 'LOW', description: 'd', evidence: 'e' },
      ],
    };
  }

  it('text: offending count is regressed + claimed (2), not verified', () => {
    const out = renderVerifyFixedText(fixedModel());
    const thresholdLine = out.split('\n').find((l) => /^Threshold:/.test(l));
    assert.match(thresholdLine, /offending[^:]*:\s*2\b/, `offending count must be 2, got: ${thresholdLine}`);
    assert.match(out, /2 fix claim\(s\) failed verification/);
  });

  it('markdown: offending count is regressed + claimed (2)', () => {
    const out = renderVerifyFixedMarkdown(fixedModel());
    const thresholdLine = out.split('\n').find((l) => /\*\*Threshold:\*\*/.test(l));
    assert.match(thresholdLine, /offending[^:]*:\s*2\b/, `offending count must be 2, got: ${thresholdLine}`);
  });
});

// ──────────────────────────────────────────────────────────────
// F-1c7e76b1 — shared verify-* delta renderers parameterize copy by model.verb
// ──────────────────────────────────────────────────────────────

/** @pins F-1c7e76b1 */
describe('F-1c7e76b1 — renderVerifyFixedMarkdown/Text & headline parameterize by model.verb', () => {
  function emptyModel(verb) {
    return {
      schema: `${verb}-delta/v1`,
      verb,
      runId: 'r-verb',
      waveNumber: 3,
      checkedAt: '2026-06-29T00:00:00.000Z',
      summary: { total: 0, verified: 0, regressed: 0, claimedButStillPresent: 0, unverifiable: 0 },
      threshold: 0,
      thresholdExceeded: false,
      exitCode: 0,
      findings: [],
    };
  }

  function singleFindingModel(verb, { classification = 'claimed-but-still-present', exitCode = 1, summaryOverride } = {}) {
    const summary = summaryOverride ?? {
      total: 1,
      verified: classification === 'verified' ? 1 : 0,
      regressed: classification === 'regressed' ? 1 : 0,
      claimedButStillPresent: classification === 'claimed-but-still-present' ? 1 : 0,
      unverifiable: classification === 'unverifiable' ? 1 : 0,
    };
    return {
      schema: `${verb}-delta/v1`,
      verb,
      runId: 'r-verb',
      waveNumber: 4,
      checkedAt: '2026-06-29T00:00:00.000Z',
      summary,
      threshold: 0,
      thresholdExceeded: exitCode === 1,
      exitCode,
      findings: [{
        finding_id: 'F-11111111',
        fingerprint: 'fp-1',
        classification,
        file: 'src/a.js',
        line: 10,
        symbol: 'targetFn',
        severity: 'HIGH',
        description: 'bug',
        evidence: 'checked src/a.js:10',
      }],
    };
  }

  it('verify-recurring uses Verify-Recurring Delta title, recurring summary/empty text, and recurring headlines', () => {
    const emptyMd = renderVerifyFixedMarkdown(emptyModel('verify-recurring'));
    assert.match(emptyMd, /^# Verify-Recurring Delta — r-verb wave 3/m);
    assert.match(emptyMd, /\*\*No recurring findings to verify\*\*/);
    assert.match(emptyMd, /\*\*Summary:\*\* 0 recurring findings/);
    assert.match(emptyMd, /_No recurring findings to verify\._/);
    assert.doesNotMatch(emptyMd, /Verify-Fixed Delta|fixed findings|status=`fixed`/);

    const emptyTxt = renderVerifyFixedText(emptyModel('verify-recurring'));
    assert.match(emptyTxt, /^Verify-Recurring Delta — r-verb wave 3/m);
    assert.match(emptyTxt, /VERDICT: No recurring findings to verify/);
    assert.match(emptyTxt, /No recurring findings to verify\./);

    const failTxt = renderVerifyFixedText(singleFindingModel('verify-recurring'));
    assert.match(failTxt, /1 recurring fix claim\(s\) failed verification/);

    const okTxt = renderVerifyFixedText(singleFindingModel('verify-recurring', { classification: 'verified', exitCode: 0 }));
    assert.match(okTxt, /All 1 recurring fix claim\(s\) verified/);

    const brokenTxt = renderVerifyFixedText(singleFindingModel('verify-recurring', { classification: 'unverifiable', exitCode: 2 }));
    assert.match(brokenTxt, /every recurring finding is unverifiable; human review required/);
  });

  it('verify-unverified uses Verify-Unverified Delta title, status=unverified empty text, and unverified finding(s) headlines', () => {
    const emptyMd = renderVerifyFixedMarkdown(emptyModel('verify-unverified'));
    assert.match(emptyMd, /^# Verify-Unverified Delta — r-verb wave 3/m);
    assert.match(emptyMd, /\*\*No unverified findings to verify\*\*/);
    assert.match(emptyMd, /\*\*Summary:\*\* 0 unverified findings/);
    assert.match(emptyMd, /_No findings with status=`unverified` to verify\._/);

    const emptyTxt = renderVerifyFixedText(emptyModel('verify-unverified'));
    assert.match(emptyTxt, /^Verify-Unverified Delta — r-verb wave 3/m);
    assert.match(emptyTxt, /VERDICT: No unverified findings to verify/);
    assert.match(emptyTxt, /No findings with status=unverified to verify\./);

    const failTxt = renderVerifyFixedText(singleFindingModel('verify-unverified'));
    assert.match(failTxt, /1 unverified finding\(s\) failed verification/);

    const okTxt = renderVerifyFixedText(singleFindingModel('verify-unverified', { classification: 'verified', exitCode: 0 }));
    assert.match(okTxt, /All 1 unverified finding\(s\) verified/);

    const brokenTxt = renderVerifyFixedText(singleFindingModel('verify-unverified', { classification: 'unverifiable', exitCode: 2 }));
    assert.match(brokenTxt, /every unverified finding is unverifiable; human review required/);
  });

  it('verify-approved uses Verify-Approved Delta title, approved empty text, and keeps non-empty drift headline unchanged', () => {
    const emptyMd = renderVerifyFixedMarkdown(emptyModel('verify-approved'));
    assert.match(emptyMd, /^# Verify-Approved Delta — r-verb wave 3/m);
    assert.match(emptyMd, /\*\*No approved findings to verify\*\*/);
    assert.match(emptyMd, /\*\*Summary:\*\* 0 approved findings/);
    assert.match(emptyMd, /_No findings with status=`approved` to verify\._/);

    const emptyTxt = renderVerifyFixedText(emptyModel('verify-approved'));
    assert.match(emptyTxt, /^Verify-Approved Delta — r-verb wave 3/m);
    assert.match(emptyTxt, /VERDICT: No approved findings to verify/);
    assert.match(emptyTxt, /No findings with status=approved to verify\./);

    const driftTxt = renderVerifyFixedText(approvedDriftModel());
    assert.match(driftTxt, /^Verify-Approved Delta — r1 wave 9/m);
    assert.match(driftTxt, /VERDICT: 1 approval anchor\(s\) drifted \(threshold 0\)/);
  });

  it('PRECISION GUARD: verify-fixed and legacy v1 (absent verb) preserve all existing verify-fixed strings', () => {
    const legacyEmpty = emptyModel('verify-fixed');
    delete legacyEmpty.verb;
    const md = renderVerifyFixedMarkdown(legacyEmpty);
    assert.match(md, /^# Verify-Fixed Delta — r-verb wave 3/m);
    assert.match(md, /\*\*No fixed findings to verify\*\*/);
    assert.match(md, /\*\*Summary:\*\* 0 fixed findings/);
    assert.match(md, /_No findings with status=`fixed` to verify\._/);

    const txt = renderVerifyFixedText(legacyEmpty);
    assert.match(txt, /^Verify-Fixed Delta — r-verb wave 3/m);
    assert.match(txt, /VERDICT: No fixed findings to verify/);
    assert.match(txt, /No findings with status=fixed to verify\./);
  });
});
