import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { statSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { generatePortfolio, computeFreshnessDays, parsePolicy, loadPolicies } from './generate.js';

const REPORT_PATH = resolve(import.meta.dirname, '..', '..', 'reports', 'dogfood-portfolio.json');

const freshDate = new Date(Date.now() - 2 * 86400000).toISOString(); // 2 days ago
const staleDate = new Date(Date.now() - 60 * 86400000).toISOString(); // 60 days ago

const sampleIndex = {
  'mcp-tool-shop-org/shipcheck': {
    cli: {
      run_id: 'shipcheck-1-1',
      verified: 'pass',
      verification_status: 'accepted',
      finished_at: freshDate,
      path: 'records/mcp-tool-shop-org/shipcheck/run-shipcheck-1-1.json',
    },
  },
  'mcp-tool-shop-org/glyphstudio': {
    desktop: {
      run_id: 'glyphstudio-1-1',
      verified: 'pass',
      verification_status: 'accepted',
      finished_at: staleDate,
      path: 'records/mcp-tool-shop-org/glyphstudio/run-glyphstudio-1-1.json',
    },
  },
};

const samplePolicies = {
  'mcp-tool-shop-org/shipcheck': {
    enforcement: { mode: 'required', reason: null, review_after: null },
    surfaces: {
      cli: { scenario: 'self-gate-real-repo', max_age_days: 14, warn_age_days: 7 },
    },
  },
  'mcp-tool-shop-org/glyphstudio': {
    enforcement: { mode: 'required', reason: null, review_after: null },
    surfaces: {
      desktop: { scenario: 'export-roundtrip-16x16', max_age_days: 30, warn_age_days: 14 },
    },
  },
  'mcp-tool-shop-org/missing-repo': {
    enforcement: { mode: 'warn-only', reason: 'new repo', review_after: null },
    surfaces: {
      cli: { scenario: 'test-scenario', max_age_days: 30, warn_age_days: 14 },
    },
  },
};

describe('computeFreshnessDays', () => {
  it('returns 0 for now', () => {
    assert.equal(computeFreshnessDays(new Date().toISOString()), 0);
  });

  it('returns correct days for past date', () => {
    const threeDaysAgo = new Date(Date.now() - 3 * 86400000).toISOString();
    assert.equal(computeFreshnessDays(threeDaysAgo), 3);
  });
});

describe('generatePortfolio', () => {
  it('produces correct coverage counts', () => {
    const result = generatePortfolio(sampleIndex, samplePolicies);
    assert.equal(result.coverage.total_repos, 2);
    assert.equal(result.coverage.surfaces_covered, 2); // cli + desktop
    assert.equal(result.coverage.surfaces_total, 8);
  });

  it('includes all repos from index', () => {
    const result = generatePortfolio(sampleIndex, samplePolicies);
    const repos = result.repos.map(r => r.repo);
    assert.ok(repos.includes('mcp-tool-shop-org/shipcheck'));
    assert.ok(repos.includes('mcp-tool-shop-org/glyphstudio'));
  });

  it('populates entry fields correctly', () => {
    const result = generatePortfolio(sampleIndex, samplePolicies);
    const shipcheck = result.repos.find(r => r.repo.includes('shipcheck'));
    assert.equal(shipcheck.surface, 'cli');
    assert.equal(shipcheck.verified, 'pass');
    assert.equal(shipcheck.enforcement, 'required');
    assert.equal(shipcheck.scenario, 'self-gate-real-repo');
    assert.equal(shipcheck.run_id, 'shipcheck-1-1');
    assert.ok(shipcheck.freshness_days <= 2);
  });

  it('detects stale repos', () => {
    const result = generatePortfolio(sampleIndex, samplePolicies);
    assert.equal(result.stale.length, 1);
    assert.equal(result.stale[0].repo, 'mcp-tool-shop-org/glyphstudio');
    assert.ok(result.stale[0].freshness_days >= 59);
  });

  it('detects missing repos (policy but no index entry)', () => {
    const result = generatePortfolio(sampleIndex, samplePolicies);
    assert.equal(result.missing.length, 1);
    assert.equal(result.missing[0].repo, 'mcp-tool-shop-org/missing-repo');
    assert.equal(result.missing[0].surface, 'cli');
    assert.equal(result.missing[0].enforcement, 'warn-only');
  });

  it('handles empty index', () => {
    const result = generatePortfolio({}, samplePolicies);
    assert.equal(result.coverage.total_repos, 0);
    assert.equal(result.missing.length, 3); // all 3 surfaces from policies
  });

  it('handles empty policies', () => {
    const result = generatePortfolio(sampleIndex, {});
    assert.equal(result.coverage.total_repos, 2);
    assert.equal(result.stale.length, 1); // glyphstudio at 60d > default 30d
    assert.equal(result.missing.length, 0);
  });

  it('defaults enforcement to required when no policy', () => {
    const result = generatePortfolio(sampleIndex, {});
    const shipcheck = result.repos.find(r => r.repo.includes('shipcheck'));
    assert.equal(shipcheck.enforcement, 'required');
  });

  it('includes generatedAt timestamp', () => {
    const result = generatePortfolio(sampleIndex, samplePolicies);
    assert.ok(result.generatedAt);
    assert.ok(new Date(result.generatedAt).getTime() > 0);
  });
});

// F-882513-001 — surface required_scenarios must capture ALL list items, not just the first
describe('parsePolicy required_scenarios (F-882513-001)', () => {
  it('captures all required_scenarios entries (>1) for a surface', () => {
    const yaml = [
      'repo: org/example',
      'enforcement:',
      '  mode: required',
      'surfaces:',
      '  cli:',
      '    required_scenarios:',
      '      - scenario_a',
      '      - scenario_b',
      '      - scenario_c',
      '    freshness:',
      '      max_age_days: 14',
      '      warn_age_days: 7',
      ''
    ].join('\n');

    const policy = parsePolicy(yaml);
    const scenarios = policy.surfaces.cli.scenarios;
    assert.ok(Array.isArray(scenarios), 'surface.scenarios should be an array');
    assert.deepEqual(scenarios, ['scenario_a', 'scenario_b', 'scenario_c']);
  });

  it('still captures a single required_scenarios entry as one-item array', () => {
    const yaml = [
      'repo: org/example',
      'enforcement:',
      '  mode: required',
      'surfaces:',
      '  cli:',
      '    required_scenarios:',
      '      - only_scenario',
      '    freshness:',
      '      max_age_days: 14',
      '      warn_age_days: 7',
      ''
    ].join('\n');

    const policy = parsePolicy(yaml);
    assert.deepEqual(policy.surfaces.cli.scenarios, ['only_scenario']);
  });

  it('preserves backward-compat scenario field as the first item', () => {
    const yaml = [
      'repo: org/example',
      'enforcement:',
      '  mode: required',
      'surfaces:',
      '  cli:',
      '    required_scenarios:',
      '      - scenario_a',
      '      - scenario_b',
      '    freshness:',
      '      max_age_days: 14',
      '      warn_age_days: 7',
      ''
    ].join('\n');

    const policy = parsePolicy(yaml);
    assert.equal(policy.surfaces.cli.scenario, 'scenario_a');
  });
});

// ── F-246817-003 — replace regex YAML parser with js-yaml ───────────────
//
// Pre-fix the regex parser produced silent-failure modes the audit found:
// non-numeric max_age_days became NaN, enforcement.reason could leak from a
// sibling block's `reason:` line, etc. js-yaml is the real parser; these
// tests pin the cases the regex got wrong.
/** @pins F-246817-003 */
describe('parsePolicy real-YAML semantics (F-246817-003)', () => {
  it('non-numeric max_age_days falls back to DEFAULT_MAX_AGE rather than NaN', () => {
    const yamlText = [
      'repo: org/example',
      'enforcement:',
      '  mode: required',
      'surfaces:',
      '  cli:',
      '    required_scenarios:',
      '      - test_a',
      '    freshness:',
      '      max_age_days: not-a-number',
      '      warn_age_days: 7',
      ''
    ].join('\n');

    const policy = parsePolicy(yamlText);
    assert.equal(policy.surfaces.cli.max_age_days, 30);
    assert.ok(Number.isFinite(policy.surfaces.cli.max_age_days),
      'max_age_days must be a finite number, never NaN');
  });

  it('enforcement.reason is scoped to the enforcement block (no leakage)', () => {
    // Pre-fix the regex `enforcement:[\s\S]*?reason:\s*(.+)` would match the
    // FIRST `reason:` line anywhere in the file, including ones inside a
    // surfaces block or a sibling top-level key.
    const yamlText = [
      'repo: org/example',
      'enforcement:',
      '  mode: required',
      'surfaces:',
      '  cli:',
      '    required_scenarios:',
      '      - scenario_with_reason',
      '    freshness:',
      '      max_age_days: 14',
      '      warn_age_days: 7',
      '    reason: this-is-a-surface-level-note',
      ''
    ].join('\n');

    const policy = parsePolicy(yamlText);
    assert.equal(policy.enforcement.reason, null,
      `enforcement.reason should be null, got ${JSON.stringify(policy.enforcement.reason)}`);
  });

  it('unknown surface names are dropped (intentional, ALL_SURFACES gate)', () => {
    const yamlText = [
      'repo: org/example',
      'enforcement:',
      '  mode: required',
      'surfaces:',
      '  unknown-surface:',
      '    required_scenarios:',
      '      - whatever',
      '    freshness:',
      '      max_age_days: 14',
      '      warn_age_days: 7',
      '  cli:',
      '    required_scenarios:',
      '      - real_scenario',
      '    freshness:',
      '      max_age_days: 14',
      '      warn_age_days: 7',
      ''
    ].join('\n');

    const policy = parsePolicy(yamlText);
    assert.deepEqual(Object.keys(policy.surfaces), ['cli']);
  });

  it('returns empty policy for malformed YAML (no crash)', () => {
    const policy = parsePolicy('::not: valid: yaml: at: all:::');
    assert.deepEqual(Object.keys(policy.surfaces), []);
    assert.equal(policy.enforcement.mode, 'required');
  });
});

// ── F-246817-005 — computeFreshnessDays returns null, propagates safely ──
/** @pins F-246817-005 */
describe('computeFreshnessDays unparseable input (F-246817-005)', () => {
  it('returns null for undefined input (was Infinity)', () => {
    assert.equal(computeFreshnessDays(undefined), null);
  });

  it('returns null for non-date string (was Infinity)', () => {
    assert.equal(computeFreshnessDays('not-a-date'), null);
  });

  it('JSON-serializes as null without an Infinity-via-stringify trap', () => {
    const json = JSON.stringify({ d: computeFreshnessDays(undefined) });
    assert.equal(json, '{"d":null}');
  });
});

describe('generatePortfolio unknown_freshness bucket (F-246817-005)', () => {
  it('routes corrupt finished_at into unknown_freshness, not stale', () => {
    const corruptIndex = {
      'org/corrupt-repo': {
        cli: {
          run_id: 'corrupt-1',
          verified: 'pass',
          finished_at: 'not-a-real-date',
        },
      },
    };
    // Suppress the warn() call so test output stays clean.
    const silentLogger = { warn: () => {} };
    const result = generatePortfolio(corruptIndex, {}, { logger: silentLogger });

    assert.equal(result.unknown_freshness.length, 1);
    assert.equal(result.unknown_freshness[0].repo, 'org/corrupt-repo');
    assert.equal(result.unknown_freshness[0].surface, 'cli');
    assert.equal(result.stale.length, 0,
      'corrupt freshness must NOT silently flag entry as stale');

    const entry = result.repos.find(r => r.repo === 'org/corrupt-repo');
    assert.equal(entry.freshness_days, null,
      'freshness_days must be null (not Infinity) so JSON round-trips cleanly');
  });

  it('emits a warning when an entry is routed to unknown_freshness', () => {
    const corruptIndex = {
      'org/corrupt-repo': {
        cli: { run_id: 'x', verified: 'pass', finished_at: undefined },
      },
    };
    const messages = [];
    const captureLogger = { warn: (msg) => messages.push(String(msg)) };
    generatePortfolio(corruptIndex, {}, { logger: captureLogger });
    assert.equal(messages.length, 1);
    assert.ok(messages[0].includes('org/corrupt-repo'),
      `warning should name the repo: ${messages[0]}`);
  });
});

// ── F-721047-004 — multi-org enumeration ────────────────────────────────
//
// Pre-fix POLICIES_DIR was hardcoded to `policies/repos/mcp-tool-shop-org`.
// The README threat model documents dispatches from BOTH `mcp-tool-shop-org/*`
// AND `dogfood-lab/*` as valid, so any dogfood-lab/* policy file (including
// the obvious testing-os self-submission) was silently invisible to the
// portfolio generator. Post-fix loadPolicies enumerates every per-org subdir
// under policies/repos/ at runtime; new orgs are auto-picked-up.
/** @pins F-721047-004 */
describe('loadPolicies multi-org enumeration (F-721047-004)', () => {
  it('discovers policies across multiple org dirs', () => {
    const root = mkdtempSync(join(tmpdir(), 'portfolio-multi-org-'));
    try {
      // Two org dirs, each with one policy yaml — exactly the shape the
      // production policies/repos/ tree will have once dogfood-lab/* onboards.
      const orgA = join(root, 'mcp-tool-shop-org');
      const orgB = join(root, 'dogfood-lab');
      mkdirSync(orgA, { recursive: true });
      mkdirSync(orgB, { recursive: true });

      writeFileSync(join(orgA, 'shipcheck.yaml'), [
        'repo: mcp-tool-shop-org/shipcheck',
        'enforcement:',
        '  mode: required',
        'surfaces:',
        '  cli:',
        '    required_scenarios: [self-gate-real-repo]',
        '    freshness:',
        '      max_age_days: 14',
        '      warn_age_days: 7',
        ''
      ].join('\n'));

      writeFileSync(join(orgB, 'testing-os.yaml'), [
        'repo: dogfood-lab/testing-os',
        'enforcement:',
        '  mode: required',
        'surfaces:',
        '  cli:',
        '    required_scenarios: [ingest-roundtrip]',
        '    freshness:',
        '      max_age_days: 30',
        '      warn_age_days: 14',
        ''
      ].join('\n'));

      const policies = loadPolicies(root);

      assert.ok(policies['mcp-tool-shop-org/shipcheck'],
        'mcp-tool-shop-org/shipcheck policy should be discovered');
      assert.ok(policies['dogfood-lab/testing-os'],
        'dogfood-lab/testing-os policy should be discovered (was invisible pre-fix)');
      assert.equal(policies['dogfood-lab/testing-os'].surfaces.cli.scenario,
        'ingest-roundtrip');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('dogfood-lab/testing-os self-submission appears in portfolio output', () => {
    const root = mkdtempSync(join(tmpdir(), 'portfolio-self-'));
    try {
      const orgB = join(root, 'dogfood-lab');
      mkdirSync(orgB, { recursive: true });
      writeFileSync(join(orgB, 'testing-os.yaml'), [
        'repo: dogfood-lab/testing-os',
        'enforcement:',
        '  mode: required',
        'surfaces:',
        '  cli:',
        '    required_scenarios: [self]',
        '    freshness:',
        '      max_age_days: 30',
        '      warn_age_days: 14',
        ''
      ].join('\n'));

      const policies = loadPolicies(root);
      const index = {
        'dogfood-lab/testing-os': {
          cli: {
            run_id: 'self-1',
            verified: 'pass',
            finished_at: new Date(Date.now() - 86400000).toISOString(),
          },
        },
      };
      const portfolio = generatePortfolio(index, policies);
      const entry = portfolio.repos.find(r => r.repo === 'dogfood-lab/testing-os');
      assert.ok(entry, 'dogfood-lab/testing-os should appear in portfolio repos');
      assert.equal(entry.scenario, 'self',
        'scenario should resolve from the dogfood-lab policy, not be null');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('enumerates org subdirs even when a stray .yaml sits at the root (F-PORT-001)', () => {
    const root = mkdtempSync(join(tmpdir(), 'portfolio-mixed-root-'));
    try {
      // A real org subdir with a policy...
      const orgA = join(root, 'mcp-tool-shop-org');
      mkdirSync(orgA, { recursive: true });
      writeFileSync(join(orgA, 'shipcheck.yaml'), [
        'repo: mcp-tool-shop-org/shipcheck',
        'enforcement:',
        '  mode: required',
        'surfaces:',
        '  cli:',
        '    required_scenarios: [self-gate-real-repo]',
        '    freshness:',
        '      max_age_days: 14',
        '      warn_age_days: 7',
        ''
      ].join('\n'));

      // ...plus a stray yaml dropped at the policies/repos/ root (e.g. a
      // misplaced README sibling or an accidental editor save). Pre-fix this
      // single root file flipped shape detection to single-org mode and the
      // org subdir's policies were silently dropped while coverage looked fine.
      writeFileSync(join(root, '_stray.yaml'), 'note: not a policy\n');

      const policies = loadPolicies(root);
      assert.ok(policies['mcp-tool-shop-org/shipcheck'],
        'org subdir policies must still load when a stray root yaml is present');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('still works for a single-org dir (legacy callers)', () => {
    const root = mkdtempSync(join(tmpdir(), 'portfolio-single-'));
    try {
      // Yaml files directly under the dir (no subdirs) = legacy single-org shape.
      // F-508a5675: this fixture DELIBERATELY keeps the legacy FLAT
      // max_age_days/warn_age_days shape (pre-schema policies put them at the
      // surface top level). It is the one flat-shape regression test pinning
      // parsePolicy's fallback; every other fixture uses the schema-valid
      // nested `freshness:` shape.
      writeFileSync(join(root, 'one.yaml'), [
        'repo: only-org/one',
        'enforcement:',
        '  mode: required',
        'surfaces:',
        '  cli:',
        '    required_scenarios: [a]',
        '    max_age_days: 14',
        '    warn_age_days: 7',
        ''
      ].join('\n'));
      const policies = loadPolicies(root);
      assert.ok(policies['only-org/one'],
        'single-org-dir callers should still see their policies');
      assert.equal(policies['only-org/one'].surfaces.cli.max_age_days, 14,
        'legacy flat max_age_days must still be honored as a fallback');
      assert.equal(policies['only-org/one'].surfaces.cli.warn_age_days, 7);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

// F-002109-016 — importing this module must NOT execute main() as a side effect.
// Pre-fix, `import './generate.js'` triggered a full CLI run: it walked the policies
// dir and overwrote reports/dogfood-portfolio.json (visible as an mtime bump on every
// `npm test`). Worse, on a checkout without indexes/latest-by-repo.json it called
// process.exit(1) and killed the test process before any assertions ran.
/** @pins F-002109-016 */
describe('module-import side effects (F-002109-016)', () => {
  it('does not mutate reports/dogfood-portfolio.json when imported', async () => {
    if (!existsSync(REPORT_PATH)) {
      // If the artifact does not exist on disk, the only thing the test can assert
      // is that the import itself does not create one. This is also the fresh-clone
      // case where the pre-fix code would have called process.exit(1) instead.
      await import('./generate.js?fresh-clone-' + Date.now());
      assert.equal(existsSync(REPORT_PATH), false,
        'fresh import should not create reports/dogfood-portfolio.json');
      return;
    }

    const before = statSync(REPORT_PATH).mtimeMs;
    // Cache-busting query param forces Node to re-evaluate the module so any
    // top-level side effects would fire again, exactly like the pre-fix bug.
    await import('./generate.js?side-effect-check-' + Date.now());
    const after = statSync(REPORT_PATH).mtimeMs;

    assert.equal(after, before,
      `importing generate.js mutated ${REPORT_PATH} (mtime ${before} -> ${after}) — main() ran on import`);
  });
});

/** @pins F-690964a1 */
describe('F-690964a1: portfolio CLI executes when invoked via symlinked .bin alias', () => {
  it('runs --help when process.argv[1] is a symlink named portfolio', () => {
    const binDir = mkdtempSync(join(tmpdir(), 'portfolio-bin-sym-'));
    try {
      const linkPath = join(binDir, 'portfolio');
      symlinkSync(resolve(import.meta.dirname, 'generate.js'), linkPath, 'file');
      const stdout = execFileSync(process.execPath, [linkPath, '--help'], {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      assert.match(stdout, /Usage: portfolio/, 'symlinked portfolio bin must print --help instead of exiting silently');
    } finally {
      rmSync(binDir, { recursive: true, force: true });
    }
  });

  it('evaluates isMain to false without throwing when imported with synthetic non-existent process.argv[1]', () => {
    const generateUrl = pathToFileURL(resolve(import.meta.dirname, 'generate.js')).href;
    const stdout = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `process.argv[1] = '/nonexistent/synthetic/portfolio'; const m = await import(${JSON.stringify(generateUrl)}); if (typeof m.generatePortfolio !== 'function') process.exit(9);`,
      ],
      { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    assert.equal(stdout, '', 'importing generate.js with synthetic argv[1] must not execute main()');
  });
});

describe('F-58ea181e: portfolio CLI --output parsing', () => {
  const GENERATE_JS = resolve(import.meta.dirname, 'generate.js');

  function runCli(repoRoot, args) {
    try {
      const stdout = execFileSync(process.execPath, [GENERATE_JS, ...args], {
        env: { ...process.env, PORTFOLIO_REPO_ROOT: repoRoot },
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      return { code: 0, stdout, stderr: '' };
    } catch (err) {
      return {
        code: err.status ?? 1,
        stdout: err.stdout ? err.stdout.toString() : '',
        stderr: err.stderr ? err.stderr.toString() : '',
      };
    }
  }

  /** @pins F-58ea181e */
  it('rejects missing, empty (--output=), or --flag-prefixed --output values with exit 2 and supports --output=<path>', () => {
    const root = mkdtempSync(join(tmpdir(), 'portfolio-f-58ea181e-'));
    try {
      mkdirSync(join(root, 'policies', 'repos'), { recursive: true });
      for (const badArgs of [['--output', '--no-trends'], ['--output'], ['--output='], ['--output=', 'out.json']]) {
        const res = runCli(root, badArgs);
        assert.equal(res.code, 2, `expected exit 2 for ${badArgs.join(' ')}; stderr=${res.stderr}`);
        assert.match(res.stderr, /--output requires a path/, `stderr=${res.stderr}`);
        assert.doesNotMatch(res.stderr, /Index not found/, `must reject before reading index: ${badArgs.join(' ')}`);
        assert.equal(existsSync(join(root, '--no-trends')), false, 'must not write a literal --no-trends file');
      }

      mkdirSync(join(root, 'indexes'), { recursive: true });
      writeFileSync(join(root, 'indexes', 'latest-by-repo.json'), '{}', 'utf-8');
      const customOut = join(root, 'custom', 'report.json');
      const ok = runCli(root, [`--output=${customOut}`, '--no-trends', '--no-badges']);
      assert.equal(ok.code, 0, `expected exit 0 for --output=<path>; stderr=${ok.stderr}`);
      assert.equal(existsSync(customOut), true, '--output=<path> must write the portfolio report');
      assert.equal(existsSync(join(root, 'indexes', 'trends.json')), false, '--no-trends must be honored');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('generatePortfolio overdue enforcement.review_after reporting', () => {
  it('flags policies whose enforcement.review_after is past today or malformed, and ignores future/null dates', () => {
    const policies = {
      'acme/overdue-warn': parsePolicy([
        'repo: acme/overdue-warn',
        'enforcement:',
        '  mode: warn-only',
        '  reason: initial onboarding',
        '  review_after: "2026-06-01"',
        'surfaces:',
        '  cli:',
        '    required_scenarios: [smoke]',
      ].join('\n')),
      'acme/future-exempt': parsePolicy([
        'repo: acme/future-exempt',
        'enforcement:',
        '  mode: exempt',
        '  reason: archived',
        '  review_after: "2026-12-31"',
        'surfaces:',
        '  cli:',
        '    required_scenarios: [smoke]',
      ].join('\n')),
      'acme/required-no-date': parsePolicy([
        'repo: acme/required-no-date',
        'enforcement:',
        '  mode: required',
        'surfaces:',
        '  cli:',
        '    required_scenarios: [smoke]',
      ].join('\n')),
    };

    const portfolio = generatePortfolio({}, policies, { today: '2026-12-10' });
    assert.ok(Array.isArray(portfolio.overdue_reviews), 'expected overdue_reviews array on portfolio');
    assert.deepEqual(portfolio.overdue_reviews, [
      {
        repo: 'acme/overdue-warn',
        enforcement: 'warn-only',
        review_after: '2026-06-01',
        reason: 'initial onboarding',
      },
    ]);
  });
});

describe('loadPolicies skip diagnostics', () => {
  it('warns with filePath and parse reason when a policy file has malformed YAML while loading healthy siblings', () => {
    const root = mkdtempSync(join(tmpdir(), 'portfolio-bad-yaml-'));
    try {
      const orgDir = join(root, 'acme');
      mkdirSync(orgDir, { recursive: true });
      const badPath = join(orgDir, 'broken.yaml');
      writeFileSync(badPath, 'repo: acme/broken\nsurfaces: [unterminated\n', 'utf-8');
      writeFileSync(join(orgDir, 'good.yaml'), [
        'repo: acme/good',
        'enforcement:',
        '  mode: required',
        'surfaces:',
        '  cli:',
        '    required_scenarios: [smoke]',
        '    freshness:',
        '      max_age_days: 14',
        '      warn_age_days: 7',
        '',
      ].join('\n'), 'utf-8');

      const warnings = [];
      const policies = loadPolicies(root, { logger: { warn: (msg) => warnings.push(String(msg)) } });

      assert.ok(policies['acme/good'], 'healthy sibling policy must still load');
      assert.equal(policies['acme/broken'], undefined);
      assert.equal(warnings.length, 1);
      assert.match(warnings[0], /^portfolio:/);
      assert.ok(warnings[0].includes(badPath), `warning should include filePath: ${warnings[0]}`);
      assert.match(warnings[0], /malformed/i);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('warns when a policy file is non-object YAML or has missing, non-string, or blank repo', () => {
    const root = mkdtempSync(join(tmpdir(), 'portfolio-bad-repo-'));
    try {
      const orgDir = join(root, 'acme');
      mkdirSync(orgDir, { recursive: true });
      const nonObjectPath = join(orgDir, 'scalar.yaml');
      const missingRepoPath = join(orgDir, 'missing-repo.yaml');
      const numericRepoPath = join(orgDir, 'numeric-repo.yaml');
      const blankRepoPath = join(orgDir, 'blank-repo.yaml');

      writeFileSync(nonObjectPath, '- just-an-array\n', 'utf-8');
      writeFileSync(missingRepoPath, 'enforcement:\n  mode: required\n', 'utf-8');
      writeFileSync(numericRepoPath, 'repo: 12345\n', 'utf-8');
      writeFileSync(blankRepoPath, 'repo: "   "\n', 'utf-8');
      writeFileSync(join(orgDir, 'valid.yaml'), [
        'repo: acme/valid',
        'surfaces:',
        '  cli:',
        '    required_scenarios: [smoke]',
        '',
      ].join('\n'), 'utf-8');

      const warnings = [];
      const policies = loadPolicies(root, { logger: { warn: (msg) => warnings.push(String(msg)) } });

      assert.deepEqual(Object.keys(policies), ['acme/valid']);
      for (const expectedPath of [nonObjectPath, missingRepoPath, numericRepoPath, blankRepoPath]) {
        const match = warnings.find((w) => w.startsWith('portfolio:') && w.includes(expectedPath));
        assert.ok(match, `expected a portfolio warning naming ${expectedPath}; got ${JSON.stringify(warnings)}`);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('does not throw when given a silent or null logger', () => {
    const root = mkdtempSync(join(tmpdir(), 'portfolio-silent-logger-'));
    try {
      writeFileSync(join(root, 'broken.yaml'), 'repo: [unclosed\n', 'utf-8');
      writeFileSync(join(root, 'blank.yaml'), 'repo: ""\n', 'utf-8');
      assert.doesNotThrow(() => loadPolicies(root, { logger: null }));
      assert.doesNotThrow(() => loadPolicies(root, { logger: {} }));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('parsePolicy unknown surface diagnostics', () => {
  it('warns with the unknown surface name and optional source when skipping an unknown surface', () => {
    const yamlText = [
      'repo: acme/widget',
      'enforcement:',
      '  mode: required',
      'surfaces:',
      '  hologram:',
      '    required_scenarios: [beam]',
      '  cli:',
      '    required_scenarios: [smoke]',
      '',
    ].join('\n');

    const warnings = [];
    const policy = parsePolicy(yamlText, {
      source: 'policies/repos/acme/widget.yaml',
      logger: { warn: (msg) => warnings.push(String(msg)) },
    });

    assert.deepEqual(Object.keys(policy.surfaces), ['cli']);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /^portfolio:/);
    assert.ok(warnings[0].includes('hologram'), `warning should name unknown surface: ${warnings[0]}`);
    assert.ok(
      warnings[0].includes('policies/repos/acme/widget.yaml'),
      `warning should include source path: ${warnings[0]}`
    );
  });

  it('forwards policy filePath as source when loadPolicies encounters an unknown surface', () => {
    const root = mkdtempSync(join(tmpdir(), 'portfolio-unknown-surface-'));
    try {
      const policyPath = join(root, 'widget.yaml');
      writeFileSync(policyPath, [
        'repo: acme/widget',
        'surfaces:',
        '  bogus-surface:',
        '    required_scenarios: [smoke]',
        '  cli:',
        '    required_scenarios: [smoke]',
        '',
      ].join('\n'), 'utf-8');

      const warnings = [];
      const policies = loadPolicies(root, { logger: { warn: (msg) => warnings.push(String(msg)) } });

      assert.deepEqual(Object.keys(policies['acme/widget'].surfaces), ['cli']);
      assert.equal(warnings.length, 1);
      assert.ok(warnings[0].includes('bogus-surface'), `warning should name surface: ${warnings[0]}`);
      assert.ok(warnings[0].includes(policyPath), `warning should include filePath: ${warnings[0]}`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('does not throw when parsePolicy receives a null or warn-less logger', () => {
    const yamlText = [
      'repo: acme/widget',
      'surfaces:',
      '  unknown-surface:',
      '    required_scenarios: [smoke]',
      '',
    ].join('\n');

    assert.doesNotThrow(() => parsePolicy(yamlText, { logger: null }));
    assert.doesNotThrow(() => parsePolicy(yamlText, { logger: {} }));
  });
});

describe('parsePolicy strict freshness threshold validation', () => {
  const invalidFreshnessCases = [
    ['null', 'null'],
    ['empty string', '""'],
    ['whitespace string', '"   "'],
    ['boolean false', 'false'],
    ['boolean true', 'true'],
    ['YAML NaN', '.nan'],
    ['YAML Infinity', '.inf'],
    ['YAML -Infinity', '-.inf'],
    ['negative number', '-5'],
    ['non-numeric string', '"abc"'],
  ];

  for (const [label, yamlVal] of invalidFreshnessCases) {
    it(`falls back to defaults for ${label} max_age_days and warn_age_days`, () => {
      const yamlText = [
        'repo: acme/freshness',
        'surfaces:',
        '  cli:',
        '    required_scenarios: [smoke]',
        '    freshness:',
        `      max_age_days: ${yamlVal}`,
        `      warn_age_days: ${yamlVal}`,
        '',
      ].join('\n');

      const policy = parsePolicy(yamlText);
      assert.equal(policy.surfaces.cli.max_age_days, 30, `expected default max_age_days for ${label}`);
      assert.equal(policy.surfaces.cli.warn_age_days, 14, `expected default warn_age_days for ${label}`);
    });
  }

  it('preserves explicit 0, "0", trimmed numeric strings, and truncates finite floats', () => {
    const zeroPolicy = parsePolicy([
      'repo: acme/zero',
      'surfaces:',
      '  cli:',
      '    required_scenarios: [smoke]',
      '    freshness:',
      '      max_age_days: 0',
      '      warn_age_days: "0"',
      '',
    ].join('\n'));
    assert.equal(zeroPolicy.surfaces.cli.max_age_days, 0);
    assert.equal(zeroPolicy.surfaces.cli.warn_age_days, 0);

    const stringAndFloatPolicy = parsePolicy([
      'repo: acme/trimmed',
      'surfaces:',
      '  cli:',
      '    required_scenarios: [smoke]',
      '    freshness:',
      '      max_age_days: " 21 "',
      '      warn_age_days: 9.8',
      '',
    ].join('\n'));
    assert.equal(stringAndFloatPolicy.surfaces.cli.max_age_days, 21);
    assert.equal(stringAndFloatPolicy.surfaces.cli.warn_age_days, 9);
  });
});

