import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { findingRemedy, findingSentence } from './door-checks.js';
import { makeRepo } from './fixture-repo.js';
import { mapRepository } from './index.js';

/**
 * D2, the lockfile-platform check (docs/atlas-production.spec.md, Part 3 and
 * acceptance 6), on a pnpm-lock.yaml: a step that runs
 * pnpm install --frozen-lockfile in a directory with a tracked pnpm lock, in a
 * job whose platform is known, fires when an entry of the lock lists optional
 * bindings of which at least one is present with its os and cpu, at least one
 * is missing, and none present matches the job's platform. One finding per
 * lock and job, naming the packages, for both lockfileVersion 6 and 9. A
 * plain pnpm install, a version the reader cannot read and a self-hosted
 * runner give no finding and are listed unresolved
 * (fixtures/atlas/door-lockfile-pnpm).
 */

const FIXTURE = resolve(import.meta.dirname, '../../../fixtures/atlas/door-lockfile-pnpm');
const root = makeRepo(FIXTURE);
after(() => rmSync(root, { recursive: true, force: true }));

const mapped = mapRepository({
  repoPath: root,
  boundaries: [
    { name: 'v9', globs: ['v9/**'], role: 'code' },
    { name: 'v6', globs: ['v6/**'], role: 'code' },
    { name: 'complete', globs: ['complete/**'], role: 'code' },
    { name: 'bad', globs: ['bad/**'], role: 'code' },
    { name: 'root', globs: ['*', '.github/**'], role: 'config' },
  ],
});
const door = (file) => mapped.doors.find((entry) => entry.file === `.github/workflows/${file}`);
const findings = (file) => door(file).findings ?? [];
const unresolved = (file) => door(file).unresolvedChecks ?? [];

describe('D2 on a pnpm lock written on Windows', () => {
  it('fires once for a Linux job running a frozen install of a v9 lock, naming the three packages', () => {
    const all = findings('pages-v9.yml');
    assert.equal(all.length, 1);
    const [finding] = all;
    assert.deepEqual(finding, {
      rule: 'D2',
      job: 'build',
      step: 'Install',
      tool: 'pnpm install --frozen-lockfile',
      lock: 'v9/pnpm-lock.yaml',
      platforms: ['linux-x64'],
      runsOn: ['ubuntu-latest'],
      packages: ['esbuild', 'lightningcss', 'rollup'],
      holds: ['win32-x64'],
      lines: [
        { file: '.github/workflows/pages-v9.yml', line: 14 },
        { file: 'v9/pnpm-lock.yaml', line: 34 },
        { file: 'v9/pnpm-lock.yaml', line: 45 },
        { file: 'v9/pnpm-lock.yaml', line: 49 },
      ],
    });
    assert.equal(findingSentence(door('pages-v9.yml'), finding), 'v9/pnpm-lock.yaml holds no linux-x64 binding for esbuild, lightningcss and rollup (it holds win32-x64 only); Deploy v9 runs pnpm install --frozen-lockfile on ubuntu-latest.');
    assert.equal(findingRemedy(finding), 'rewrite v9/pnpm-lock.yaml so it lists linux-x64: resolve it with the target platforms in reach, or set supportedArchitectures in a pnpm config so every platform\'s binding is kept');
    assert.doesNotMatch(findingRemedy(finding), /npm\/cli/, 'a pnpm lock gives no npm remedy');
  });

  it('fires the same for a v6 lock, read from its slash-keyed combined packages section', () => {
    const all = findings('pages-v6.yml');
    assert.equal(all.length, 1);
    const [finding] = all;
    assert.deepEqual(finding, {
      rule: 'D2',
      job: 'build',
      step: 'Install',
      tool: 'pnpm install --frozen-lockfile',
      lock: 'v6/pnpm-lock.yaml',
      platforms: ['linux-x64'],
      runsOn: ['ubuntu-latest'],
      packages: ['esbuild', 'lightningcss', 'rollup'],
      holds: ['win32-x64'],
      lines: [
        { file: '.github/workflows/pages-v6.yml', line: 14 },
        { file: 'v6/pnpm-lock.yaml', line: 37 },
        { file: 'v6/pnpm-lock.yaml', line: 57 },
        { file: 'v6/pnpm-lock.yaml', line: 66 },
      ],
    });
    assert.equal(findingSentence(door('pages-v6.yml'), finding), 'v6/pnpm-lock.yaml holds no linux-x64 binding for esbuild, lightningcss and rollup (it holds win32-x64 only); Deploy v6 runs pnpm install --frozen-lockfile on ubuntu-latest.');
  });

  it('stays quiet for a job on windows-latest, whose platform the lock serves', () => {
    assert.deepEqual(findings('windows-v9.yml'), []);
    assert.deepEqual(unresolved('windows-v9.yml'), []);
  });

  it('stays quiet on a complete lock that holds every platform\'s binding', () => {
    assert.deepEqual(findings('complete.yml'), []);
    assert.deepEqual(unresolved('complete.yml'), []);
  });

  it('fires once per lock and job, for the matrix leg the lock cannot serve', () => {
    const all = findings('matrix.yml');
    assert.equal(all.length, 1, 'two frozen installs of one job against one lock are one finding');
    assert.deepEqual([all[0].runsOn, all[0].platforms], [['ubuntu-latest'], ['linux-x64']]);
  });

  it('does not judge a plain pnpm install, which may add the missing binding, and says why', () => {
    assert.deepEqual(findings('install-v9.yml'), []);
    assert.deepEqual(unresolved('install-v9.yml'), [{ rule: 'D2', job: 'build', step: 'Install', lock: 'v9/pnpm-lock.yaml', why: 'pnpm install may add a missing binding at install time; only pnpm install --frozen-lockfile installs the lock as written' }]);
  });

  it('gives no finding on a self-hosted runner, and lists it unresolved', () => {
    assert.deepEqual(findings('own.yml'), []);
    assert.deepEqual(unresolved('own.yml'), [{ rule: 'D2', job: 'build', step: 'Install', lock: 'v9/pnpm-lock.yaml', runsOn: ['self-hosted', 'linux'], why: 'self-hosted' }]);
  });

  it('gives no finding for a lockfileVersion it cannot read, and lists it unresolved', () => {
    assert.deepEqual(findings('bad.yml'), []);
    assert.deepEqual(unresolved('bad.yml'), [{ rule: 'D2', job: 'build', step: 'Install', lock: 'bad/pnpm-lock.yaml', why: 'lockfileVersion 5.4' }]);
  });
});
