import { commandLines } from '../core/commands.js';
import { loadsManifest } from '../core/languages.js';
import { isOwnTest, isTestFile, isTestMaterial, testedStem } from '../core/landings.js';
import { isSmokeTest } from '../core/test-names.js';
import { ENGINE } from './engine.js';
import { runnerMayRun } from './test-gaps.js';
import { isNamedTest, testReachOf } from './test-reach.js';
import { roleFor } from './templates.js';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byPath = (a, b) => cmp(a.path, b.path);

// The artifact describes the tree minus atlas/. Every list below, and every
// count, is over that set. The directory cannot record a stable hash of
// itself, and a count that includes it changes on the commit that lands it.
function inAtlas(path) {
  return path === 'atlas' || path.startsWith('atlas/');
}

function keep(items) {
  return items.filter((item) => !inAtlas(item.path));
}

// A site read as a declared dependency because a local module shares its name
// resolved, but to nothing this map can open, so it is counted apart: the
// page says how many imports name dependencies that are not installed here.
// A site that names a path outside the repository is counted apart as well,
// since what it loads is on one machine's disk and the map never looks.
function siteCounts(files) {
  let unresolved = 0;
  let resolved = 0;
  let externals = 0;
  let outside = 0;
  const externalNames = new Set();
  const named = [];
  for (const file of files) {
    if (!Array.isArray(file.imports)) continue;
    for (const site of file.imports) {
      const outcome = site.resolved?.outcome;
      if (outcome === 'manifest') continue;
      if (outcome === 'file' || outcome === 'boundary' || outcome === 'external') resolved += 1;
      else {
        unresolved += 1;
        named.push(unresolvedEntry(file.path, site));
      }
      if (site.resolved?.declared) {
        externals += 1;
        externalNames.add(site.specifier.split('.')[0]);
      }
      if (site.resolved?.outside) outside += 1;
    }
  }
  named.sort((a, b) => cmp(a.path, b.path) || (a.line ?? 0) - (b.line ?? 0));
  return { unresolved, resolved, externals, externalNames: [...externalNames].sort(), outside, named: named.slice(0, UNRESOLVED_NAMED).map(({ line, ...rest }) => rest) };
}

// How many of a part's unresolved sites the map names, with why; the rest
// are counted.
const UNRESOLVED_NAMED = 3;

// Why a site did not resolve, in the words the page uses: an undeclared
// package a file probes for or loads if it is there, an import of a path a
// build generates (.next/, dist/), one of a path the repository does not
// hold, or one built at run time. The sidecar words a re-read's sites the
// same way.
export function unresolvedEntry(path, site) {
  const reason = site.resolved?.reason ?? 'unresolved';
  const entry = { line: site.line, path, specifier: site.kind === 'dynamic' ? null : site.specifier };
  if (reason === 'undeclared-package') entry.why = site.locates ? 'probe' : site.optional ? 'optional' : 'undeclared';
  else if (site.kind === 'dynamic') entry.why = 'dynamic';
  else if (reason === 'build-output-without-source' || /(^|\/)\.?(next|nuxt|svelte-kit|astro|dist|build|out)\//.test(site.specifier)) entry.why = 'generated';
  else if (reason === 'not-tracked' || reason === 'module-not-found') entry.why = 'missing';
  else if (reason === 'python-module-not-found') entry.why = 'unplaced';
  else if (reason === 'workspace-member-not-found' || reason === 'workspace-export-unresolved' || reason === 'local-package-not-found') entry.why = 'member';
  else entry.why = 'other';
  return entry;
}

// Reads and writes whose path is built at run time name no place, so the map
// can only count them, and so do those that go to the directory the code is
// run in or to the home directory, which are the caller's places. Test material is left out for the reason landings leave
// it out: what it names is a temporary copy, not the repository.
//
// A command handed to a child process whose program or arguments are built at
// run time is not followed either. Tests are counted here: a test that runs a
// script it builds the command for is how a part goes untested unseen. How
// many of them are in tests is counted apart, since a suite spawning the
// command it tests is most of them in a repository with a CLI.
function dynamicCounts(files) {
  let reads = 0;
  let writes = 0;
  let spawns = 0;
  let spawnsInTests = 0;
  let outsideReads = 0;
  let outsideWrites = 0;
  let userDataReads = 0;
  let userDataWrites = 0;
  // Where the caller's places a part's code writes and reads go, when the
  // reading knows (core/landings.js whereSet), by the set of places.
  const where = new Map();
  for (const file of files) {
    spawns += file.dynamicSpawns ?? 0;
    if (isTestFile(file.path)) spawnsInTests += file.dynamicSpawns ?? 0;
    if (isTestMaterial(file.path)) continue;
    reads += file.dynamicReads ?? 0;
    writes += file.dynamicWrites ?? 0;
    outsideReads += file.outsideReads ?? 0;
    outsideWrites += file.outsideWrites ?? 0;
    for (const site of file.outsideWhere ?? []) {
      const key = site.where.join('\0');
      if (!where.has(key)) where.set(key, { reads: 0, where: [...site.where], writes: 0 });
      where.get(key)[site.kind === 'write' ? 'writes' : 'reads'] += 1;
    }
    userDataReads += file.userDataReads ?? 0;
    userDataWrites += file.userDataWrites ?? 0;
  }
  const outsidePlaces = [...where.entries()].sort(([a], [b]) => cmp(a, b)).map(([, entry]) => entry);
  return { outsidePlaces, outsideReads, outsideWrites, reads, spawns, spawnsInTests, userDataReads, userDataWrites, writes };
}

function resolvedFiles(file) {
  if (!Array.isArray(file.imports)) return { files: [], boundaries: [] };
  const files = [];
  const boundaries = [];
  for (const site of file.imports) {
    // A test that loads package.json for the version tests no part by it.
    if (site.resolved?.outcome === 'file' && !loadsManifest(site)) files.push(site.resolved.path);
    else if (site.resolved?.outcome === 'boundary') boundaries.push(site.resolved.boundary);
  }
  return { files, boundaries };
}

/**
 * How many test files reach each part: a test file, by name, that imports a
 * file of the part, or imports a file that imports one, or is the own test of
 * a file of the part (tests/test_trainer.py for backpropagate/trainer.py),
 * which is what a test named for a file tests even when its import could not
 * be resolved. A test that runs a file as a child process, with the command
 * written out in full (spawnSync('node', ['scripts/gate.mjs'])), reaches it as
 * surely as one that imports it (the core records those as spawns), and the
 * file's imports are followed the same one hop. This is counted here, where
 * the resolved imports are still in hand. A test file reached is not the
 * part's code under test, so it counts only as the hop, not as the part.
 */
function testReach(mapped) {
  const all = [...mapped.boundaries.flatMap((boundary) => boundary.files), ...mapped.unassigned, ...mapped.overlaps]
    .filter((file) => !inAtlas(file.path));
  const byPath = new Map(all.map((file) => [file.path, file]));
  const boundaryOf = new Map();
  for (const boundary of mapped.boundaries) for (const file of boundary.files) boundaryOf.set(file.path, boundary.name);
  // A GDScript test runner's suite is a test by what it extends, and a
  // test_ script by what it does (core/script-tests.js).
  const isTest = (file) => isTestFile(file.path) || file.testSuite === true || file.scriptTest === true;
  const tests = all.filter(isTest);
  const byStem = new Map();
  for (const file of all) {
    if (isTest(file) || !boundaryOf.has(file.path)) continue;
    const base = file.path.slice(file.path.lastIndexOf('/') + 1);
    const stem = base.includes('.') ? base.slice(0, base.lastIndexOf('.')) : base;
    if (!byStem.has(stem)) byStem.set(stem, []);
    byStem.get(stem).push(file.path);
  }
  const testedBy = new Map();
  const imported = new Set();
  // The parts a test reaches from the given files, one hop past each.
  const partsFrom = (test, direct) => {
    const parts = new Set(direct.boundaries);
    const reached = new Set(direct.files);
    for (const path of direct.files) {
      const hop = byPath.get(path);
      if (!hop) continue;
      const next = resolvedFiles(hop);
      for (const target of next.files) reached.add(target);
      for (const boundary of next.boundaries) parts.add(boundary);
    }
    for (const path of reached) {
      if (path !== test.path && !isTestFile(path) && boundaryOf.has(path)) parts.add(boundaryOf.get(path));
    }
    return parts;
  };
  for (const test of tests) {
    const byImport = partsFrom(test, resolvedFiles(test));
    for (const path of byStem.get(testedStem(test.path)) ?? []) if (isOwnTest(test.path, path)) byImport.add(boundaryOf.get(path));
    const bySpawn = partsFrom(test, { files: [...(test.spawns ?? [])], boundaries: [] });
    for (const part of byImport) imported.add(part);
    for (const part of new Set([...byImport, ...bySpawn])) testedBy.set(part, (testedBy.get(part) ?? 0) + 1);
  }
  // A file that holds its own unit tests (a Rust #[cfg(test)] module) is a
  // test of the part it is in, and a test file, though not one by name.
  const inside = all.filter((file) => file.testsInside && !isTestFile(file.path) && boundaryOf.has(file.path));
  const insideParts = new Set();
  for (const file of inside) {
    const part = boundaryOf.get(file.path);
    insideParts.add(part);
    testedBy.set(part, (testedBy.get(part) ?? 0) + 1);
  }
  // A part no test imports that a test runs as a child process is touched
  // only through that spawn, which the page says, and so is one only the
  // unit tests in its own files test.
  // A package's own test script a workflow runs (npm test in its
  // directory) tests the part holding its manifest, though no test file
  // imports it.
  const scriptParts = new Set();
  for (const door of mapped.doors ?? []) {
    if (door.kind || door.parseError) continue;
    for (const dir of door.testScripts ?? []) {
      const part = boundaryOf.get(dir === '' ? 'package.json' : `${dir}/package.json`);
      if (part != null) scriptParts.add(part);
    }
  }
  for (const part of scriptParts) if (!testedBy.has(part)) testedBy.set(part, 1);
  const throughSpawn = new Set([...testedBy.keys()].filter((part) => !imported.has(part) && !insideParts.has(part) && !scriptParts.has(part)));
  const testedInside = new Set([...insideParts].filter((part) => !imported.has(part)));
  const testedByScript = new Set([...scriptParts].filter((part) => !imported.has(part) && !insideParts.has(part)));
  return { testFiles: tests.length + inside.length, testedBy, throughSpawn, testedInside, testedByScript };
}

// The frameworks a part's code imports that decide what kind of code it is,
// and so which test runner a suggestion names (adapter/test-kinds.js): the
// Model Context Protocol SDK in JavaScript (@modelcontextprotocol/sdk),
// Python (mcp, fastmcp) or Rust (rmcp); Tauri's API; and the VS Code API.
const FRAMEWORKS = [
  { name: 'mcp', test: (specifier) => /^@modelcontextprotocol\/sdk(?:\/|$)|^(?:mcp|fastmcp|rmcp)(?:[.:]|$)/.test(specifier) },
  { name: 'tauri', test: (specifier) => /^@tauri-apps\/api(?:\/|$)|^tauri(?:::|$)/.test(specifier) },
  { name: 'vscode', test: (specifier) => specifier === 'vscode' },
];

function frameworks(files) {
  const out = new Set();
  for (const file of files) {
    if (!Array.isArray(file.imports) || isTestFile(file.path)) continue;
    for (const site of file.imports) {
      if (typeof site.specifier !== 'string') continue;
      for (const framework of FRAMEWORKS) if (framework.test(site.specifier)) out.add(framework.name);
    }
  }
  return [...out].sort();
}

/**
 * What the workflows' tests do, from every path their steps run rather than
 * the list each door keeps: for each part, the runners whose tests reach it
 * or sit in it, and the test files, by name, that no workflow runs. A test
 * run by a directory or glob a step hands its runner is run.
 */
function ciTests(mapped, listed) {
  const workflows = (mapped.doors ?? []).filter((door) => !door.kind && !door.parseError);
  const boundaryOf = new Map();
  for (const boundary of listed.boundaries) for (const file of boundary.files) boundaryOf.set(file.path, boundary.name);
  const runners = new Map();
  const credit = (part, runner) => {
    if (part == null) return;
    if (!runners.has(part)) runners.set(part, new Set());
    runners.get(part).add(runner);
  };
  for (const door of workflows) {
    for (const run of door.testPaths ?? []) {
      const tests = run.paths.filter((path) => !inAtlas(path));
      for (const path of tests) credit(boundaryOf.get(path), run.runner);
      // A file a test only names is not one the runner is known to reach.
      const reached = testReachOf(listed, { tests });
      for (const [path, fact] of reached.files) if (fact.kind !== 'names') credit(boundaryOf.get(path), run.runner);
      for (const [part, fact] of reached.parts) if (fact.kind !== 'names') credit(part, run.runner);
    }
  }
  const ran = workflows.flatMap((door) => door.ranPaths ?? []);
  const exact = new Set(ran.filter((run) => !run.endsWith('/')));
  const dirs = [...new Set(ran.filter((run) => run.endsWith('/')))];
  const files = [...listed.boundaries.flatMap((boundary) => boundary.files), ...listed.overlaps, ...listed.unassigned];
  // A run of '' is the whole repository, a runner started at its root.
  const covered = (path) => exact.has(path) || exact.has('') || dirs.some((dir) => path.startsWith(dir));
  // A runner Atlas names from its command alone lists none of the files it
  // runs (Playwright over the directory its configuration names): a test
  // file it may run is not one no workflow runs.
  const unlisted = [...new Set(workflows.flatMap((door) => (door.tests ?? []).filter((run) => run.runner != null && run.files == null).map((run) => run.runner)))];
  const mayRun = (file) => unlisted.some((runner) => runnerMayRun(runner, file.path, file.testFramework ?? null));
  const notRun = files.filter((file) => isNamedTest(file) && !covered(file.path) && !mayRun(file)).map((file) => file.path).sort();
  // A test file no workflow runs because a runner's own configuration
  // excludes it, with that configuration: left out on purpose.
  const leftOut = new Map();
  for (const door of workflows) for (const entry of door.testsLeftOut ?? []) if (!leftOut.has(entry.path)) leftOut.set(entry.path, entry.config);
  const unrun = new Set(notRun);
  return { runners, notRun, leftOut: [...leftOut].filter(([path]) => unrun.has(path)).map(([path, config]) => ({ path, config })).sort((a, b) => cmp(a.path, b.path)) };
}

// A boundary file may leave a role out; the role is then derived from the
// files, the same way init derives the one it writes.
export function buildArtifact(mapped, commit) {
  const tested = testReach(mapped);
  const boundaries = mapped.boundaries.map((boundary) => {
    const files = keep(boundary.files);
    const sites = siteCounts(files);
    const dynamic = dynamicCounts(files);
    const named = sites.externals > 0 ? { externalNames: sites.externalNames } : {};
    const outside = {
      ...(sites.outside > 0 ? { outsideImports: sites.outside } : {}),
      ...(dynamic.outsideReads > 0 ? { outsideReads: dynamic.outsideReads } : {}),
      ...(dynamic.outsideWrites > 0 ? { outsideWrites: dynamic.outsideWrites } : {}),
      ...(dynamic.outsidePlaces.length > 0 ? { outsidePlaces: dynamic.outsidePlaces } : {}),
      ...(dynamic.userDataReads > 0 ? { userDataReads: dynamic.userDataReads } : {}),
      ...(dynamic.userDataWrites > 0 ? { userDataWrites: dynamic.userDataWrites } : {}),
    };
    const used = frameworks(files);
    return {
      ...named,
      ...outside,
      ...(used.length > 0 ? { frameworks: used } : {}),
      dynamicReads: dynamic.reads,
      dynamicSpawns: dynamic.spawns,
      dynamicSpawnsInTests: dynamic.spawnsInTests,
      dynamicWrites: dynamic.writes,
      entryPoints: [...boundary.entryPoints].filter((path) => !inAtlas(path)).sort(),
      externals: sites.externals,
      files: files.map(carryFile).sort(byPath),
      globs: [...boundary.globs].sort(),
      importConfidence: sites.unresolved > sites.resolved ? 'low' : 'full',
      name: boundary.name,
      origin: boundary.origin,
      role: boundary.role ?? roleFor(files.map((file) => file.path), { manifest: boundary.holdsManifest === true }),
      testedBy: tested.testedBy.get(boundary.name) ?? 0,
      ...(tested.testedInside.has(boundary.name) ? { testedInside: true } : {}),
      ...(tested.throughSpawn.has(boundary.name) ? { testedThroughSpawn: true } : {}),
      ...(tested.testedByScript.has(boundary.name) ? { testedByScript: true } : {}),
      unresolvedSites: sites.unresolved,
      ...(sites.named.length > 0 ? { unresolvedNamed: sites.named } : {}),
    };
  });
  const overlaps = keep(mapped.overlaps)
    .map((overlap) => ({ ...carryFile(overlap), boundaries: [...overlap.boundaries].sort() }))
    .sort(byPath);
  const unassigned = keep(mapped.unassigned).map(carryFile).sort(byPath);
  const tracked = boundaries.reduce((sum, boundary) => sum + boundary.files.length, 0) + overlaps.length + unassigned.length;
  const ci = ciTests(mapped, { boundaries, overlaps, unassigned });
  for (const boundary of boundaries) if (ci.runners.has(boundary.name)) boundary.testRunners = [...ci.runners.get(boundary.name)].sort();
  const notRun = ci.notRun.filter((path) => !(mapped.collectIgnored ?? []).includes(path));
  return {
    boundaries,
    ...(mapped.collectIgnored?.length > 0 ? { collectIgnored: mapped.collectIgnored.filter((path) => !inAtlas(path)) } : {}),
    // One manifest can declare several commands, so a door sorts by its file
    // and then its name.
    doors: (mapped.doors ?? []).map(carryDoor).sort((a, b) => cmp(a.file, b.file) || cmp(a.name, b.name) || cmp(a.kind ?? '', b.kind ?? '')),
    edges: mapped.edges.map((edge) => ({ from: edge.from, kind: edge.kind, to: edge.to, ...(edge.fromTests ? { fromTests: true } : {}), ...(edge.routes ? { routes: edge.routes } : {}) })),
    // The version that made the map, beside the commit it was made from: the
    // adopters pin many versions, and a map read later has to say which one
    // drew it. It is the same for every map one version makes, so a map
    // stays byte for byte the same at one commit.
    engine: ENGINE,
    generatedFrom: { commit, tracked },
    landings: carryLandings(mapped.landings ?? []),
    overlaps,
    submodules: [...mapped.submodules].sort(),
    symlinks: mapped.symlinks.filter((link) => !inAtlas(link.path)).map((link) => ({ path: link.path, target: link.target })).sort(byPath),
    testFiles: tested.testFiles,
    ...(notRun.length > 0 ? { testsNotRun: notRun } : {}),
    ...(ci.leftOut.some((entry) => notRun.includes(entry.path)) ? { testsLeftOut: ci.leftOut.filter((entry) => notRun.includes(entry.path)) } : {}),
    unassigned,
    ...(mapped.unseen?.length > 0 ? { unseen: mapped.unseen.map(carryUnseen) } : {}),
    ...(mapped.workspaces?.length > 0 ? { workspaces: mapped.workspaces.filter((dir) => !inAtlas(dir)) } : {}),
    // That the package facts below were computed, even when the repository has
    // no package.json and so none of their keys (sidecar/consumers.js reads it).
    ...(mapped.packageFacts ? { packageFacts: mapped.packageFacts } : {}),
    // What the repository's package.json files declare, what a door publishes,
    // and the role of each manifest (core/package-facts.js): this
    // repository's facts alone, joined with others' only when a question asks.
    ...(mapped.manifests?.length > 0
      ? {
        manifests: mapped.manifests.map((entry) => ({ ...entry })),
        packageDependencies: mapped.packageDependencies.map((entry) => ({ ...entry })),
        packagesPublished: mapped.packagesPublished.map((entry) => ({ ...entry, doors: [...entry.doors] })),
      }
      : {}),
  };
}

// The order of work is carried only where the core recorded it: the files a
// door runs and the files they call into. Exported names are carried for
// every file that has one, and so are the files a file imports, so a reader
// of one file can be told what it imports and what imports it.
function carryFile(file) {
  const out = { hash: file.hash, path: file.path };
  if (file.exports) out.exports = [...file.exports];
  // A file the parser could not read has no imports to list, which is not
  // the same as importing nothing; it is marked so a reader is not told so,
  // with the construct the parser stopped on when it is one of the known ones.
  if (file.parseError) out.parseError = true;
  if (file.noStatements) out.noStatements = true;
  if (file.testsInside) out.testsInside = true;
  if (file.testSuite) out.testSuite = true;
  if (file.scriptTest) out.scriptTest = true;
  if (file.selfRun) out.selfRun = { ...file.selfRun };
  // A Python file by pytest's own naming and collection convention
  // (test_*.py or *_test.py with a def test_... function), left apart from
  // testFramework below: a runner Atlas cannot see still may be the one
  // that runs it (tox, through a pytest it configures), so this is read
  // only where nothing else explains a file no workflow runs
  // (adapter/test-gaps.js notRunRule, testing-os#161).
  if (file.pytestStyle) out.pytestStyle = true;
  if (file.failurePaths?.length > 0) out.failurePaths = file.failurePaths.map((site) => ({ ...site }));
  // The framework a test file is written for, by what it imports: the runner
  // that would run it where no workflow does.
  const framework = isTestFile(file.path) || file.testSuite || file.scriptTest ? testFramework(file) : null;
  if (framework) out.testFramework = framework;
  // What a test runs as a child process, and which of those it runs by the
  // name a manifest installs them as: a test reaches them by running them.
  // A smoke test by its name is a test here too.
  if ((isTestFile(file.path) || file.testSuite || file.scriptTest || isSmokeTest(file.path)) && file.spawns?.length > 0) {
    out.spawns = file.spawns.filter((path) => !inAtlas(path));
    if (file.spawnsInstalled?.length > 0) out.spawnsInstalled = file.spawnsInstalled.filter((path) => !inAtlas(path));
  }
  // The code files a test names in a string by a way the map cannot follow
  // to an import or a run (core/mentions.js): it may run them.
  const names = (file.names ?? []).filter((path) => !inAtlas(path));
  if (names.length > 0) out.names = names;
  if (file.reexportsOnly) out.reexportsOnly = true;
  if (file.buildScript) out.buildScript = true;
  // The root of the library a Rust binary uses from its own package.
  if (file.library && !inAtlas(file.library)) out.library = file.library;
  if (file.constantOnly) out.constantOnly = true;
  if (file.parseError && file.unreadSyntax) out.unreadSyntax = file.unreadSyntax;
  const imported = importTargets(file);
  if (imported.files.length > 0) out.importsFiles = imported.files;
  // The packages the file's bare imports name, each with the manifest whose
  // declaration covers it (core/package-facts.js).
  if (file.packages?.length > 0) out.packages = file.packages.map((entry) => ({ ...entry }));
  // What each of those imports binds: the names it takes and which are only
  // types (core/import-names.js), for the packages' imports alone.
  if (file.importNames?.length > 0) {
    out.importNames = file.importNames.map((entry) => ({ ...entry, names: entry.names.map((name) => ({ ...name })) }));
    if (file.importNamesOmitted > 0) out.importNamesOmitted = file.importNamesOmitted;
  }
  // A file whose entry calls into no file has no order of work; the order it
  // imports in is then the order a reader meets what it uses (a CLI that
  // registers its commands as it imports them), carried when it is not the
  // sorted order already listed.
  if (!entryReachesFile(file) && imported.ordered.some((target, index) => target !== imported.files[index])) out.importOrder = imported.ordered;
  if (imported.all.length > 0) out.reexportsAll = imported.all;
  if (file.sequences) out.sequences = file.sequences.map(carrySequence);
  if (file.entry != null) {
    out.entry = file.entry;
    out.entryRule = file.entryRule;
  }
  return out;
}

// The test frameworks a file's imports name, and the runner each is run
// with; the first a file imports is the one it is written for.
export const TEST_FRAMEWORKS = [
  [/^vitest(?:\/|$)/, 'vitest'],
  [/^@playwright\/test$/, 'playwright test'],
  [/^node:test$/, 'node --test'],
  [/^@jest\/globals$/, 'jest'],
  [/^mocha$/, 'mocha'],
  [/^bun:test$/, 'bun test'],
  [/^ava$/, 'ava'],
  [/^uvu(?:\/|$)/, 'uvu'],
  [/^tap$/, 'tap'],
  [/^pytest$/, 'pytest'],
  [/^unittest$/, 'unittest'],
];

function testFramework(file) {
  if (!Array.isArray(file.imports)) return null;
  for (const site of file.imports) {
    if (typeof site.specifier !== 'string') continue;
    const hit = TEST_FRAMEWORKS.find(([pattern]) => pattern.test(site.specifier));
    if (hit) return hit[1];
  }
  return null;
}

/**
 * The places a file's resolved imports land on, deduplicated and sorted: a
 * tracked file by its path, and a build chunk whose sources share a part as
 * @part, since no one file is what it imports. The files it re-exports whole
 * (export * from) are listed apart as well. A manifest a file loads for a
 * field is read, not imported (languages.js), and is the file's read of it.
 */
function importTargets(file) {
  const files = new Set();
  const all = new Set();
  if (!Array.isArray(file.imports)) return { files: [], all: [], ordered: [] };
  const sites = file.imports.map((site, index) => ({ site, index }))
    .sort((a, b) => (a.site.line ?? 0) - (b.site.line ?? 0) || a.index - b.index)
    .map((entry) => entry.site);
  for (const site of sites) {
    if (loadsManifest(site)) continue;
    const resolved = site.resolved;
    let target = null;
    if (resolved?.outcome === 'file') target = resolved.path;
    else if (resolved?.outcome === 'boundary') target = `@${resolved.boundary}`;
    if (target == null || target === file.path || inAtlas(target)) continue;
    files.add(target);
    if (site.reexportsAll) all.add(target);
  }
  return { files: [...files].sort(), all: [...all].sort(), ordered: [...files] };
}

function entryReachesFile(file) {
  const root = (file.sequences ?? []).find((sequence) => sequence.name === file.entry);
  return (root?.calls ?? []).some((call) => !call.passed && call.target?.file);
}

function carrySequence(sequence) {
  const out = {
    calls: sequence.calls.map(carryCall),
    exported: sequence.exported,
    invokedAtTopLevel: sequence.invokedAtTopLevel,
    isDefaultExport: sequence.isDefaultExport,
    name: sequence.name,
  };
  if (sequence.truncated) out.truncated = true;
  return out;
}

function carryCall(call) {
  const out = { line: call.line, name: call.name, target: call.target == null ? null : { ...call.target } };
  if (call.branch != null) out.branch = call.branch;
  if (call.over != null) out.over = call.over;
  if (call.passed) out.passed = true;
  if (call.receiver != null) out.receiver = call.receiver;
  if (call.via != null) out.via = call.via;
  if (call.inner) out.inner = call.inner.map(carryCall);
  if (call.innerTruncated) out.innerTruncated = true;
  return out;
}

// A landing on atlas/ is the map describing itself, and a reader or writer in
// atlas/ is the map's own files; both are left out for the reason the file
// lists leave atlas/ out.
function carryLandings(landings) {
  return landings
    .filter((landing) => !inAtlas(landing.target))
    .map((landing) => ({
      ...((landing.mayReaders ?? []).some((entry) => !inAtlas(entry.by)) ? { mayReaders: landing.mayReaders.filter((entry) => !inAtlas(entry.by)).map((entry) => ({ by: entry.by, pattern: entry.pattern })) } : {}),
      readers: landing.readers.filter((entry) => !inAtlas(entry.by)).map(carryReader),
      ...(landing.spans ? { spans: landing.spans } : {}),
      target: landing.target,
      ...(landing.tracked === false ? { tracked: false } : {}),
      writers: landing.writers.filter((entry) => !inAtlas(entry.by)).map(carryWriter),
      ...(landing.writesInto ? { writesInto: true } : {}),
    }))
    .filter((landing) => landing.readers.length > 0 || landing.writers.length > 0);
}

function carryWriter(entry) {
  const out = { by: entry.by };
  if (entry.confidence != null) out.confidence = entry.confidence;
  if (entry.fromCwd) out.fromCwd = true;
  if (entry.stamps) out.stamps = true;
  if (entry.untrackedInputs) out.untrackedInputs = true;
  if (entry.unless) out.unless = [...entry.unless];
  return out;
}

function carryReader(entry) {
  const out = { by: entry.by };
  for (const field of ['call', 'confidence', 'pattern', 'ref', 'repo', 'target']) {
    if (entry[field] != null) out[field] = entry[field];
  }
  if (entry.fromTests) out.fromTests = true;
  return out;
}

function carryUnseen(entry) {
  if (entry.kind === 'deploy') return { files: [...entry.files], kind: entry.kind };
  return { items: entry.items.map((item) => ({ kind: item.kind, path: item.path })), kind: entry.kind };
}

// A run always says whether the door runs the file or only checks it; it
// carries directory, matched and via only when they say something.
function carryRun(run) {
  const out = { job: run.job, path: run.path, runKind: run.runKind ?? 'executes' };
  if (run.directory) out.directory = true;
  if (run.matched) out.matched = true;
  if (run.via) out.via = run.via;
  // A binary the door builds and ships, which it runs nowhere.
  if (run.built) out.built = true;
  // A file a Dockerfile copies into the image it builds, and nothing runs.
  if (run.packed) out.packed = true;
  // A script a runner the door runs finds at run time and runs.
  if (run.foundBy) out.foundBy = run.foundBy;
  if (run.when) out.when = { ...run.when, ...(run.when.inputs ? { inputs: { ...run.when.inputs } } : {}) };
  return out;
}

// Every list a door carries arrives sorted from the core, except commands,
// whose order is the workflow's own. Copying field by field keeps the
// artifact's shape the one written here rather than whatever the core adds.
// A workflow carries no kind, so an artifact written before commands were
// doors reads the same.
function carryDoor(door) {
  if (door.parseError) {
    return {
      file: door.file,
      name: door.name,
      parseError: true,
      parseErrorLine: door.parseErrorLine ?? 1,
      ...(door.parseErrorMessage ? { parseErrorMessage: door.parseErrorMessage } : {}),
    };
  }
  return {
    ...(door.kind ? { kind: door.kind } : {}),
    ...(door.app ? { app: door.app } : {}),
    ...(door.example ? { example: true } : {}),
    ...(door.bundledInto?.length > 0 ? { bundledInto: [...door.bundledInto] } : {}),
    // The directory a step starts in, where it is one of this repository's.
    commands: door.commands.map((command) => ({ ...(command.dir != null ? { dir: command.dir } : {}), job: command.job, programs: stepPrograms(command.text), step: command.step })),
    ...(door.conditional?.length > 0 ? { conditional: [...door.conditional] } : {}),
    elsewhere: (door.elsewhere ?? []).map((entry) => ({ clone: entry.clone, dir: entry.dir, pushes: entry.pushes, stages: [...entry.stages] })),
    ...(door.entry ? { entry: door.entry } : {}),
    ...(door.extension ? { extension: true } : {}),
    file: door.file,
    // What the door checks found at map time (core/door-checks.js), each
    // with its rule, job, step, facts and the lines they were read from, and
    // what they could not judge. Facts only: the words are made where a
    // finding shows.
    ...(door.findings?.length > 0 ? { findings: door.findings.map((finding) => structuredClone(finding)) } : {}),
    ...(door.jobs ? { jobs: door.jobs.map(carryJob) } : {}),
    ...(door.gated?.length > 0
      ? { gated: door.gated.map((entry) => ({ jobs: [...entry.jobs], pushes: entry.pushes, ...(entry.pushesForReview ? { pushesForReview: true } : {}), ...(entry.pushesTo ? { pushesTo: [...entry.pushesTo] } : {}), sends: [...entry.sends], stages: [...entry.stages], when: { ...entry.when } })) }
      : {}),
    landings: door.landings.filter((target) => !inAtlas(target)),
    ...(door.landingGates?.length > 0 ? { landingGates: door.landingGates.filter((entry) => !inAtlas(entry.target)).map((entry) => ({ target: entry.target, when: { ...entry.when } })) } : {}),
    mentions: door.mentions.map((mention) => ({ job: mention.job, path: mention.path })),
    name: door.name,
    permissions: [...door.permissions],
    ...(door.programs?.length > 0 ? { programs: [...door.programs] } : {}),
    ...(door.publishedTo ? { publishedTo: [...door.publishedTo] } : {}),
    pushes: door.pushes,
    ...(door.pushesForReview ? { pushesForReview: true } : {}),
    ...(door.pushesTo ? { pushesTo: [...door.pushesTo] } : {}),
    reach: door.reach.map(carryReach),
    readers: door.readers.filter((entry) => !inAtlas(entry.target) && !inAtlas(entry.by)).map(carryReader),
    runs: door.runs.map(carryRun),
    ...(door.runsCommand != null ? { runsCommand: door.runsCommand } : {}),
    runsCount: door.runsCount,
    // The recorded runs are cut at RUNS_RECORDED; the reach is walked from
    // every run all the same.
    ...(door.runsCut ? { runsCut: true } : {}),
    checksCount: door.checksCount ?? 0,
    secrets: [...door.secrets],
    sends: {
      ...(door.sends.assets?.length > 0 ? { assets: [...door.sends.assets] } : {}),
      ...(door.sends.changesRepositories ? { changesRepositories: true } : {}),
      deploysPages: door.sends.deploysPages,
      ...(door.sends.exports?.length > 0 ? { exports: [...door.sends.exports] } : {}),
      dispatchesTo: [...door.sends.dispatchesTo],
      ...(door.sends.packages?.length > 0 ? { packages: door.sends.packages.map((entry) => ({ ...entry })) } : {}),
      opensIssues: door.sends.opensIssues,
      opensIssuesOnFailure: door.sends.opensIssuesOnFailure,
      opensPullRequests: door.sends.opensPullRequests,
      publishes: door.sends.publishes,
      publishesTo: [...door.sends.publishesTo],
      ...(door.sends.readsRepositories ? { readsRepositories: true } : {}),
      releases: door.sends.releases,
    },
    ...(door.shellMissed?.length > 0 ? { shellMissed: door.shellMissed.map((entry) => ({ ...entry })) } : {}),
    stages: [...door.stages],
    ...(door.tests?.length > 0 ? { tests: door.tests.map(carryTestRun) } : {}),
    ...(door.unresolvedChecks?.length > 0 ? { unresolvedChecks: door.unresolvedChecks.map((entry) => structuredClone(entry)) } : {}),
    // The command-shaped inputs of actions not read as a command: the action,
    // the input and the program it starts, never the text.
    ...(door.unresolvedCommands?.length > 0 ? { unresolvedCommands: door.unresolvedCommands.map((entry) => ({ ...entry })) } : {}),
    // The expressions standing in a step's commands, by step and by what
    // they can add, never the text.
    ...(door.unresolvedExpressions?.length > 0 ? { unresolvedExpressions: door.unresolvedExpressions.map((entry) => ({ ...entry })) } : {}),
    ...(door.unwrittenStages?.length > 0 ? { unwrittenStages: [...door.unwrittenStages] } : {}),
    triggers: door.triggers.map((trigger) => ({ ...trigger })),
    ...(door.untrackedLandings?.length > 0 ? { untrackedLandings: door.untrackedLandings.filter((target) => !inAtlas(target)) } : {}),
    ...(door.unplaced ? { unplaced: door.unplaced } : {}),
    ...(door.unpublished ? { unpublished: true } : {}),
    ...(door.unshipped ? { unshipped: true } : {}),
    ...(door.privatePackage ? { privatePackage: true } : {}),
    uses: [...door.uses],
    usesWorkflowToken: door.usesWorkflowToken,
  };
}

// The runtime a job declares (core/runtime.js), in the workflow's order: its
// runner legs with the platform each means, its environment and its setup
// pins. Only labels, names, versions and ranges are kept.
function carryJob(job) {
  return {
    basis: job.basis,
    ...(job.environment ? { environment: { ...job.environment } } : {}),
    name: job.name,
    runsOn: job.runsOn.map((leg) => ({ labels: [...leg.labels], ...(leg.platform ? { platform: { ...leg.platform } } : {}), ...(leg.unresolved ? { unresolved: leg.unresolved } : {}) })),
    ...(job.setup?.length > 0
      ? {
          setup: job.setup.map((entry) => ({
            ...(entry.fileSays != null ? { fileSays: entry.fileSays } : {}),
            ...(entry.ranges ? { ranges: entry.ranges.map((range) => ({ from: range.from, range: range.range })) } : {}),
            step: entry.step,
            ...(entry.unresolved ? { unresolved: entry.unresolved } : {}),
            uses: entry.uses,
            ...(entry.version != null ? { version: entry.version } : {}),
            ...(entry.versionFile != null ? { versionFile: entry.versionFile } : {}),
          })),
        }
      : {}),
  };
}

// A test run a workflow step makes: the runner (null when Atlas cannot name
// it), the scripts, files and targets that reached it, where it runs and
// with what configuration, whether it collects coverage or writes JUnit
// results, and how many test files it runs when the runner's are known.
// Only names and paths are kept, never script text.
function carryTestRun(run) {
  return {
    job: run.job,
    step: run.step,
    runner: run.runner,
    ...(run.dir ? { dir: run.dir } : {}),
    ...(run.config ? { config: run.config } : {}),
    ...(run.through?.length > 0 ? { through: [...run.through] } : {}),
    ...(run.ran?.length > 0 ? { ran: run.ran.filter((path) => !inAtlas(path)) } : {}),
    ...(run.coverage ? { coverage: true } : {}),
    ...(run.junit ? { junit: true } : {}),
    ...(run.files != null ? { files: run.files } : {}),
  };
}

// A step is kept as the programs its script runs, never the script: the map
// is committed, so script text in it is republished to every tool that scans
// the tree, and a scan's own pattern list then matches the map (site-theme's
// secret scan). What the engine reads from a script (the files it runs,
// checks and writes, its gate) is recorded on the door already.
const SHELL_WORDS = new Set(['!', 'if', 'then', 'else', 'elif', 'fi', 'while', 'until', 'do', 'done', 'time', 'in', 'esac']);
const LOOP_HEADS = new Set(['for', 'select', 'case', 'function']);
// Builtins that steer the shell and run nothing.
const STEERING = new Set(['break', 'continue', 'return', 'exit', 'set', 'shift', 'export', 'unset', 'local', 'readonly', 'declare', 'true', 'false', ':']);

// Shell arithmetic runs nothing, and a name inside it is a variable: `$(( ))`
// becomes a literal and a `(( ))` command becomes the no-op, before the text
// is split into commands. It is arithmetic only when it closes with `))`;
// `$((cd site && make) | tee log)` is a subshell in a command substitution
// and is left to be read.
function withoutArithmetic(text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const expansion = text.startsWith('$((', i);
    const command = !expansion && text.startsWith('((', i) && /(^|[\n;&|]|\b(if|while|until|elif|then|do|else|!))\s*$/.test(out);
    if (expansion || command) {
      const open = expansion ? i + 1 : i;
      let depth = 0;
      let close = open;
      for (; close < text.length; close += 1) {
        if (text[close] === '(') depth += 1;
        else if (text[close] === ')' && (depth -= 1) === 0) break;
      }
      if (close < text.length && text[close - 1] === ')') {
        out += expansion ? '0' : ':';
        i = close + 1;
        continue;
      }
    }
    out += text[i];
    i += 1;
  }
  return out;
}

export function stepPrograms(text) {
  const programs = new Set();
  for (const words of commandLines(withoutArithmetic(text ?? ''))) {
    let i = 0;
    while (i < words.length && (SHELL_WORDS.has(words[i]) || /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(words[i]))) i += 1;
    const first = words[i];
    if (first == null || LOOP_HEADS.has(first) || STEERING.has(first)) continue;
    if (/^[A-Za-z0-9_.@+-][A-Za-z0-9_./@+-]*$/.test(first)) programs.add(first);
  }
  return [...programs].sort();
}

function carryReach(entry) {
  const out = { boundary: entry.boundary, depth: entry.depth, files: entry.files };
  if (entry.enters) out.enters = { file: entry.enters.file, from: entry.enters.from };
  return out;
}

export function serializeArtifact(artifact) {
  return `${JSON.stringify(sortKeys(artifact), null, 2)}\n`;
}

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = sortKeys(value[key]);
    return out;
  }
  return value;
}
