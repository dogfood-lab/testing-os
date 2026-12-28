import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  atomicWriteFileSync,
  renameWithRetry,
  UNSAFE_SEGMENT,
  isUnsafeSegment,
  logStage,
  shouldEmitHuman,
  formatHumanBanner,
} from './index.js';
import { __testSleepSync } from './rename-with-retry.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe('@dogfood-lab/shared leaf package', () => {
  it('declares zero runtime dependencies', () => {
    const pkg = JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf8'));
    assert.deepEqual(Object.keys(pkg.dependencies ?? {}), []);
  });

  it('atomicWriteFileSync writes file contents cleanly', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'shared-atomic-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const dest = join(dir, 'out.txt');
    const returned = atomicWriteFileSync(dest, 'hello shared\n');
    assert.equal(returned, dest);
    assert.equal(readFileSync(dest, 'utf8'), 'hello shared\n');
  });

  it('renameWithRetry renames a temp file to destination and tolerates NaN sleepSync', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'shared-rename-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const src = join(dir, 'a.tmp');
    const dst = join(dir, 'b.txt');
    writeFileSync(src, 'payload');
    renameWithRetry(src, dst);
    assert.equal(existsSync(src), false);
    assert.equal(readFileSync(dst, 'utf8'), 'payload');
    assert.doesNotThrow(() => __testSleepSync(NaN));
    assert.doesNotThrow(() => __testSleepSync(0));
  });

  it('isUnsafeSegment rejects traversal, lone dot, and separators while allowing dotted names', () => {
    assert.ok(UNSAFE_SEGMENT instanceof RegExp);
    assert.equal(isUnsafeSegment('..'), true);
    assert.equal(isUnsafeSegment('.'), true);
    assert.equal(isUnsafeSegment('a/b'), true);
    assert.equal(isUnsafeSegment('a\\b'), true);
    assert.equal(isUnsafeSegment('next.js'), false);
    assert.equal(isUnsafeSegment('dogfood-lab'), false);
  });

  describe('logStage', () => {
    const origError = console.error;
    const origEnv = process.env.DOGFOOD_LOG_HUMAN;

    afterEach(() => {
      console.error = origError;
      if (origEnv === undefined) delete process.env.DOGFOOD_LOG_HUMAN;
      else process.env.DOGFOOD_LOG_HUMAN = origEnv;
    });

    it('emits structured NDJSON on stderr and respects DOGFOOD_LOG_HUMAN', () => {
      process.env.DOGFOOD_LOG_HUMAN = '0';
      assert.equal(shouldEmitHuman(), false);
      const lines = [];
      console.error = (line) => lines.push(line);
      logStage('test_stage', { component: 'shared', run_id: 'r-1' });
      assert.equal(lines.length, 1);
      const parsed = JSON.parse(lines[0]);
      assert.equal(parsed.component, 'shared');
      assert.equal(parsed.stage, 'test_stage');
      assert.equal(parsed.run_id, 'r-1');
      assert.match(formatHumanBanner(parsed), /^\[shared:test_stage\] run=r-1$/);
    });
  });
});
