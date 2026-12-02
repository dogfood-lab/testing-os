import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseToml } from './toml.js';

describe('the TOML reader Cargo manifests are read with', () => {
  it('reads tables, arrays of tables, dotted and quoted keys, inline tables and every kind of string', () => {
    const doc = parseToml([
      '[package]',
      'name = "forge" # the crate',
      "description = '''",
      'two "lines"',
      "'''",
      'version.workspace = true',
      '',
      '[dependencies]',
      'engine = { path = "../engine", package = "forge-engine", features = ["a", "b"] }',
      "[target.'cfg(windows)'.dependencies]",
      'winapi = "0.3"',
      '[[bin]]',
      'name = "one"',
      '[[bin]]',
      'name = "two"',
      'path = "src/two.rs"',
      '[workspace]',
      'members = [',
      '  "crates/*", # every crate',
      '  "apps/cli",',
      ']',
    ].join('\n'));
    assert.deepEqual(doc, {
      package: { name: 'forge', description: 'two "lines"\n', version: { workspace: 'true' } },
      dependencies: { engine: { path: '../engine', package: 'forge-engine', features: ['a', 'b'] } },
      target: { 'cfg(windows)': { dependencies: { winapi: '0.3' } } },
      bin: [{ name: 'one' }, { name: 'two', path: 'src/two.rs' }],
      workspace: { members: ['crates/*', 'apps/cli'] },
    });
  });

  it('keeps what a document declared before the line it cannot read', () => {
    assert.deepEqual(parseToml('[package]\nname = "kept"\nthis is not toml\nversion = "1"\n'), { package: { name: 'kept' } });
  });

  /** @pins F-3efa7300 */
  it('blocks __proto__, constructor, and prototype keys without polluting Object.prototype', () => {
    for (const payload of [
      '[__proto__]\npolluted = "yes"\n',
      '[[__proto__]]\npolluted = "yes"\n',
      '[constructor.prototype]\npolluted = "yes"\n',
      '[package]\n__proto__.polluted = "yes"\n',
      '[package]\nmeta = { __proto__ = { polluted = "yes" } }\n',
    ]) {
      parseToml(payload);
      assert.equal(({}).polluted, undefined, payload);
      assert.equal(Object.hasOwn(Object.prototype, 'polluted'), false, payload);
    }
    const safe = parseToml('[toString]\nname = "still-parsed"\n');
    assert.deepEqual(safe.toString, { name: 'still-parsed' });
  });
});
