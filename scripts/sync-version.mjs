#!/usr/bin/env node
/**
 * sync-version.mjs — stamp the current workspace version into README.md and
 * package-lock.json.
 *
 * Why: the README carries a prominent "vX.Y.Z — N tests, ..." line just under
 * the badges, and `package-lock.json` carries the version twice (top-level and
 * `packages.""`). Historically (pre-v4.4) the README was hand-edited every
 * release, and at the v4.3.0 → v4.4.0 bump it drifted (INF-B-001). The
 * lockfile drift caught here in v1.1.1 (F-178611-015) shipped `1.0.0` while
 * `package.json` was `1.1.1` because no install ran between bumps. This script
 * is the single source of truth — root `package.json` is authoritative, README
 * and lockfile version fields are generated.
 *
 * Contract:
 *   README.md
 *     - Must contain a single block delimited by
 *       <!-- version:start --> ... <!-- version:end -->.
 *     - That block is replaced wholesale. Any hand-edits inside it are lost.
 *     - Everything outside the block (tests count, package count, mode count,
 *       short descriptor) is preserved — we only rewrite the vX.Y.Z token.
 *
 *   package-lock.json
 *     - Must be lockfileVersion 3 (npm 7+).
 *     - Two version fields are kept in sync with package.json:
 *         (a) top-level `version`
 *         (b) `packages[""].version` (the workspace-root entry)
 *     - Other lockfile fields are untouched. Re-serialised with 2-space indent
 *       + trailing newline (npm's default) so `npm install` won't churn the
 *       file on next run.
 *
 * Usage:
 *   node scripts/sync-version.mjs           # rewrite if drifted
 *   node scripts/sync-version.mjs --check   # exit non-zero if drifted (CI gate)
 *
 *   docker/Dockerfile
 *     - The `ARG ATLAS_VERSION=X.Y.Z` default, so a local image build installs
 *       the version this tree is at. The release job passes the arg itself.
 *     - Absent (a fixture root) is tolerated.
 *
 * Invoked automatically via npm `prebuild` so `npm run build` at the repo root
 * always refreshes README + lockfile before producing artifacts.
 *
 * Programmatic API (for tests):
 *   import { syncVersion } from './sync-version.mjs';
 *   const result = syncVersion({ repoRoot, check: false });
 *   // result = { version, readme: 'in-sync'|'updated'|'drift', lockfile: ... }
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const VERSION_BLOCK_START = '<!-- version:start -->';
const VERSION_BLOCK_END = '<!-- version:end -->';
const VERSION_TOKEN_REGEX = /v\d+\.\d+\.\d+(?:-[\w.]+)?/;
const TRANSLATED_README_REGEX = /^README\.[A-Za-z0-9_-]+\.md$/;

/**
 * Run the sync. Pure-ish — mutates the filesystem only when `check` is false
 * and a drift exists. Returns a summary object so callers (CLI + tests) can
 * inspect what happened without re-reading the files.
 *
 * @param {Object} opts
 * @param {string} opts.repoRoot - absolute path to repo root
 * @param {boolean} opts.check   - if true, never write; throw on drift
 * @returns {{version: string, readme: 'in-sync'|'updated', translatedReadmes: 'in-sync'|'updated'|'absent', updatedTranslatedReadmes: string[], lockfile: 'in-sync'|'updated'|'absent', dockerfile: 'in-sync'|'updated'|'absent', workspaces: 'in-sync'|'updated'|'absent', updatedWorkspaces: string[]}}
 */
export function syncVersion({ repoRoot, check = false }) {
  const pkgPath = resolve(repoRoot, 'package.json');
  const readmePath = resolve(repoRoot, 'README.md');
  const lockPath = resolve(repoRoot, 'package-lock.json');

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const version = pkg.version;
  if (!version) {
    throw new Error('[sync-version] root package.json has no version field');
  }

  const readmeStatus = syncReadme({ readmePath, label: 'README.md', version, check });
  const translated = syncTranslatedReadmes({ repoRoot, version, check });
  const lockfileStatus = syncLockfile({ lockPath, version, check });
  const dockerfileStatus = syncDockerfile({ dockerfilePath: resolve(repoRoot, 'docker', 'Dockerfile'), version, check });
  const workspaceSync = syncWorkspaceManifests({ repoRoot, version, check });

  return {
    version,
    readme: readmeStatus,
    translatedReadmes: translated.status,
    updatedTranslatedReadmes: translated.updatedFiles,
    lockfile: lockfileStatus,
    dockerfile: dockerfileStatus,
    workspaces: workspaceSync.status,
    updatedWorkspaces: workspaceSync.updatedFiles,
  };
}

function syncTranslatedReadmes({ repoRoot, version, check }) {
  const names = readdirSync(repoRoot)
    .filter((name) => TRANSLATED_README_REGEX.test(name))
    .sort();
  if (names.length === 0) {
    return { status: 'absent', updatedFiles: [] };
  }
  const updatedFiles = [];
  for (const name of names) {
    const st = syncReadme({
      readmePath: resolve(repoRoot, name),
      label: name,
      version,
      check,
    });
    if (st === 'updated') updatedFiles.push(name);
  }
  return {
    status: updatedFiles.length > 0 ? 'updated' : 'in-sync',
    updatedFiles,
  };
}

function syncReadme({ readmePath, label = 'README.md', version, check }) {
  const readme = readFileSync(readmePath, 'utf8');
  const startIdx = readme.indexOf(VERSION_BLOCK_START);
  const endIdx = readme.indexOf(VERSION_BLOCK_END);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(
      `[sync-version] ${label} is missing the ${VERSION_BLOCK_START} / ${VERSION_BLOCK_END} block.\n` +
        `Add one around the "v${version} — ..." line so this script can keep it current.`
    );
  }

  const before = readme.slice(0, startIdx + VERSION_BLOCK_START.length);
  const after = readme.slice(endIdx);
  const inner = readme.slice(startIdx + VERSION_BLOCK_START.length, endIdx);

  // F-c03b121c: the block's contract is exactly ONE stampable token.
  // VERSION_TOKEN_REGEX is single-match, so with two tokens present only the
  // FIRST would be stamped/validated — a compound line like
  // "v1.8.0 — supersedes v1.7.0" would ship the second token stale forever
  // while --check stayed green (or clobber a historical mention on stamp).
  // Assert the invariant loudly instead of leaving an unvalidated bystander.
  const tokens = inner.match(new RegExp(VERSION_TOKEN_REGEX.source, 'g')) ?? [];
  if (tokens.length === 0) {
    throw new Error(`[sync-version] ${label} version block does not contain a vX.Y.Z token to replace.`);
  }
  if (tokens.length > 1) {
    throw new Error(
      `[sync-version] ${label} version block contains ${tokens.length} vX.Y.Z tokens (${tokens.join(', ')}) — the block's contract is exactly ONE stampable token; extra tokens would go stale unvalidated. Move historical version mentions outside the version block.`
    );
  }
  const nextInner = inner.replace(VERSION_TOKEN_REGEX, `v${version}`);

  if (nextInner === inner) return 'in-sync';

  if (check) {
    throw new DriftError(
      `[sync-version] ${label} is stale. Expected v${version} but block contains a different version.\n` +
        `Run: node scripts/sync-version.mjs`
    );
  }

  writeFileSync(readmePath, before + nextInner + after);
  return 'updated';
}

function syncLockfile({ lockPath, version, check }) {
  let raw;
  try {
    raw = readFileSync(lockPath, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return 'absent';
    throw err;
  }

  const lock = JSON.parse(raw);

  // Field (a): top-level version.
  // Field (b): packages[""].version — the workspace-root entry, present in
  // lockfileVersion 2+. Older v1 lockfiles don't have it; tolerate that.
  const topDrift = lock.version !== version;
  const rootEntry = lock.packages?.[''];
  const rootDrift = rootEntry !== undefined && rootEntry.version !== version;

  if (!topDrift && !rootDrift) return 'in-sync';

  if (check) {
    throw new DriftError(
      `[sync-version] package-lock.json is stale.\n` +
        `  package.json:                ${version}\n` +
        `  package-lock.json version:   ${lock.version}\n` +
        `  package-lock.json packages."" version: ${rootEntry?.version ?? '<absent>'}\n` +
        `Run: node scripts/sync-version.mjs (or 'npm install' to regenerate fully).`
    );
  }

  if (topDrift) lock.version = version;
  if (rootDrift) rootEntry.version = version;

  // npm writes lockfiles with 2-space indent + trailing newline. Match it so
  // a subsequent `npm install` doesn't reformat and dirty the working tree.
  writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
  return 'updated';
}

const DOCKER_ARG_REGEX = /^ARG ATLAS_VERSION=(\S*)$/m;

function syncDockerfile({ dockerfilePath, version, check }) {
  let text;
  try {
    text = readFileSync(dockerfilePath, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return 'absent';
    throw err;
  }
  const match = DOCKER_ARG_REGEX.exec(text);
  if (!match) {
    throw new Error('[sync-version] docker/Dockerfile has no `ARG ATLAS_VERSION=<version>` line to keep current.');
  }
  if (match[1] === version) return 'in-sync';
  if (check) {
    throw new DriftError(
      `[sync-version] docker/Dockerfile is stale. Expected ARG ATLAS_VERSION=${version} but found ${match[1] || '<empty>'}.\n` +
        `Run: node scripts/sync-version.mjs`
    );
  }
  writeFileSync(dockerfilePath, text.replace(DOCKER_ARG_REGEX, `ARG ATLAS_VERSION=${version}`));
  return 'updated';
}

const INTERNAL_SCOPE_PREFIX = '@dogfood-lab/';

function syncWorkspaceManifests({ repoRoot, version, check }) {
  const packagesDir = resolve(repoRoot, 'packages');
  let entries;
  try {
    entries = readdirSync(packagesDir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return { status: 'absent', updatedFiles: [] };
    throw err;
  }

  const expectedRange = `^${version}`;
  const dirs = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const drifts = [];
  const pendingWrites = [];

  for (const dirName of dirs) {
    const relPath = `packages/${dirName}/package.json`;
    const manifestPath = resolve(packagesDir, dirName, 'package.json');
    if (!existsSync(manifestPath)) continue;

    const raw = readFileSync(manifestPath, 'utf8');
    const pkg = JSON.parse(raw);
    if (pkg.private === true) continue;

    let changed = false;
    if (pkg.version !== version) {
      drifts.push(`  ${relPath}: version is ${pkg.version} (expected ${version})`);
      pkg.version = version;
      changed = true;
    }

    if (pkg.dependencies && typeof pkg.dependencies === 'object') {
      for (const depName of Object.keys(pkg.dependencies).sort()) {
        if (!depName.startsWith(INTERNAL_SCOPE_PREFIX)) continue;
        if (pkg.dependencies[depName] !== expectedRange) {
          drifts.push(
            `  ${relPath}: dependencies.${depName} is ${pkg.dependencies[depName]} (expected ${expectedRange})`
          );
          pkg.dependencies[depName] = expectedRange;
          changed = true;
        }
      }
    }

    if (changed) {
      const eol = raw.includes('\r\n') ? '\r\n' : '\n';
      const serialized = JSON.stringify(pkg, null, 2).replace(/\n/g, eol) + eol;
      pendingWrites.push({ manifestPath, relPath, serialized });
    }
  }

  if (drifts.length === 0) {
    return { status: 'in-sync', updatedFiles: [] };
  }

  if (check) {
    throw new DriftError(
      `[sync-version] Workspace manifests are stale (expected version ${version} and internal range ${expectedRange}):\n` +
        `${drifts.join('\n')}\n` +
        `Run: node scripts/sync-version.mjs`
    );
  }

  const updatedFiles = [];
  for (const { manifestPath, relPath, serialized } of pendingWrites) {
    writeFileSync(manifestPath, serialized);
    updatedFiles.push(relPath);
  }
  return { status: 'updated', updatedFiles };
}

/** Sentinel so the CLI can exit 1 on drift but other errors exit 2. */
export class DriftError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DriftError';
  }
}

const USAGE = `Usage:
  node scripts/sync-version.mjs           rewrite README.md, README.*.md, package-lock.json, and docker/Dockerfile if drifted
  node scripts/sync-version.mjs --check   exit 1 if drifted without modifying files

Options:
  --check       verify files match root package.json without writing
  -h, --help    print this help message and exit 0

Exit codes: 0 (in sync / updated / help) | 1 (drift detected under --check) | 2 (usage or unexpected error)
`;

// F-W1-CI-007: CLI entry — only run when invoked directly, not when imported
// by tests. Previous heuristic compared `resolve(fileURLToPath(import.meta.url))`
// to `resolve(process.argv[1])`. That mostly works but is the same fragile
// path-string class apply-finding-migration.mjs already fixed in W31-BACK-001:
// on Windows the two strings can disagree on drive-letter casing or 8.3 vs
// long-name resolution and the entry block silently no-ops.
// `pathToFileURL(process.argv[1]).href` is the canonical cross-platform
// "is this script the entrypoint" pattern.
const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  let values;
  try {
    ({ values } = parseArgs({
      args: process.argv.slice(2),
      strict: true,
      allowPositionals: false,
      options: {
        check: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    }));
  } catch (err) {
    console.error(`[sync-version] ${err.message}`);
    console.error('Run `node scripts/sync-version.mjs --help` for usage.');
    process.exit(2);
  }

  if (values.help) {
    process.stdout.write(USAGE);
    process.exit(0);
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const repoRoot = resolve(here, '..');
  const check = values.check;

  try {
    const result = syncVersion({ repoRoot, check });
    if (check) {
      console.log(
        `[sync-version] OK at v${result.version} (README: ${result.readme}, README.*: ${result.translatedReadmes}, lockfile: ${result.lockfile}, Dockerfile: ${result.dockerfile}, workspaces: ${result.workspaces}).`
      );
    } else {
      const changed = [
        result.readme === 'updated' ? 'README.md' : null,
        ...(result.updatedTranslatedReadmes ?? []),
        result.lockfile === 'updated' ? 'package-lock.json' : null,
        result.dockerfile === 'updated' ? 'docker/Dockerfile' : null,
        ...(result.updatedWorkspaces ?? []),
      ].filter(Boolean);
      if (changed.length === 0) {
        console.log(`[sync-version] Already in sync at v${result.version}.`);
      } else {
        console.log(`[sync-version] Stamped v${result.version} into ${changed.join(', ')}.`);
      }
    }
    process.exit(0);
  } catch (err) {
    console.error(err.message);
    process.exit(err instanceof DriftError ? 1 : 2);
  }
}
