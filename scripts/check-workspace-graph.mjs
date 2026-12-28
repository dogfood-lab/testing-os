#!/usr/bin/env node
/**
 * check-workspace-graph.mjs — workspace dependency graph gate & topological publisher order.
 *
 * Enforces two invariants across all `packages/*` workspaces:
 *   1. Acyclic production dependency graph (no circular `dependencies` edges).
 *   2. Every bare/scoped package import in workspace source (`dependencies`)
 *      and test (`dependencies` + `devDependencies`) files is declared in that
 *      workspace's own `package.json`.
 *
 * Also provides `--topo-publish` to emit publishable (`private !== true`)
 * workspaces in deterministic topological dependency order (`<name>\t<version>`)
 * so `.github/workflows/release.yml` publishes leaf packages first.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { parse } from '@babel/parser';

const BUILTINS = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
]);

const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.git',
  '.cache',
  '.swarm',
]);

const CODE_EXT_RE = /\.(?:m?[jt]s|cjs)$/;
const TEST_FILE_RE = /\.(?:test|spec)\.(?:m?[jt]s|cjs)$/;

export function loadWorkspaces(repoRoot) {
  const packagesDir = resolve(repoRoot, 'packages');
  if (!existsSync(packagesDir)) return [];

  const entries = readdirSync(packagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const workspaces = [];
  for (const entry of entries) {
    const dir = join(packagesDir, entry.name);
    const pkgPath = join(dir, 'package.json');
    if (!existsSync(pkgPath)) continue;
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    workspaces.push({
      dir,
      dirName: entry.name,
      pkgPath,
      name: pkg.name,
      version: pkg.version,
      private: pkg.private === true,
      pkg,
    });
  }
  return workspaces;
}

/**
 * Find all circular dependency paths across workspace `dependencies`.
 *
 * @param {ReturnType<typeof loadWorkspaces>} workspaces
 * @returns {string[][]}
 */
export function findProductionCycles(workspaces) {
  const byName = new Map(workspaces.map((w) => [w.name, w]));
  const state = new Map(); // 0=unvisited, 1=visiting, 2=visited
  const stack = [];
  const cycles = [];
  const seenKeys = new Set();

  function dfs(name) {
    state.set(name, 1);
    stack.push(name);
    const ws = byName.get(name);
    const deps = Object.keys(ws?.pkg.dependencies ?? {})
      .filter((dep) => byName.has(dep))
      .sort();

    for (const dep of deps) {
      const depState = state.get(dep) ?? 0;
      if (depState === 1) {
        const startIdx = stack.indexOf(dep);
        const cycle = [...stack.slice(startIdx), dep];
        const key = cycle.join(' -> ');
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          cycles.push(cycle);
        }
      } else if (depState === 0) {
        dfs(dep);
      }
    }

    stack.pop();
    state.set(name, 2);
  }

  for (const name of [...byName.keys()].sort()) {
    if ((state.get(name) ?? 0) === 0) {
      dfs(name);
    }
  }
  return cycles;
}

/**
 * Return publishable (`private !== true`) workspaces in deterministic
 * topological dependency order (dependencies before dependents).
 *
 * @param {ReturnType<typeof loadWorkspaces>} workspaces
 * @returns {ReturnType<typeof loadWorkspaces>}
 */
export function topoSortPublishable(workspaces) {
  const publishable = workspaces.filter((w) => !w.private);
  const byName = new Map(publishable.map((w) => [w.name, w]));
  const inDegree = new Map();
  const dependents = new Map();

  for (const ws of publishable) {
    inDegree.set(ws.name, 0);
    dependents.set(ws.name, []);
  }

  for (const ws of publishable) {
    for (const dep of Object.keys(ws.pkg.dependencies ?? {})) {
      if (!byName.has(dep)) continue;
      inDegree.set(ws.name, inDegree.get(ws.name) + 1);
      dependents.get(dep).push(ws.name);
    }
  }

  let wave = [...inDegree.entries()]
    .filter(([, deg]) => deg === 0)
    .map(([name]) => name)
    .sort();

  const ordered = [];
  while (wave.length > 0) {
    const nextWave = [];
    for (const name of wave) {
      ordered.push(byName.get(name));
      for (const dependent of dependents.get(name).sort()) {
        const nextDeg = inDegree.get(dependent) - 1;
        inDegree.set(dependent, nextDeg);
        if (nextDeg === 0) {
          nextWave.push(dependent);
        }
      }
    }
    wave = nextWave.sort();
  }

  if (ordered.length !== publishable.length) {
    const cycles = findProductionCycles(publishable);
    const detail = cycles.map((c) => c.join(' -> ')).join('; ') || 'unknown cycle';
    throw new Error(`[check-workspace-graph] Cannot topologically sort publishable packages due to cycle: ${detail}`);
  }

  return ordered;
}

function packageNameOf(specifier) {
  if (specifier.startsWith('@')) {
    const parts = specifier.split('/');
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier;
  }
  return specifier.split('/')[0];
}

function isRelativeOrBuiltin(specifier) {
  return (
    specifier.startsWith('.') ||
    specifier.startsWith('/') ||
    specifier.startsWith('file:') ||
    specifier.startsWith('data:') ||
    specifier.startsWith('node:') ||
    BUILTINS.has(specifier)
  );
}

function isTestFile(relPath) {
  const normalized = relPath.split(sep).join('/');
  if (TEST_FILE_RE.test(normalized)) return true;
  const segments = normalized.split('/');
  return segments.includes('test') || segments.includes('tests') || segments.includes('__tests__');
}

function listCodeFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('__test_')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      listCodeFiles(full, out);
    } else if (entry.isFile() && CODE_EXT_RE.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function extractImportsFromSource(source, filePath) {
  const ast = parse(source, {
    sourceType: 'unambiguous',
    errorRecovery: true,
    plugins: ['typescript', 'importAttributes', 'decorators-legacy'],
  });

  const imports = [];

  function walk(node, inTryBlock) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child, inTryBlock);
      return;
    }

    if (node.type === 'ImportDeclaration' && node.source?.type === 'StringLiteral') {
      imports.push({ specifier: node.source.value, isDynamic: false, inTryBlock });
    } else if (
      (node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') &&
      node.source?.type === 'StringLiteral'
    ) {
      imports.push({ specifier: node.source.value, isDynamic: false, inTryBlock });
    } else if (node.type === 'CallExpression') {
      const arg0 = node.arguments?.[0];
      if (arg0?.type === 'StringLiteral') {
        if (node.callee?.type === 'Import') {
          imports.push({ specifier: arg0.value, isDynamic: true, inTryBlock });
        } else if (node.callee?.type === 'Identifier' && node.callee.name === 'require') {
          imports.push({ specifier: arg0.value, isDynamic: false, inTryBlock });
        } else if (
          node.callee?.type === 'MemberExpression' &&
          !node.callee.computed &&
          node.callee.object?.type === 'Identifier' &&
          node.callee.object.name === 'require' &&
          node.callee.property?.type === 'Identifier' &&
          node.callee.property.name === 'resolve'
        ) {
          imports.push({ specifier: arg0.value, isDynamic: false, inTryBlock });
        }
      }
    }

    if (node.type === 'TryStatement') {
      walk(node.block, true);
      walk(node.handler, inTryBlock);
      walk(node.finalizer, inTryBlock);
      return;
    }

    for (const [key, value] of Object.entries(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra' || key === 'tokens' || key === 'comments') {
        continue;
      }
      if (value && typeof value === 'object') {
        walk(value, inTryBlock);
      }
    }
  }

  walk(ast.program, false);
  return imports;
}

/**
 * Find undeclared package imports across all workspace source and test files.
 *
 * @param {string} repoRoot
 * @param {ReturnType<typeof loadWorkspaces>} workspaces
 * @returns {Array<{workspace: string, file: string, specifier: string, packageName: string, isTest: boolean}>}
 */
export function findUndeclaredImports(repoRoot, workspaces) {
  const violations = [];

  for (const ws of workspaces) {
    const prodDeclared = new Set([
      ws.name,
      ...Object.keys(ws.pkg.dependencies ?? {}),
      ...Object.keys(ws.pkg.peerDependencies ?? {}),
      ...Object.keys(ws.pkg.optionalDependencies ?? {}),
    ]);
    const testDeclared = new Set([
      ...prodDeclared,
      ...Object.keys(ws.pkg.devDependencies ?? {}),
    ]);

    const files = listCodeFiles(ws.dir).sort();
    for (const absFile of files) {
      const relToWs = relative(ws.dir, absFile);
      const relToRepo = relative(repoRoot, absFile).split(sep).join('/');
      const testFile = isTestFile(relToWs);
      const allowed = testFile ? testDeclared : prodDeclared;
      const source = readFileSync(absFile, 'utf8');

      for (const imp of extractImportsFromSource(source, absFile)) {
        if (isRelativeOrBuiltin(imp.specifier)) continue;
        // Try-guarded dynamic import() is used for intentionally optional
        // runtime integrations (e.g. lazy `await import('xrpl')` in ingest).
        if (imp.isDynamic && imp.inTryBlock) continue;
        const pkgName = packageNameOf(imp.specifier);
        if (!allowed.has(pkgName)) {
          violations.push({
            workspace: ws.name,
            file: relToRepo,
            specifier: imp.specifier,
            packageName: pkgName,
            isTest: testFile,
          });
        }
      }
    }
  }

  return violations;
}

export function checkWorkspaceGraph(repoRoot) {
  const workspaces = loadWorkspaces(repoRoot);
  const cycles = findProductionCycles(workspaces);
  const undeclared = findUndeclaredImports(repoRoot, workspaces);
  return {
    workspaces,
    cycles,
    undeclared,
    ok: cycles.length === 0 && undeclared.length === 0,
  };
}

const USAGE = `Usage:
  node scripts/check-workspace-graph.mjs                  verify zero production cycles and zero undeclared workspace imports
  node scripts/check-workspace-graph.mjs --topo-publish   print publishable packages in topological order (<name>\\t<version>)

Options:
  --topo-publish   emit publishable workspaces in deterministic topological dependency order
  -h, --help       print this help message and exit 0

Exit codes: 0 (valid graph / topological list / help) | 1 (cycle or undeclared import) | 2 (usage error)
`;

const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  let values;
  try {
    ({ values } = parseArgs({
      args: process.argv.slice(2),
      strict: true,
      allowPositionals: false,
      options: {
        'topo-publish': { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    }));
  } catch (err) {
    console.error(`[check-workspace-graph] ${err.message}`);
    console.error('Run `node scripts/check-workspace-graph.mjs --help` for usage.');
    process.exit(2);
  }

  if (values.help) {
    process.stdout.write(USAGE);
    process.exit(0);
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const repoRoot = resolve(here, '..');

  if (values['topo-publish']) {
    try {
      const workspaces = loadWorkspaces(repoRoot);
      const ordered = topoSortPublishable(workspaces);
      for (const ws of ordered) {
        process.stdout.write(`${ws.name}\t${ws.version}\n`);
      }
      process.exit(0);
    } catch (err) {
      console.error(err.message);
      process.exit(1);
    }
  }

  const result = checkWorkspaceGraph(repoRoot);
  if (result.ok) {
    const publishable = topoSortPublishable(result.workspaces);
    console.log(
      `[check-workspace-graph] OK — ${result.workspaces.length} workspaces (${publishable.length} publishable), 0 production cycles, 0 undeclared imports.`
    );
    process.exit(0);
  }

  if (result.cycles.length > 0) {
    console.error(`[check-workspace-graph] Found ${result.cycles.length} circular production dependency cycle(s):`);
    for (const cycle of result.cycles) {
      console.error(`  - ${cycle.join(' -> ')}`);
    }
  }
  if (result.undeclared.length > 0) {
    console.error(`[check-workspace-graph] Found ${result.undeclared.length} undeclared import(s):`);
    for (const v of result.undeclared) {
      const field = v.isTest ? 'dependencies or devDependencies' : 'dependencies';
      console.error(`  - ${v.file}: imports "${v.specifier}" (${v.packageName} not in ${v.workspace} ${field})`);
    }
  }
  process.exit(1);
}
