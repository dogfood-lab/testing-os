/**
 * cli.js — dogfood-report bin smoke + contract suite.
 *
 * FT-i (cli-ux) — @dogfood-lab/report shipped a builder module but no installed
 * command. cli.js is that command. These tests pin its operator contract by
 * spawning the real bin (no mocks): stdout must be pure submission JSON on
 * success, and an argument problem must exit 2 with the repo-wide
 * `ERROR [<CODE>]:` structured envelope on stderr.
 *
 * Run as a child process (not by importing `run`) because the contract under
 * test is exit codes + stdout/stderr separation — the things a consumer who
 * pipes `dogfood-report ... | jq` actually depends on.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const CLI_JS = resolve(__dirname, 'cli.js');

const VALID_SCENARIO_RESULTS = [
  {
    scenario_id: 'record-ingest-roundtrip',
    scenario_name: 'Record ingest roundtrip',
    scenario_version: '1.0.0',
    product_surface: 'cli',
    execution_mode: 'bot',
    verdict: 'pass',
    step_results: [{ step_id: 'emit-submission', status: 'pass' }],
    evidence: [{ kind: 'log', url: 'https://example.com/log' }],
  },
];

function runCli(args, opts = {}) {
  try {
    const stdout = execFileSync(process.execPath, [CLI_JS, ...args], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
      // Strip the GitHub Actions env so flag fallbacks don't accidentally
      // satisfy a "missing flag" case from the runner's own environment.
      env: { PATH: process.env.PATH, ...opts.env },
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

function baseArgs(scenarioFile) {
  return [
    '--scenario-file', scenarioFile,
    '--repo', 'mcp-tool-shop-org/demo',
    '--commit', 'a'.repeat(40),
    '--branch', 'main',
    '--workflow', 'dogfood.yml',
    '--provider-run-id', '12345',
    '--run-url', 'https://github.com/mcp-tool-shop-org/demo/actions/runs/12345',
    '--actor', 'ci-bot',
    '--started-at', '2026-03-19T15:00:00Z',
    '--finished-at', '2026-03-19T15:01:00Z',
    '--verdict', 'pass',
  ];
}

function withScenarioFile(results, fn) {
  const root = mkdtempSync(join(tmpdir(), 'report-cli-'));
  try {
    const file = join(root, 'results.json');
    writeFileSync(file, JSON.stringify(results), 'utf-8');
    return fn(file, root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe('dogfood-report cli (FT-i)', () => {
  it('builds a valid submission from flags + scenario file and prints pure JSON to stdout', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file) => {
      const { code, stdout, stderr } = runCli(baseArgs(file));
      assert.equal(code, 0, `expected exit 0; stderr=${stderr}`);

      // stdout must be PURE JSON — parse it whole, no diagnostic prefix/suffix.
      let submission;
      assert.doesNotThrow(() => { submission = JSON.parse(stdout); },
        `stdout must be parseable JSON; got: ${stdout.slice(0, 200)}`);

      assert.equal(submission.repo, 'mcp-tool-shop-org/demo');
      assert.equal(submission.ref.commit_sha, 'a'.repeat(40));
      assert.equal(submission.schema_version, '1.0.0');
      assert.equal(submission.overall_verdict, 'pass');
      assert.equal(submission.scenario_results.length, 1);
      // The built submission satisfies precheck (which ran by default).
      assert.equal(submission.scenario_results[0].scenario_id, 'record-ingest-roundtrip');
    });
  });

  it('exits 2 with a structured ERROR [<CODE>]: line when a required flag is missing', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file) => {
      // Drop --repo (and ensure GITHUB_REPOSITORY is not present in env).
      const args = baseArgs(file).filter(
        (a, i, arr) => a !== '--repo' && arr[i - 1] !== '--repo'
      );
      const { code, stdout, stderr } = runCli(args);
      assert.equal(code, 2, `missing --repo must exit 2; stderr=${stderr}`);
      assert.match(stderr, /^ERROR \[MISSING_REQUIRED_FLAG\]:/m,
        `stderr must carry the structured envelope; got: ${stderr}`);
      assert.match(stderr, /--repo/, 'error must name the missing flag');
      // stdout stays clean — no partial JSON leaks on the failure path.
      assert.equal(stdout, '', `stdout must be empty on usage error; got: ${stdout}`);
    });
  });

  it('exits 2 with a structured error when --scenario-file is omitted entirely', () => {
    const args = baseArgs('placeholder').filter(
      (a, i, arr) => a !== '--scenario-file' && arr[i - 1] !== '--scenario-file'
    );
    const { code, stderr } = runCli(args);
    assert.equal(code, 2, `missing --scenario-file must exit 2; stderr=${stderr}`);
    assert.match(stderr, /^ERROR \[MISSING_REQUIRED_FLAG\]:/m);
    assert.match(stderr, /scenario-file/);
  });

  it('exits 2 with a structured error when --scenario-file points at a missing file', () => {
    const missing = resolve(tmpdir(), 'report-cli-nope-' + Date.now() + '.json');
    const { code, stderr } = runCli(baseArgs(missing));
    assert.equal(code, 2, `unreadable scenario file must exit 2; stderr=${stderr}`);
    assert.match(stderr, /^ERROR \[SCENARIO_FILE_UNREADABLE\]:/m);
    assert.ok(stderr.includes(missing) || /scenario-file/.test(stderr),
      `error must name the offending file; got: ${stderr}`);
  });

  it('exits 1 (not 2) when the built submission fails precheck', () => {
    // A scenario with an out-of-enum verdict builds fine but fails the verifier
    // contract — a different failure class than "called wrong".
    const badResults = [{ ...VALID_SCENARIO_RESULTS[0], verdict: 'meh' }];
    withScenarioFile(badResults, (file) => {
      const { code, stdout, stderr } = runCli(baseArgs(file));
      assert.equal(code, 1, `precheck failure must exit 1; stderr=${stderr}`);
      assert.match(stderr, /^ERROR \[PRECHECK_FAILED\]:/m);
      assert.equal(stdout, '', 'no JSON should be emitted when precheck fails');
    });
  });

  it('--no-precheck emits the submission even when it would fail precheck', () => {
    const badResults = [{ ...VALID_SCENARIO_RESULTS[0], verdict: 'meh' }];
    withScenarioFile(badResults, (file) => {
      const { code, stdout } = runCli([...baseArgs(file), '--no-precheck']);
      assert.equal(code, 0, '--no-precheck must skip validation and exit 0');
      const submission = JSON.parse(stdout);
      assert.equal(submission.scenario_results[0].verdict, 'meh');
    });
  });

  it('--help prints usage to stdout and exits 0', () => {
    const { code, stdout } = runCli(['--help']);
    assert.equal(code, 0);
    assert.match(stdout, /dogfood-report/);
    assert.match(stdout, /--scenario-file/);
  });

  it('--output writes to a file and keeps stdout empty (pipe-safe)', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file, root) => {
      const out = join(root, 'submission.json');
      const { code, stdout } = runCli([...baseArgs(file), '--output', out]);
      assert.equal(code, 0);
      assert.equal(stdout, '', 'stdout must stay empty when writing to --output');
    });
  });
});

// F-e0bcbc47 (sibling sweep, Stage C humanization) — `parseArgs`'s own
// docstring already CLAIMED "Throws a {code, message, hint} usage error for
// unknown flags", but the implementation accepted ANY `--flag`-shaped token
// unconditionally: a REQUIRED flag typo (--reop instead of --repo) was
// already caught downstream by the "missing required flag" check, but an
// OPTIONAL flag typo (--nots instead of --notes) silently built a submission
// missing the intended field, with zero error or warning. This is the SAME
// "unrecognized argument silently absorbed" class F-e0bcbc47
// (packages/ingest/run.js) and F-418f507c (packages/portfolio/generate.js)
// fix in this same wave — found here via those findings' own "sweep for
// every sibling" discipline, not named by either finding's own text.
// packages/report/init.js already rejects an unknown flag correctly (see
// init.test.js's own "--bogus" coverage) — this brings cli.js in line with
// that sibling.
/** @pins F-e0bcbc47 */
describe('F-e0bcbc47 (sibling): cli.js rejects an unrecognized flag instead of silently absorbing it', () => {
  it('a bogus flag exits 2 with the structured ERROR envelope naming it', () => {
    const { code, stderr } = runCli(['--bogus-flag', 'x']);
    assert.equal(code, 2, `stderr=${stderr}`);
    assert.match(stderr, /^ERROR \[BAD_ARGS\]:/m);
    assert.match(stderr, /unknown flag "--bogus-flag"/);
  });

  it('a typo of an OPTIONAL flag (--nots instead of --notes) is now rejected, not silently building a submission missing the note', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file) => {
      const { code, stdout, stderr } = runCli([...baseArgs(file), '--nots', 'hello']);
      assert.equal(code, 2, `a typo of an optional flag must now fail loud, not silently drop the value; stdout=${stdout} stderr=${stderr}`);
      assert.match(stderr, /unknown flag "--nots"/);
    });
  });

  it('control: every documented flag in baseArgs()/--output/--no-precheck/--help is still accepted (the allowlist is not under-inclusive)', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file) => {
      const { code, stderr } = runCli([...baseArgs(file), '--no-precheck']);
      assert.equal(code, 0, `a fully-valid, documented flag set must still work; stderr=${stderr}`);
    });
  });

  // Enumeration-drift guard. The `valueFlags`/`booleans` sets in parseArgs are
  // an ENUMERATION of flag names, and this repo has now been bitten four
  // separate times by an enumeration drifting from the population it claims to
  // cover (CONTROL_CLASS, ZALGO_RUN, DASH_CONFUSABLES, and wave 29's own
  // arg-parse catch-all). Unlike ingest/run.js — where the known-flag set is
  // DERIVED from the parse chain via flagIs() and cannot desync — this parser
  // genuinely needs the sets up front (they decide whether a token consumes the
  // next one), so the enumeration is load-bearing and cannot be removed.
  //
  // Instead of trusting it, this derives the documented population
  // INDEPENDENTLY — by scraping the real `--help` output, the same list an
  // operator reads — and diffs it against what the parser actually accepts.
  // Behaviour-only: no source scanning, so no "prose is not code" exposure.
  // Drift in the dangerous direction (a flag documented but missing from the
  // sets → rejected as unknown at first use) goes RED here.
  it('every flag --help documents is actually accepted by parseArgs (independent population diff, not a re-read of the same list)', () => {
    const { stdout } = runCli(['--help']);
    const documented = [...new Set(
      stdout.split('\n')
        .map((l) => /^\s+(?:-h,\s*)?(--[a-z][a-z-]*)/.exec(l)?.[1])
        .filter(Boolean)
    )];

    assert.ok(documented.length >= 20,
      `sanity: expected --help to document 20+ flags, found ${documented.length} — ` +
      'if this fired, the scrape broke, not the parser');

    const rejectedAsUnknown = documented.filter((flag) => {
      // Pass a dummy value so a value-flag is well-formed. A boolean flag will
      // instead complain about the stray positional — a DIFFERENT error, which
      // is fine: this asserts only that no documented flag is called "unknown".
      const { stderr } = runCli([flag, 'x']);
      return /unknown flag/.test(stderr);
    });

    assert.deepEqual(rejectedAsUnknown, [],
      'these flags are documented in --help but parseArgs rejects them as unknown ' +
      '— the valueFlags/booleans enumeration has drifted from the documented population:\n' +
      rejectedAsUnknown.map((f) => `  ${f}`).join('\n'));
  });
});

/** @pins F-2cd53c89 */
describe('F-2cd53c89: cli.js validates --attempt / GITHUB_RUN_ATTEMPT as a positive integer', () => {
  it('exits 2 with INVALID_ATTEMPT when --attempt is non-numeric (even with --no-precheck)', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file) => {
      const { code, stdout, stderr } = runCli([...baseArgs(file), '--attempt', 'abc', '--no-precheck']);
      assert.equal(code, 2, `malformed --attempt must exit 2; stderr=${stderr}`);
      assert.match(stderr, /^ERROR \[INVALID_ATTEMPT\]:/m, `stderr=${stderr}`);
      assert.equal(stdout, '', 'stdout must stay empty on usage error');
    });
  });

  it('exits 2 with INVALID_ATTEMPT when GITHUB_RUN_ATTEMPT is malformed, zero, or fractional', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file) => {
      for (const bad of ['abc', '0', '-1', '1.5']) {
        const { code, stdout, stderr } = runCli(baseArgs(file), { env: { GITHUB_RUN_ATTEMPT: bad } });
        assert.equal(code, 2, `GITHUB_RUN_ATTEMPT=${bad} must exit 2; stderr=${stderr}`);
        assert.match(stderr, /^ERROR \[INVALID_ATTEMPT\]:/m, `stderr=${stderr}`);
        assert.equal(stdout, '');
      }
    });
  });

  it('accepts a valid positive integer --attempt', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file) => {
      const { code, stdout, stderr } = runCli([...baseArgs(file), '--attempt', '3']);
      assert.equal(code, 0, `stderr=${stderr}`);
      const submission = JSON.parse(stdout);
      assert.equal(submission.source.attempt, 3);
    });
  });
});

/** @pins F-e20e885d */
describe('F-e20e885d: cli.js, init.js, and build-submission.js execute when invoked via symlinked .bin aliases', () => {
  it('runs cli.js, init.js, and build-submission.js when process.argv[1] is a symlink named dogfood-report / dogfood-init / alias', () => {
    const binDir = mkdtempSync(join(tmpdir(), 'report-bin-sym-'));
    try {
      const cases = [
        ['dogfood-report', resolve(__dirname, 'cli.js'), /dogfood-report/],
        ['dogfood-init', resolve(__dirname, 'init.js'), /dogfood-init/],
        ['build-alias', resolve(__dirname, 'build-submission.js'), /dogfood-report/],
      ];
      for (const [aliasName, targetPath, expectedMatch] of cases) {
        const linkPath = join(binDir, aliasName);
        symlinkSync(targetPath, linkPath, 'file');
        const stdout = execFileSync(process.execPath, [linkPath, '--help'], {
          encoding: 'utf-8',
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { PATH: process.env.PATH },
        });
        assert.match(stdout, expectedMatch, `symlinked ${aliasName} -> ${targetPath} must execute --help instead of exiting silently`);
      }
    } finally {
      rmSync(binDir, { recursive: true, force: true });
    }
  });
});

/** @pins F-aeadf0cd */
describe('F-aeadf0cd: cli.js accepts bare "-" value token (e.g. --output -) while still rejecting flag-like values', () => {
  it('accepts --output - as stdout and prints pure JSON with exit 0', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file) => {
      const { code, stdout, stderr } = runCli([...baseArgs(file), '--output', '-']);
      assert.equal(code, 0, `expected exit 0 for --output -; stderr=${stderr}`);
      assert.equal(stderr, '', `expected empty stderr for --output -; stderr=${stderr}`);
      const submission = JSON.parse(stdout);
      assert.equal(submission.repo, 'mcp-tool-shop-org/demo');
    });
  });

  it('accepts bare "-" for other value flags such as --notes -', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file) => {
      const { code, stdout, stderr } = runCli([...baseArgs(file), '--notes', '-']);
      assert.equal(code, 0, `expected exit 0 for --notes -; stderr=${stderr}`);
      const submission = JSON.parse(stdout);
      assert.equal(submission.notes, '-');
    });
  });

  it('still rejects flag-like tokens (--no-precheck, -h) as missing values for value flags', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file) => {
      for (const flagLike of ['--no-precheck', '-h']) {
        const { code, stdout, stderr } = runCli([...baseArgs(file), '--output', flagLike]);
        assert.equal(code, 2, `expected exit 2 for --output ${flagLike}; stderr=${stderr}`);
        assert.match(stderr, /^ERROR \[BAD_ARGS\]:/m, `stderr=${stderr}`);
        assert.match(stderr, /flag "--output" expects a value/, `stderr=${stderr}`);
        assert.equal(stdout, '', 'stdout must stay empty on BAD_ARGS');
      }
    });
  });
});

describe('F-0edc0079: cli.js emits ERROR [OUTPUT_UNWRITABLE] at exit 2 when --output is unwritable', () => {
  /** @pins F-0edc0079 */
  it('exits 2 with ERROR [OUTPUT_UNWRITABLE] + Next: when --output is inside a missing directory (ENOENT)', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file, root) => {
      const missingParentOut = join(root, 'missing-dir', 'submission.json');
      const { code, stdout, stderr } = runCli([...baseArgs(file), '--output', missingParentOut]);
      assert.equal(code, 2, `unwritable --output must exit 2; stderr=${stderr}`);
      assert.equal(stdout, '', 'stdout must stay empty when --output fails');
      assert.match(stderr, /^ERROR \[OUTPUT_UNWRITABLE\]:/m, `stderr=${stderr}`);
      assert.ok(stderr.includes(missingParentOut), `stderr must name resolved output path; got:\n${stderr}`);
      assert.match(stderr, /^\s+Next:/m, `stderr must include a Next: hint; got:\n${stderr}`);
      assert.doesNotMatch(stderr, /^\s+at\s+.*node:fs/m, `must not leak an uncaught fs stack; got:\n${stderr}`);
    });
  });

  it('exits 2 with ERROR [OUTPUT_UNWRITABLE] + Next: when --output points to an existing directory (EISDIR)', () => {
    withScenarioFile(VALID_SCENARIO_RESULTS, (file, root) => {
      const dirOut = join(root, 'existing-dir');
      mkdirSync(dirOut);
      const { code, stdout, stderr } = runCli([...baseArgs(file), '--output', dirOut]);
      assert.equal(code, 2, `directory --output must exit 2; stderr=${stderr}`);
      assert.equal(stdout, '', 'stdout must stay empty when --output fails');
      assert.match(stderr, /^ERROR \[OUTPUT_UNWRITABLE\]:/m, `stderr=${stderr}`);
      assert.ok(stderr.includes(dirOut), `stderr must name resolved output path; got:\n${stderr}`);
      assert.match(stderr, /^\s+Next:/m, `stderr must include a Next: hint; got:\n${stderr}`);
      assert.doesNotMatch(stderr, /^\s+at\s+.*node:fs/m, `must not leak an uncaught fs stack; got:\n${stderr}`);
    });
  });
});
