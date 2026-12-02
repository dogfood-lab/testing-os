import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { mapRepository } from '../core/index.js';
import { makeRepo } from '../core/fixture-repo.js';
import { buildArtifact } from './artifact.js';
import { buildPage } from './page.js';

// fixtures/atlas/shipped-actions: a root action.yml and an action under
// .github/actions/ that no workflow here uses, beside one CI uses (see the
// fixture's README).

const FIXTURE = resolve(import.meta.dirname, '../../../fixtures/atlas/shipped-actions');
const roots = [];

after(() => {
  while (roots.length > 0) rmSync(roots.pop(), { recursive: true, force: true });
});

describe('an action a repository ships', () => {
  const root = makeRepo(FIXTURE);
  roots.push(root);
  const boundaries = [{ name: 'scripts', globs: ['scripts/**'], role: 'code' }, { name: 'root', globs: ['*', '.github/**'], role: 'config' }];
  const structure = buildArtifact(mapRepository({ repoPath: root, boundaries }), '0'.repeat(40));
  const { markdown } = buildPage({ structure, statistics: {}, document: {}, repoName: 'fixture/shipped-actions' });

  it('is a door other repositories use, running what its steps run through github.action_path', () => {
    assert.ok(markdown.includes('2. **Dependency audit** (an action other repositories use). Runs scripts/audit.mjs.'), markdown);
    assert.ok(markdown.includes('3. **Renderer** (an action other repositories use). Runs scripts/render.mjs.'), markdown);
    assert.ok(markdown.includes('Other repositories use the Dependency audit and Renderer actions.'), markdown);
  });

  it('is no door when this repository\'s own workflow uses it', () => {
    assert.deepEqual(structure.doors.map((door) => door.file), ['.github/actions/audit/action.yml', '.github/workflows/ci.yml', 'action.yml']);
  });

  /** @pins F-f54b9d81 */
  it('ignores non-identifier step.env variable names containing regex metacharacters without throwing', async () => {
    const { spawnSync } = await import('node:child_process');
    const custom = makeRepo(FIXTURE);
    roots.push(custom);
    mkdirSync(join(custom, 'scripts'), { recursive: true });
    writeFileSync(join(custom, 'scripts', 'metachar.mjs'), 'export const ok = true;\n');
    writeFileSync(join(custom, 'action.yml'), [
      'name: Renderer',
      'runs:',
      '  using: composite',
      '  steps:',
      '    - shell: bash',
      '      env:',
      '        "BAD(NAME": ${{ github.action_path }}',
      '        "A[0]+*": ${{ github.action_path }}',
      '        ACTION_PATH: ${{ github.action_path }}',
      '      run: node "$ACTION_PATH/scripts/metachar.mjs"',
      '',
    ].join('\n'));
    spawnSync('git', ['add', '-A'], { cwd: custom, encoding: 'utf8' });
    spawnSync('git', ['-c', 'user.email=atlas@example.com', '-c', 'user.name=atlas', 'commit', '-q', '-m', 'metachar'], { cwd: custom, encoding: 'utf8' });
    const mapped = mapRepository({
      repoPath: custom,
      boundaries: [{ name: 'scripts', globs: ['scripts/**'], role: 'code' }, { name: 'root', globs: ['*', '.github/**'], role: 'config' }],
    });
    const shipped = mapped.doors.find((door) => door.file === 'action.yml');
    assert.ok(shipped, 'shipped action door should be mapped without SyntaxError');
    assert.ok(shipped.runs.some((run) => run.path === 'scripts/metachar.mjs'));
  });
});
