import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { escapeCmdExeArg } from '../packages/dogfood-swarm/lib/win-cmd.js';
import { canonicalize } from '../packages/ingest/lib/integrity.js';
import { isUnsafeSegment } from '../packages/ingest/lib/unsafe-segment.js';

function shuffleKeys(value, reverse = false) {
  if (Array.isArray(value)) return value.map((item) => shuffleKeys(item, reverse));
  if (value !== null && typeof value === 'object') {
    const keys = Object.keys(value);
    if (reverse) keys.reverse();
    const out = Object.create(null);
    for (const k of keys) out[k] = shuffleKeys(value[k], reverse);
    return out;
  }
  return value;
}

describe('property-based fuzzing', () => {
  it('escapeCmdExeArg always emits a non-empty string with escaped % and !', () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        const escaped = escapeCmdExeArg(input);
        assert.equal(typeof escaped, 'string');
        assert.ok(escaped.length > 0, 'escaped arg must never be empty');
        // Every % and ! must be preceded by ^ outside quotes
        assert.doesNotMatch(escaped, /(?<!\^)[%!]/);
      }),
      { numRuns: 200 },
    );
  });

  it('canonicalize is invariant under object key ordering and produces valid JSON', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        const normalized = JSON.parse(JSON.stringify(value));
        const a = canonicalize(normalized);
        const b = canonicalize(shuffleKeys(normalized, true));
        assert.equal(a, b);
        assert.equal(typeof JSON.parse(a), typeof normalized);
      }),
      { numRuns: 200 },
    );
  });

  it('isUnsafeSegment rejects traversal substrings and path separators while admitting clean segments', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (left, right) => {
        assert.equal(isUnsafeSegment(`${left}..${right}`), true);
        assert.equal(isUnsafeSegment(`${left}/${right}`), true);
        assert.equal(isUnsafeSegment(`${left}\\${right}`), true);
      }),
      { numRuns: 200 },
    );

    const safeSegmentArb = fc.stringMatching(/^[A-Za-z0-9_-]{1,32}$/);
    fc.assert(
      fc.property(safeSegmentArb, (seg) => {
        assert.equal(isUnsafeSegment(seg), false);
      }),
      { numRuns: 200 },
    );
  });
});
