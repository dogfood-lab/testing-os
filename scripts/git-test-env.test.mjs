import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LOCATION_VARIABLES, withMaintenanceOff, withoutGitLocation } from './lib/git-test-env.mjs';

/**
 * Git's background maintenance is off in every repository a test creates,
 * because every test process loads scripts/lib/git-test-env.mjs before its
 * first line: each workspace's `node --test` script and the root test:scripts
 * name it. A new package, or a script edited without it, fails here rather
 * than as an ENOTEMPTY on some later CI leg. The setting read in a repository
 * a test makes is packages/atlas/core/fixture-repo.test.js; importing the
 * module here would set it in this process and prove nothing.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FROM_PACKAGE = '--import=../../scripts/lib/git-test-env.mjs';
const FROM_ROOT = '--import=./scripts/lib/git-test-env.mjs';

function manifest(dir) {
  return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
}

describe('the environment every test process shares', () => {
  it('is loaded by every node --test script, in the root and in every workspace', () => {
    const scripts = [];
    for (const [name, script] of Object.entries(manifest(ROOT).scripts)) {
      if (/\bnode\s+--test\b/.test(script)) scripts.push({ where: `package.json ${name}`, script, flag: FROM_ROOT });
    }
    for (const entry of readdirSync(join(ROOT, 'packages'), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      let pkg;
      try {
        pkg = manifest(join(ROOT, 'packages', entry.name));
      } catch {
        continue;
      }
      for (const [name, script] of Object.entries(pkg.scripts ?? {})) {
        if (/\bnode\s+--test\b/.test(script)) scripts.push({ where: `packages/${entry.name} ${name}`, script, flag: FROM_PACKAGE });
      }
    }
    assert.ok(scripts.length >= 8, `the node --test scripts were found (${scripts.length})`);
    for (const { where, script, flag } of scripts) {
      assert.ok(script.split(/\s+/).includes(flag), `${where} loads the shared git environment: ${script}`);
    }
  });

  it("keeps the configuration the host already set, and adds nothing twice", () => {
    const host = { PATH: 'bin', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.pager', GIT_CONFIG_VALUE_0: 'cat' };
    const once = withMaintenanceOff(host);
    assert.equal(once.GIT_CONFIG_COUNT, '3');
    assert.deepEqual([once.GIT_CONFIG_KEY_0, once.GIT_CONFIG_VALUE_0], ['core.pager', 'cat']);
    assert.deepEqual([once.GIT_CONFIG_KEY_1, once.GIT_CONFIG_VALUE_1], ['maintenance.auto', 'false']);
    assert.deepEqual([once.GIT_CONFIG_KEY_2, once.GIT_CONFIG_VALUE_2], ['gc.auto', '0']);
    assert.deepEqual(withMaintenanceOff(once), once, 'a child process that loads it again changes nothing');
    assert.equal(host.GIT_CONFIG_COUNT, '1', 'the environment given is not changed');
    const bare = withMaintenanceOff({});
    assert.deepEqual([bare.GIT_CONFIG_COUNT, bare.GIT_CONFIG_KEY_0, bare.GIT_CONFIG_KEY_1], ['2', 'maintenance.auto', 'gc.auto']);
  });

  /** @pins F-7cc970b8 */
  it('strips git repository-location variables case-insensitively without setting GIT_CEILING_DIRECTORIES', () => {
    const polluted = {
      PATH: 'bin',
      GIT_DIR: '/parent/.git',
      git_work_tree: '/parent',
      GIT_COMMON_DIR: '/parent/.git',
      GIT_INDEX_FILE: '/parent/.git/index',
      GIT_OBJECT_DIRECTORY: '/parent/.git/objects',
      GIT_ALTERNATE_OBJECT_DIRECTORIES: '/parent/.git/alt',
      GIT_NAMESPACE: 'ns',
    };
    const cleaned = withoutGitLocation(polluted);
    for (const key of LOCATION_VARIABLES) {
      assert.equal(cleaned[key], undefined, `${key} should be stripped`);
    }
    assert.equal(cleaned.git_work_tree, undefined, 'lowercase git_work_tree should be stripped');
    assert.equal(cleaned.PATH, 'bin');

    const withMaint = withMaintenanceOff(polluted);
    assert.equal(withMaint.GIT_DIR, undefined);
    assert.equal(withMaint.git_work_tree, undefined);
    assert.equal(withMaint.GIT_CEILING_DIRECTORIES, undefined);

    const probe = spawnSync(
      process.execPath,
      [
        '--import=./scripts/lib/git-test-env.mjs',
        '-e',
        'console.log(JSON.stringify({ keys: Object.keys(process.env).filter((k) => /^git_/i.test(k)) }))',
      ],
      {
        cwd: ROOT,
        env: { ...process.env, ...polluted, SWARM_WORKTREE_ROOT: '/live/worktrees' },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    assert.equal(probe.status, 0, probe.stderr);
    const { keys } = JSON.parse(probe.stdout);
    const upper = new Set(keys.map((k) => k.toUpperCase()));
    for (const key of LOCATION_VARIABLES) {
      assert.equal(upper.has(key), false, `preloaded process.env must not retain ${key}`);
    }
    assert.equal(upper.has('GIT_CEILING_DIRECTORIES'), false, 'must not set GIT_CEILING_DIRECTORIES globally');

    const wtProbe = spawnSync(
      process.execPath,
      [
        '--import=./scripts/lib/git-test-env.mjs',
        '-e',
        'console.log(JSON.stringify({ wt: process.env.SWARM_WORKTREE_ROOT ?? null }))',
      ],
      {
        cwd: ROOT,
        env: { ...process.env, SWARM_WORKTREE_ROOT: '/live/worktrees' },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    assert.equal(wtProbe.status, 0, wtProbe.stderr);
    assert.deepEqual(JSON.parse(wtProbe.stdout), { wt: null });
  });

  it('retries transient Windows EPERM/EBUSY/ENOTEMPTY on recursive rmSync', { skip: process.platform !== 'win32' }, async () => {
    const fsMod = await import('node:fs');
    assert.equal(fsMod.rmSync.name, 'rmSyncWithWinRetry');
  });
});
