import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { parse } from 'yaml';
import { mapRepository } from './index.js';
import { DOORS, makeRepo } from './fixture-repo.js';

const BOUNDARIES = parse(readFileSync(join(DOORS, 'atlas', 'boundaries.yaml'), 'utf8')).boundaries.map((boundary) => ({
  name: boundary.name,
  globs: boundary.globs,
  status: boundary.status,
  role: boundary.role,
}));

const roots = [];
let doors;

function map() {
  const root = makeRepo(DOORS);
  roots.push(root);
  return mapRepository({ repoPath: root, boundaries: BOUNDARIES });
}

function door(file) {
  const found = doors.find((item) => item.file === `.github/workflows/${file}`);
  assert.ok(found, file);
  return found;
}

before(() => {
  doors = map().doors;
});

after(() => {
  while (roots.length > 0) rmSync(roots.pop(), { recursive: true, force: true });
});

describe('doors', () => {
  it('reads every tracked workflow in file order, .yml and .yaml alike', () => {
    assert.deepEqual(
      doors.map((item) => item.file),
      [
        '.github/workflows/broken.yml',
        '.github/workflows/checks.yml',
        '.github/workflows/ingest.yml',
        '.github/workflows/manual.yaml',
        '.github/workflows/weekly.yml',
      ],
    );
  });

  it('records a workflow that does not parse, with the line the yaml parser stopped at, and maps the others', () => {
    assert.deepEqual(door('broken.yml'), {
      file: '.github/workflows/broken.yml',
      name: 'broken',
      parseError: true,
      parseErrorLine: 3,
      parseErrorMessage: 'Flow sequence in block collection must be sufficiently indented and end with a ]',
    });
    assert.equal(doors.filter((item) => item.parseError).length, 1);
  });

  it('names a door by its workflow name, or by its file when it has none', () => {
    assert.equal(door('ingest.yml').name, 'Ingest');
    assert.equal(door('weekly.yml').name, 'weekly');
  });

  it('normalizes the string, list and map shapes of on', () => {
    assert.deepEqual(door('manual.yaml').triggers, [{ event: 'workflow_dispatch' }]);
    assert.deepEqual(door('checks.yml').triggers, [{ event: 'pull_request' }, { event: 'push' }]);
    assert.deepEqual(door('ingest.yml').triggers, [
      { event: 'repository_dispatch', types: ['submission'] },
      { event: 'workflow_dispatch' },
    ]);
    assert.deepEqual(door('weekly.yml').triggers, [
      { event: 'push', paths: ['tools/**'] },
      { event: 'schedule', cron: '0 6 * * 1' },
    ]);
  });

  it('flattens top-level and job permissions into scope:level', () => {
    assert.deepEqual(door('ingest.yml').permissions, ['contents:write']);
    assert.deepEqual(door('weekly.yml').permissions, ['contents:read']);
    assert.deepEqual(door('manual.yaml').permissions, ['all:read']);
    assert.deepEqual(door('checks.yml').permissions, []);
  });

  it('names the secrets a workflow references and whether it uses the workflow token', () => {
    assert.deepEqual(door('ingest.yml').secrets, ['GITHUB_TOKEN']);
    assert.equal(door('ingest.yml').usesWorkflowToken, true);
    assert.deepEqual(door('weekly.yml').secrets, ['HUB_TOKEN']);
    assert.equal(door('weekly.yml').usesWorkflowToken, false);
  });

  it('keeps every run step in file order, named or numbered, with the directory its shell starts in', () => {
    assert.deepEqual(door('ingest.yml').commands, [
      { dir: '', job: 'ingest', step: '1', text: 'npm ci' },
      { dir: '', job: 'ingest', step: 'Ingest the submission', text: 'npm run ingest' },
      { dir: '', job: 'ingest', step: 'Commit', text: 'git add records/ indexes/\ngit push\necho refreshed indexes/latest.json\n' },
    ]);
    assert.deepEqual(
      door('checks.yml').commands.map((command) => [command.job, command.step]),
      [['named', '0'], ['all', '0'], ['all', '1'], ['all', '2']],
    );
  });

  it('resolves the files a door runs by exact token and through npm scripts and their pre hooks', () => {
    assert.deepEqual(door('weekly.yml').runs, [{ path: 'tools/render.js', job: 'render', runKind: 'executes' }]);
    assert.deepEqual(door('ingest.yml').runs, [
      { path: 'tools/ingest.js', job: 'ingest', runKind: 'executes' },
      { path: 'tools/prepare.js', job: 'ingest', runKind: 'executes' },
    ]);
  });

  it('counts a path handed to node --test as run, flags between them allowed', () => {
    assert.deepEqual(door('manual.yaml').runs, [{ path: 'lib/schema.js', job: 'say', runKind: 'executes' }]);
    assert.deepEqual(door('manual.yaml').mentions, [{ path: 'package.json', job: 'say' }]);
  });

  it('records a path a command only names as a mention, never a run', () => {
    assert.deepEqual(door('ingest.yml').mentions, [{ path: 'indexes/latest.json', job: 'ingest' }]);
    assert.equal(door('ingest.yml').runs.some((run) => run.path === 'indexes/latest.json'), false);
    assert.equal(door('ingest.yml').reach.some((entry) => entry.boundary === 'indexes'), false);
  });

  it('does not split a command at parentheses inside quotes', () => {
    assert.equal(door('manual.yaml').runs.some((run) => run.path === 'package.json'), false);
  });

  it('resolves a named workspace and the whole workspace set, once per job', () => {
    assert.deepEqual(door('checks.yml').runs, [
      { path: 'packages/cli/check.js', job: 'all', runKind: 'executes' },
      { path: 'packages/cli/check.js', job: 'named', runKind: 'executes' },
      { path: 'site/check.js', job: 'all', runKind: 'executes' },
      { path: 'tools/render.js', job: 'all', runKind: 'executes' },
    ]);
  });

  it('records what a door stages, as written, and whether it pushes', () => {
    assert.deepEqual(door('ingest.yml').stages, ['indexes/', 'records/']);
    assert.equal(door('ingest.yml').pushes, true);
    assert.deepEqual(door('weekly.yml').stages, []);
    assert.equal(door('weekly.yml').pushes, false);
  });

  it('records what a door sends', () => {
    assert.deepEqual(door('weekly.yml').sends, {
      dispatchesTo: ['acme/hub'],
      publishes: false,
      publishesTo: [],
      releases: false,
      deploysPages: false,
      opensIssues: false,
      opensIssuesOnFailure: false,
      opensPullRequests: false,
    });
    assert.deepEqual(door('ingest.yml').sends.dispatchesTo, []);
  });

  it('lists the actions a door uses without their refs', () => {
    assert.deepEqual(door('ingest.yml').uses, ['actions/checkout']);
    assert.deepEqual(door('weekly.yml').uses, []);
  });

  it('orders reach by the depth each boundary is first reached, counting its files', () => {
    assert.deepEqual(door('ingest.yml').reach, [
      { boundary: 'tools', depth: 0, files: 2 },
      { boundary: 'lib', depth: 1, files: 4, enters: { file: 'lib/policy.js', from: 'tools/ingest.js' } },
    ]);
    assert.deepEqual(door('weekly.yml').reach, [
      { boundary: 'tools', depth: 0, files: 1 },
      { boundary: 'lib', depth: 1, files: 1, enters: { file: 'lib/schema.js', from: 'tools/render.js' } },
    ]);
    assert.deepEqual(door('manual.yaml').reach, [{ boundary: 'lib', depth: 0, files: 1 }]);
  });

  it('describes the same doors byte for byte from a second copy of the fixture', () => {
    assert.equal(JSON.stringify(map().doors), JSON.stringify(doors));
  });

  /** @pins F-39c37cd5 */
  it('skips unrolling for-loops whose variable name is not a valid shell identifier instead of throwing SyntaxError', async () => {
    const { spawnSync } = await import('node:child_process');
    const custom = mkdtempSync(join(tmpdir(), 'atlas-doors-loop-'));
    roots.push(custom);
    mkdirSync(join(custom, '.github', 'workflows'), { recursive: true });
    mkdirSync(join(custom, 'packages', 'a'), { recursive: true });
    mkdirSync(join(custom, 'tools'), { recursive: true });
    writeFileSync(join(custom, 'packages', 'a', 'package.json'), '{"name":"@acme/a","version":"1.0.0"}\n');
    writeFileSync(join(custom, 'tools', 'ok.js'), 'export const ok = true;\n');
    writeFileSync(join(custom, '.github', 'workflows', 'ci.yml'), [
      'on: push',
      'jobs:',
      '  build:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - run: |',
      '          for (x in a b; do echo "$(x)"; done',
      '          for [x in a b; do echo "$[x"; done',
      '          for + in a b; do echo "$+"; done',
      '          for * in a b; do echo "$*"; done',
      '          for dir in packages/a; do',
      '            (cd "$dir" && npm publish)',
      '          done',
      '      - run: node tools/ok.js',
      '',
    ].join('\n'));
    for (const args of [['init'], ['config', 'core.autocrlf', 'false'], ['add', '-A'], ['-c', 'user.email=atlas@example.com', '-c', 'user.name=atlas', 'commit', '-q', '-m', 'loop']]) {
      const res = spawnSync('git', args, { cwd: custom, encoding: 'utf8' });
      if (res.status !== 0) throw new Error(res.stderr);
    }
    const mapped = mapRepository({
      repoPath: custom,
      boundaries: [
        { name: 'packages', globs: ['packages/**'], role: 'code' },
        { name: 'tools', globs: ['tools/**'], role: 'code' },
      ],
    });
    const ci = mapped.doors.find((item) => item.file === '.github/workflows/ci.yml');
    assert.ok(ci, 'workflow should map without SyntaxError');
    assert.equal(ci.sends.publishes, true);
    assert.deepEqual(ci.sends.publishesTo, ['npm']);
    assert.ok(ci.runs.some((run) => run.path === 'tools/ok.js'));
  });
});
