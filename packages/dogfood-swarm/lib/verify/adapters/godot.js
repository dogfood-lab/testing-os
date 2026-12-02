/**
 * godot.js — Godot 4 / `scripts/verify.sh` verification adapter.
 *
 * Probe: looks for `project.godot` at repo root (+ `scripts/verify.sh`,
 * optional `site/package.json`).
 * Commands:
 *   - `check` (required): `bash scripts/verify.sh` when `scripts/verify.sh`
 *     exists, otherwise `godot --headless --path . --quit-after 45 -- --verify-only`.
 *   - `test` (optional):  `npm --prefix site test` when `site/package.json`
 *     declares a `test` script.
 *   - `build` (optional): `npm --prefix site run build --if-present` when
 *     `site/package.json` exists.
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { runSteps } from '../runner.js';
import {
  readBoundedText,
  readBoundedJson,
  BoundedJsonError,
} from '../../bounded-json-read.js';

function readBoundedManifest(filePath) {
  try {
    return readBoundedText(filePath);
  } catch (e) {
    if (e instanceof BoundedJsonError && e.kind === 'SIZE_LIMIT') {
      return null;
    }
    throw e;
  }
}

function probe(repoPath) {
  const evidence = {};
  let score = 0;

  const projectPath = join(repoPath, 'project.godot');
  if (!existsSync(projectPath)) {
    return { score: 0, reason: 'No project.godot found', evidence };
  }

  score += 80;
  evidence.projectGodot = true;
  try {
    const content = readBoundedManifest(projectPath);
    if (content !== null) {
      const nameMatch = content.match(/^config\/name="([^"]+)"/m);
      if (nameMatch) evidence.name = nameMatch[1];
      const versionMatch = content.match(/^config_version=(\d+)/m);
      if (versionMatch) evidence.configVersion = parseInt(versionMatch[1], 10);
    }
  } catch (e) {
    evidence.manifestUnreadable = true;
    evidence.manifestUnreadableKind = e.cause?.code || e.code || e.name || 'ReadError';
  }

  if (existsSync(join(repoPath, 'scripts', 'verify.sh'))) {
    score += 15;
    evidence.hasVerifyScript = true;
  }

  const sitePkgPath = join(repoPath, 'site', 'package.json');
  if (existsSync(sitePkgPath)) {
    score += 5;
    evidence.hasSitePackageJson = true;
    try {
      const sitePkg = readBoundedJson(sitePkgPath);
      evidence.hasSiteTest = !!sitePkg?.scripts?.test;
      evidence.hasSiteBuild = !!sitePkg?.scripts?.build;
    } catch {
      // Advisory optional site surface — primary Godot check step still runs.
    }
  }

  const reason = evidence.manifestUnreadable
    ? `project.godot present but unreadable (${evidence.manifestUnreadableKind}) — fix the manifest to verify this repo`
    : `Godot project (${evidence.name || 'unnamed'}${evidence.hasVerifyScript ? ', scripts/verify.sh' : ', headless --verify-only'}${evidence.hasSitePackageJson ? ', site/' : ''})`;

  return { score: Math.min(score, 100), reason, evidence };
}

function commands(overrides = {}, evidence = {}) {
  const steps = [];

  steps.push(overrides.check ?? (
    evidence.hasVerifyScript
      ? {
          name: 'check',
          cmd: 'bash',
          args: ['scripts/verify.sh'],
        }
      : {
          name: 'check',
          cmd: 'godot',
          args: ['--headless', '--path', '.', '--quit-after', '45', '--', '--verify-only'],
        }
  ));

  if (overrides.test || evidence.hasSiteTest) {
    steps.push(overrides.test ?? {
      name: 'test',
      cmd: 'npm',
      args: ['--prefix', 'site', 'test'],
      optional: true,
    });
  }

  if (overrides.build || evidence.hasSitePackageJson) {
    steps.push(overrides.build ?? {
      name: 'build',
      cmd: 'npm',
      args: ['--prefix', 'site', 'run', 'build', '--if-present'],
      optional: true,
    });
  }

  return steps.filter(Boolean);
}

function run(repoPath, overrides) {
  const { evidence } = probe(repoPath);
  const steps = commands(overrides, evidence);
  return runSteps(repoPath, steps, { continueOnError: true });
}

export const godotAdapter = { probe, commands, run };
