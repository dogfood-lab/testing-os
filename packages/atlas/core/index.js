import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import picomatch from 'picomatch';
import { Language, Parser } from 'web-tree-sitter';
import { readCommands, repositoryView } from './commands.js';
import { mapCommandDoors, mapDoors, markUnpublished } from './doors.js';
import { httpEdges, httpFacts } from './http.js';
import { declaredEntries, deriveEntryPoints, manifestCommands, memberCommands, memberPackage, pythonScripts } from './entry-points.js';
import { buildCalls } from './bundles.js';
import { failurePaths } from './failure-paths.js';
import { callBinding, exportBinding, importBinding, typeImportBinding, unknownBinding } from './import-names.js';
import { leftOutCounts, packageFacts } from './package-facts.js';
import { hasPytestTests, markScriptTests, readsPytestConvention, readsSelfFail, selfFails } from './script-tests.js';
import { astLandings, attachLandings, githubChanges, isTestFile, isTestMaterial, noLandings, pathShape, pythonPathValues, scriptPath, settleHelperPaths, settleParamPaths, settleRelativePaths, testReadsKept, testWritesKept, textLandings, trackedPlaces } from './landings.js';
import { languageOf, SCRIPT_LANGUAGES } from './languages.js';
import { isShellScript, namesFiles, settleMentions, shellWords, stringWords } from './mentions.js';
import { walkReach } from './reach.js';
import { attachResolution, emittedFiles, registerBuilds, resolveDeclaredPath } from './resolve.js';
import { attachSequences, sequenceFacts } from './sequence.js';
import { settleSpawnHelpers, spawnedCommands } from './spawned.js';
import { storedBytes, escapesRoot, textAttributes } from './text.js';
import { withoutGitLocation } from './git-env.js';
import { rustCalls, rustImports, rustPaths, rustSequence, settleRustPaths } from './rust.js';
import { cargoProject, owningCrate } from './cargo.js';
import { unseenParts } from './unseen.js';
import { godotResourceReadings, gdscriptReadings, settleGodotPaths } from './gdscript.js';

const GODOT_TEXT = /\.(?:tscn|tres)$/;

const GRAMMAR_DIR = fileURLToPath(new URL('../grammars/', import.meta.url));

const GRAMMAR_FILE = {
  javascript: 'tree-sitter-javascript.wasm',
  typescript: 'tree-sitter-typescript.wasm',
  tsx: 'tree-sitter-tsx.wasm',
  python: 'tree-sitter-python.wasm',
  rust: 'tree-sitter-rust.wasm',
  gdscript: 'tree-sitter-gdscript.wasm',
};

// Grammars load when this module evaluates, once per process, and every
// mapRepository call reuses them. That is one load per language rather than
// one load per file; a second call in the same process does not load again.
const runtimeWasm = fileURLToPath(import.meta.resolve('web-tree-sitter/web-tree-sitter.wasm'));
await Parser.init({ locateFile: () => runtimeWasm });
const languages = {};
for (const [name, file] of Object.entries(GRAMMAR_FILE)) {
  languages[name] = await Language.load(readFileSync(join(GRAMMAR_DIR, file)));
}
const parser = new Parser();

/**
 * Map tracked files onto named boundaries.
 *
 * Overlaps are reported and left out of every boundary's file list.
 * Ambiguous ownership is a fact for the human; this function does not pick a winner.
 *
 * @param {{ repoPath: string, boundaries: Array<{ name: string, globs?: string[], status?: string, role?: string }>, structureOnly?: boolean }} input
 *   structureOnly reads each file for the structure atlas check compares and
 *   for the door checks alone (STRUCTURE_SKIPS): the parts, their files and
 *   hashes, the edges, entries and unresolved sites, and the workflows' door
 *   checks are a whole map's; the writes, reads, order of work, exports and
 *   failure paths are left out, and so is what a door takes from them (a
 *   private member's command a published package bundles is not kept)
 */
export function mapRepository({ repoPath, boundaries, structureOnly = false } = {}) {
  if (typeof repoPath !== 'string' || repoPath.length === 0) {
    throw new Error('repoPath is required');
  }
  if (!Array.isArray(boundaries)) {
    throw new Error('boundaries must be an array');
  }
  // Resolution compares absolute paths against the repository root, so a
  // relative root ('.') would leave every relative import unresolved.
  repoPath = resolve(repoPath);

  const ordered = boundaries.map(validateBoundary);
  const seen = new Set();
  for (const boundary of ordered) {
    if (seen.has(boundary.name)) {
      throw new Error(`duplicate boundary name: ${boundary.name}`);
    }
    seen.add(boundary.name);
  }
  ordered.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const tracked = listTracked(repoPath);
  const places = trackedPlaces(tracked.regular);
  const attributes = textAttributes(repoPath, tracked.regular);
  const matchers = ordered.map((boundary) => ({
    name: boundary.name,
    isMatch: picomatch(boundary.globs, { dot: true }),
  }));

  /** @type {Map<string, { name: string, status: string | undefined, role: string | undefined, globs: string[], files: object[], unresolvedSites: number, parseErrors: number }>} */
  const byName = new Map(
    ordered.map((boundary) => [
      boundary.name,
      {
        name: boundary.name,
        status: boundary.status,
        role: boundary.role,
        globs: boundary.globs,
        files: [],
        unresolvedSites: 0,
        parseErrors: 0,
      },
    ])
  );
  const unassigned = [];
  const overlaps = [];

  // The order of work in a file is read while its tree is alive and finished
  // once imports resolve, so the first reading waits here, keyed by path.
  const facts = new Map();
  const spawned = new Map();
  const builds = new Map();
  for (const path of tracked.regular) {
    const file = describeFile(repoPath, path, places, facts, spawned, attributes.get(path), builds, null, { structure: structureOnly });
    const hits = [];
    for (const matcher of matchers) {
      if (matcher.isMatch(path)) hits.push(matcher.name);
    }
    if (hits.length === 0) unassigned.push(file);
    else if (hits.length === 1) byName.get(hits[0]).files.push(file);
    else overlaps.push({ ...file, boundaries: hits });
  }

  const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const trackedSet = new Set(tracked.regular);
  // A bin a bundler writes is traced to its entry before tsconfig is read,
  // and the esbuild calls that say so are read only while each tree lives.
  registerBuilds(repoPath, builds, new Map([...byName.values()].flatMap((boundary) => boundary.files).concat(unassigned, overlaps)
    .filter((file) => builds.size > 0 && Array.isArray(file.imports))
    .map((file) => [file.path, file.imports.map((site) => site.specifier)])));
  const boundaryList = [...byName.values()];
  const scripts = pythonScripts(repoPath, trackedSet);
  const commands = manifestCommands(repoPath, trackedSet, scripts);
  const manifests = repositoryManifests(repoPath, trackedSet);
  const crates = declaredEntries(repoPath, trackedSet);
  for (const boundary of boundaryList) {
    boundary.files.sort(byPath);
    boundary.holdsManifest = boundary.files.some((file) => manifests.includes(file.path));
    boundary.parseErrors = boundary.files.filter((file) => file.parseError).length;
    // A Cargo example is a door of its own, never its part's way in.
    boundary.entryPoints = deriveEntryPoints({ repoPath, globs: boundary.globs, tracked: trackedSet, scripts, commands: commands.filter((command) => !command.example), crates });
  }
  unassigned.sort(byPath);
  overlaps.sort(byPath);
  tracked.symlinks.sort(byPath);
  tracked.submodules.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const resolution = attachResolution({
    repoPath,
    boundaries: boundaryList,
    unassigned,
    overlaps,
    tracked: tracked.regular,
  });
  const project = cargoProject(repoPath, trackedSet);
  // A crate's build script is run by every build of the crate; the page says
  // what a writer that is one is.
  const buildScripts = new Set(project.crates.map((crate) => crate.build).filter(Boolean));
  for (const file of [...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps]) if (buildScripts.has(file.path)) file.buildScript = true;
  settleRustPaths({ files: [...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps], places, crateDirOf: (path) => owningCrate(project, path)?.dir ?? null, isTest: isTestMaterial });
  for (const file of [...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps]) {
    delete file.rustBound;
    delete file.rustNames;
  }
  settleGodotPaths({ repoPath, tracked: trackedSet, files: [...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps], places });
  settleHelperPaths([...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps]);
  settleParamPaths([...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps], places);
  settleSpawnHelpers([...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps], spawned);

  const builtFrom = (path) => (trackedSet.has(path) ? null : resolveDeclaredPath(repoPath, path, trackedSet));
  const emitted = () => emittedFiles(repoPath, trackedSet);
  const unitTests = new Set([...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps].filter((file) => file.testsInside).map((file) => file.path));
  // What a runner finds at run time and runs, by the runner (gdscript.js).
  const discovered = new Map([...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps].filter((file) => file.discovers).map((file) => [file.path, file.discovers]));
  for (const file of [...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps]) delete file.discovers;
  const doors = settleInstalled([
    ...mapDoors({ repoPath, tracked: trackedSet, spawned, commands, builtFrom, emitted, unitTests, discovered }),
    ...mapCommandDoors({ repoPath, tracked: trackedSet, spawned, commands, builtFrom, emitted, unitTests, discovered }),
  ], [...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps], repoPath, trackedSet);
  // A workspace member a workflow publishes by name is a package people
  // import, with a door of its own, as the root package is; being named by
  // a publish, it is published.
  const members = publishedMembers(doors).map((dir) => memberPackage(repoPath, dir, trackedSet))
    .filter((entry) => entry != null && !doors.some((door) => door.kind === 'package' && door.file === entry.manifest));
  // The commands of a manifest no workspace names are doors when a workflow
  // publishes it or works in its directory: examples/<tool>/package.json a
  // dispatch publishes, a package a CI matrix tests in src/<project>.
  const installed = new Set(doors.filter((door) => door.kind === 'command').map((door) => door.file));
  const binDirs = [...new Set([...publishedMembers(doors), ...doors.flatMap((door) => door.workedIn ?? [])])].sort()
    .filter((dir) => !installed.has(`${dir}/package.json`));
  for (const door of doors) delete door.workedIn;
  members.push(...binDirs.flatMap((dir) => memberCommands(repoPath, dir, trackedSet)));
  const memberDoors = members.length > 0 ? mapCommandDoors({ repoPath, tracked: trackedSet, spawned, commands: members, builtFrom, emitted, unitTests, discovered }) : [];
  markUnpublished(doors, rootManifest(repoPath, trackedSet));
  markPrivateCommands(doors, rootManifest(repoPath, trackedSet));
  // A private manifest's command is installed by no one.
  for (const door of memberDoors) {
    if (door.kind !== 'command' || !members.some((entry) => entry.kind === 'command' && entry.privateMember && entry.manifest === door.file && entry.name === door.name)) continue;
    door.unshipped = true;
    door.privatePackage = true;
  }
  doors.push(...memberDoors);
  markUnshipped(doors, cargoProject(repoPath, trackedSet));
  const graph = importGraph(boundaryList, unassigned, overlaps);
  markScriptTests(graph.files, (path) => trackedJson(repoPath, trackedSet, path));
  attachTestSpawns(graph.files, spawned, repositoryView({ repoPath, tracked: trackedSet, spawned, builtFrom, emitted }), repositoryView({ repoPath, tracked: trackedSet, spawned, commands, builtFrom, emitted }));
  settleMentions(graph.files);
  const edges = [...resolution.edges, ...spawnEdges(graph), ...httpEdges(graph.files, graph.boundaryOf, isTestMaterial)]
    .sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.kind.localeCompare(b.kind));
  for (const file of graph.files.values()) delete file.http;
  for (const door of doors) {
    if (door.parseError) continue;
    // Every run, not the list the door records: a part only a run past that
    // list's cap reaches is still the door's.
    const every = door.allRuns ?? door.runs;
    // A checker reaches the code it reads, so the reach is walked from every
    // run; what the door writes is read only from the files it runs.
    const walked = walkReach(every.map((run) => run.path), graph);
    door.reach = walked.reach;
    // A binary a door builds to ship runs nowhere here, so what it writes is
    // not the door's.
    const ran = walkReach(every.filter((run) => run.runKind !== 'checks' && !run.built).map((run) => run.path), graph);
    door.reachFiles = ran.files;
    // The files each gate's runs reach, so a place only gated work writes
    // is said under that gate (landings.js).
    door.reachByGate = gateReach(door, graph);
    // A package is imported, never run as a program.
    door.executed = door.kind === 'package' ? [] : ran.executed;
    // A file the door runs that changes other repositories through the API
    // sends out of this one, as a dispatch does. A test that imports that
    // file runs it against its own stand-ins, and a package only loaded
    // calls nothing, so neither is the door's reach for this.
    if (door.kind !== 'package') {
      const runs = every.filter((run) => run.runKind !== 'checks' && !run.built && !isTestFile(run.path)).map((run) => run.path);
      const walkedRuns = walkReach(runs, graph).files;
      if (walkedRuns.some((path) => (graph.files.get(path)?.githubChanges ?? 0) > 0)) door.sends.changesRepositories = true;
      // git and gh the code it runs starts, which change no part here.
      const programs = [...new Set(walkedRuns.flatMap((path) => graph.files.get(path)?.programs ?? []))].sort();
      if (programs.length > 0) door.programs = programs;
    }
  }
  for (const file of graph.files.values()) delete file.programs;
  const landings = attachLandings({ files: [...graph.files.values()], doors, boundaries: boundaryList, places });
  // The flags a run passes matter only to which of a writer's guarded writes
  // the door is credited with, which attachLandings has now decided.
  for (const door of doors) {
    delete door.reachFiles;
    delete door.reachByGate;
    delete door.executed;
    for (const run of door.allRuns ?? door.runs ?? []) delete run.passes;
    delete door.allRuns;
  }
  const entryPoints = new Map(boundaryList.map((boundary) => [boundary.name, [...boundary.entryPoints].sort()]));
  // A console script names the function it calls, which is that file's entry
  // before any rule read from the file itself.
  const entryFunctions = new Map();
  for (const script of scripts) if (script.fn && !entryFunctions.has(script.path)) entryFunctions.set(script.path, script.fn);
  attachSequences({ files: graph.files, facts, doors, entryPoints, entryFunctions });
  attachExports(graph.files, facts);
  const unseenView = repositoryView({ repoPath, tracked: trackedSet });
  const unseen = unseenParts(trackedSet, doors, (path) => unseenView.text(path));
  // The members a root package.json or pnpm-workspace.yaml declares: a part
  // among them is a package of a monorepo (adapter/test-kinds.js).
  const workspaces = [...unseenView.workspaces().keys()].sort();
  // The packages the repository declares, imports and publishes
  // (core/package-facts.js), which check and init compare nothing of.
  const packaging = structureOnly ? null : packageFacts({ view: unseenView, doors, files: [...boundaryList.flatMap((boundary) => boundary.files), ...unassigned] });
  if (packaging) {
    for (const file of [...boundaryList.flatMap((boundary) => boundary.files), ...unassigned, ...overlaps]) {
      const entries = packaging.imports.get(file.path);
      if (entries) file.packages = entries;
      const bound = packaging.importNames.get(file.path);
      if (bound) {
        file.importNames = bound.records;
        if (bound.omitted > 0) file.importNamesOmitted = bound.omitted;
      }
    }
  }

  return {
    generatedFrom: { repoPath, tracked: tracked.regular.length },
    boundaries: boundaryList,
    unassigned,
    overlaps,
    symlinks: tracked.symlinks,
    submodules: tracked.submodules,
    edges,
    importConfidence: resolution.importConfidence,
    doors,
    landings,
    ...(unseen.length > 0 ? { unseen } : {}),
    ...(collectIgnored(repoPath, trackedSet).length > 0 ? { collectIgnored: collectIgnored(repoPath, trackedSet) } : {}),
    ...(workspaces.length > 0 ? { workspaces } : {}),
    ...(packaging?.manifests.length > 0
      ? { manifests: packaging.manifests, packageDependencies: packaging.dependencies, packagesPublished: packaging.published }
      : {}),
    // The marker that the package facts were computed (a map made before them has none, and a repository with no package.json has none of their keys), so a question can tell "declares nothing" from "never read".
    ...(packaging ? { packageFacts: 1 } : {}),
    // Not in structure.json: what the package facts left out of the files' packages, for statistics.json.
    ...(packaging ? { packageImportsLeftOut: leftOutCounts(packaging.leftOut) } : {}),
  };
}

/**
 * A scoped re-read: the files given, read now with the per-file code a full
 * map uses (parsed, their imports resolved against the tracked tree, their
 * writes and reads placed) without mapping the rest of the repository. It
 * answers what a file that changed after the map imports, writes and reads
 * now, in seconds where a full map takes minutes.
 *
 * What only the rest of the repository settles is settled as the full map
 * settles it, one step away: a path a helper in another file returns is
 * followed into that file, a path a parameter receives is followed into the
 * files that call it (callersOf), and a bare path follows the doors given.
 * A path handed down through more than one caller is settled as far as those
 * files reach. Two re-reads of one file (as the change check compares) are
 * settled alike. Rust and GDScript resolve through every file of their
 * language, so those files are read as well.
 *
 * @param {{
 *   repoPath: string,
 *   boundaries: Array<{ name: string, globs?: string[] }>,
 *   paths: string[],
 *   content?: (path: string) => Buffer | null,
 *   doors?: Array<{ kind?: string, example?: boolean, stages?: string[], gated?: object[], reachFiles: string[] }> | null,
 *   callersOf?: ((path: string) => string[]) | null,
 *   tree?: { files: string[], bytes: (path: string) => Buffer | null } | null,
 * }} input
 *   content gives a file's bytes from elsewhere than the working tree (a
 *   committed version); a path it returns null for, and one not on disk,
 *   is skipped. doors are the doors of the map with the files each runs and
 *   imports (reachFiles); without them a bare path stays this repository's,
 *   as it does for a file no door reaches. callersOf names the files that
 *   import a file, as the map records them. tree reads a commit instead of
 *   the working tree: the regular files it holds, and the bytes of any of
 *   them; the configuration the resolver reads is still the working tree's
 * @returns {object[]} one reading per path read, in the order given: path,
 *   parts, language, parseError, unreadSyntax, imports (sites with their
 *   resolution), writes, reads, dynamic and outside counts, testsInside
 */
export function rereadFiles({ repoPath, boundaries, paths, content = null, doors = null, callersOf = null, tree = null }) {
  repoPath = resolve(repoPath);
  const listed = tree ? tree.files : listTracked(repoPath).regular;
  const known = new Set(listed);
  // A new file, not yet added, is read as if it were tracked: it may import
  // what is, though nothing in the map can import it yet.
  const all = [...listed, ...paths.filter((path) => !known.has(path))];
  const tracked = new Set(all);
  // What is tracked decides how a path in a file is placed, so a reading is
  // reused only in a tree with the same tracked files.
  const places = { ...trackedPlaces(all), key: createHash('sha256').update(all.join('\n')).digest('hex') };
  const matchers = boundaries.map(validateBoundary).map((boundary) => ({ ...boundary, isMatch: picomatch(boundary.globs, { dot: true }) }));
  const bytesOf = (path) => {
    if (content && paths.includes(path)) return content(path);
    if (tree) return tree.bytes(path);
    // F-62920ed2: refuse symlinks/junctions whose resolved path leaves repoPath.
    if (escapesRoot(repoPath, path)) return null;
    try {
      return readFileSync(join(repoPath, path));
    } catch {
      return null;
    }
  };
  const facts = new Map();
  const spawned = new Map();
  const builds = new Map();
  const described = new Map();
  let attributes = new Map();
  const describe = (list) => {
    const fresh = list.filter((path) => !described.has(path));
    attributes = new Map([...attributes, ...textAttributes(repoPath, [...fresh, ...all.filter((path) => path === '.gitattributes' || path.endsWith('/.gitattributes'))])]);
    for (const path of fresh) {
      const raw = bytesOf(path);
      if (raw == null) continue;
      described.set(path, describeCached(repoPath, path, raw, attributes.get(path), places, { facts, spawned, builds }));
    }
  };
  const asked = paths.filter((path) => tracked.has(path));
  describe(asked);
  const native = (extension) => asked.some((path) => path.endsWith(extension)) ? all.filter((path) => path.endsWith(extension)) : [];
  describe([...native('.rs'), ...native('.gd')]);

  // Place the files in their parts, as the map does, and resolve; then read
  // the files they import, whose helpers can settle a path they write.
  const place = () => {
    const parts = matchers.map((boundary) => ({ name: boundary.name, globs: boundary.globs, status: boundary.status, role: boundary.role, files: [], unresolvedSites: 0 }));
    const unassigned = [];
    const overlaps = [];
    for (const file of described.values()) {
      const hits = matchers.filter((boundary) => boundary.isMatch(file.path)).map((boundary) => boundary.name);
      if (hits.length === 0) unassigned.push(file);
      else if (hits.length === 1) parts.find((boundary) => boundary.name === hits[0]).files.push(file);
      else overlaps.push({ ...file, boundaries: hits });
    }
    return { parts, unassigned, overlaps };
  };
  let placed = place();
  attachResolution({ repoPath, boundaries: placed.parts, unassigned: placed.unassigned, overlaps: placed.overlaps, tracked: all });
  // Only the files that settle a path of a re-read file are read as well:
  // those defining a helper it calls for a path, and, for a file handed a
  // path through a parameter, the files that call it. Reading every import
  // would read the largest modules of the repository for most changes.
  const pendingParams = [...described.values()].filter((file) => paths.includes(file.path) && (file.pendingParams ?? []).length > 0);
  // A caller that settles a parameter's path names the function it calls;
  // an importer that never names it cannot, and is not read.
  const naming = (caller, names) => {
    const text = bytesOf(caller)?.toString('utf8') ?? '';
    return names.some((name) => text.includes(name));
  };
  const settling = [
    ...helperOwners([...described.values()]),
    ...(callersOf ? pendingParams.flatMap((file) => {
      const names = [...new Set((file.pendingParams ?? []).flatMap((pending) => pending.values.map((value) => value.param?.fn)).filter(Boolean))];
      return callersOf(file.path).filter((caller) => naming(caller, names));
    }) : []),
  ].filter((path) => tracked.has(path));
  if (settling.length > 0) {
    describe([...new Set(settling)].sort());
    placed = place();
    attachResolution({ repoPath, boundaries: placed.parts, unassigned: placed.unassigned, overlaps: placed.overlaps, tracked: all });
  }

  const files = [...described.values()];
  const project = cargoProject(repoPath, tracked);
  settleRustPaths({ files, places, crateDirOf: (path) => owningCrate(project, path)?.dir ?? null, isTest: isTestMaterial });
  settleGodotPaths({ repoPath, tracked, files, places });
  settleHelperPaths(files);
  settleParamPaths(files, places);
  // Whose directory a bare path is depends on the doors that reach the file:
  // a workflow runs it from this repository's root, a command people install
  // from wherever they stand.
  if (doors) settleRelativePaths(files, doors);

  const partsOf = new Map();
  for (const boundary of placed.parts) for (const file of boundary.files) partsOf.set(file.path, [boundary.name]);
  for (const file of placed.overlaps) partsOf.set(file.path, [...file.boundaries]);
  return paths.filter((path) => described.has(path)).map((path) => {
    const file = described.get(path);
    const test = isTestMaterial(path);
    return {
      path,
      parts: partsOf.get(path) ?? [],
      language: file.language ?? null,
      parseError: file.parseError === true,
      ...(file.unreadSyntax ? { unreadSyntax: file.unreadSyntax } : {}),
      imports: Array.isArray(file.imports) ? file.imports.map((site) => ({ ...site })) : [],
      // As the map keeps them (landings.js attachLandings): a test's writes
      // and reads only where they reach this repository.
      writes: test ? testWritesKept(file.writes ?? [], places) : [...(file.writes ?? [])],
      reads: test ? (isTestFile(path) ? testReadsKept(file.reads ?? []) : []) : [...(file.reads ?? [])],
      dynamicReads: file.dynamicReads ?? 0,
      dynamicWrites: file.dynamicWrites ?? 0,
      dynamicSpawns: file.dynamicSpawns ?? 0,
      outsideWhere: [...(file.outsideWhere ?? [])],
      userDataReads: file.userDataReads ?? 0,
      userDataWrites: file.userDataWrites ?? 0,
      ...(file.testsInside ? { testsInside: true } : {}),
      ...(file.failurePaths?.length > 0 ? { failurePaths: file.failurePaths.map((site) => ({ ...site })) } : {}),
    };
  });
}

// Readings of files by the re-read, kept whole for the next re-read of the
// same bytes in the same tree: a change check reads the files that settle a
// path once for each side of the change, and a session asks again. The
// oldest go first past this many.
const READINGS = new Map();
const READINGS_KEPT = 500;

/**
 * describeFile, answered from READINGS when the same bytes of the same path
 * were read in the same tree with the same text attributes. Resolution and
 * settling change a reading in place, so each caller gets a copy.
 */
function describeCached(repoPath, path, raw, attributes, places, sinks) {
  const key = [repoPath, places.key, path, createHash('sha256').update(raw).digest('hex'), JSON.stringify(attributes ?? {})].join('\0');
  let entry = READINGS.get(key);
  if (entry) {
    READINGS.delete(key);
  } else {
    const facts = new Map();
    const spawned = new Map();
    const builds = new Map();
    const file = describeFile(repoPath, path, places, facts, spawned, attributes, builds, raw, { reread: true });
    entry = structuredClone({ file, fact: facts.get(path), spawned: spawned.get(path), builds: builds.get(path) });
    if (READINGS.size >= READINGS_KEPT) READINGS.delete(READINGS.keys().next().value);
  }
  READINGS.set(key, entry);
  const copy = structuredClone(entry);
  if (copy.fact !== undefined) sinks.facts.set(path, copy.fact);
  if (copy.spawned !== undefined) sinks.spawned.set(path, copy.spawned);
  if (copy.builds !== undefined) sinks.builds.set(path, copy.builds);
  return copy.file;
}

// The files that define the helpers the given files call for a path they
// read or write, which landings.js records as pending by specifier#name.
function helperOwners(files) {
  const out = new Set();
  for (const file of files) {
    for (const pending of [...(file.pendingWrites ?? []), ...(file.pendingReads ?? [])]) {
      for (const key of pending.helpers ?? []) {
        const specifier = key.slice(0, key.lastIndexOf('#'));
        const site = Array.isArray(file.imports) ? file.imports.find((item) => item.specifier === specifier && item.resolved?.outcome === 'file') : null;
        if (site) out.add(site.resolved.path);
      }
    }
  }
  return [...out].sort();
}

/**
 * The tracked files a conftest.py keeps out of pytest's collection with a
 * literal collect_ignore or collect_ignore_glob list, relative to its own
 * directory: scripts named like tests that are no tests (sprite-foundry's
 * GPU pipeline scripts).
 */
function collectIgnored(repoPath, tracked) {
  const out = new Set();
  for (const path of [...tracked].filter((item) => item === 'conftest.py' || item.endsWith('/conftest.py'))) {
    let text = '';
    try {
      text = readFileSync(join(repoPath, path), 'utf8');
    } catch {
      continue;
    }
    const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    for (const match of text.matchAll(/^collect_ignore(_glob)?\s*(?:\+)?=\s*\[([^\]]*)\]/gm)) {
      const patterns = [...match[2].matchAll(/["']([^"']+)["']/g)].map((item) => (dir ? `${dir}/${item[1]}` : item[1]).replace(/^\.\//, ''));
      const isMatch = picomatch(patterns, { dot: true });
      for (const file of tracked) {
        if (isMatch(file) || patterns.some((pattern) => file.startsWith(`${pattern.replace(/\/+$/, '')}/`))) out.add(file);
      }
    }
  }
  return [...out].sort();
}

// The files the runs held to each gate reach, one entry per gate, the
// ungated runs under a null gate.
function gateReach(door, graph) {
  const groups = new Map();
  for (const run of door.allRuns ?? door.runs ?? []) {
    if (run.runKind === 'checks' || run.built) continue;
    const key = run.when ? JSON.stringify(sortedKeys(run.when)) : '';
    if (!groups.has(key)) groups.set(key, { when: run.when ?? null, paths: [] });
    groups.get(key).paths.push(run.path);
  }
  return [...groups.values()].map((group) => ({ when: group.when, files: walkReach(group.paths, graph).files }));
}

function sortedKeys(value) {
  if (Array.isArray(value)) return value.map(sortedKeys);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortedKeys(value[key])]));
  return value;
}

// The workspace members, by directory, a workflow's npm publish names.
function publishedMembers(doors) {
  const dirs = new Set();
  for (const door of doors) {
    if (door.kind || door.parseError) continue;
    const entries = [...(door.sends?.packages?.values?.() ?? door.sends?.packages ?? [])];
    for (const key of (door.gated ?? []).flatMap((entry) => entry.sends ?? [])) if (typeof key === 'string' && key.startsWith('packages:')) entries.push(JSON.parse(key.slice('packages:'.length)));
    for (const entry of entries) if (entry?.dir && entry.dir !== '' && entry.registry === 'npm') dirs.add(entry.dir);
  }
  return [...dirs].sort();
}

/**
 * Mark a crate's binary unshipped when nothing here ships it: no workflow
 * builds or installs it (cargo build, cargo install, the Tauri CLI's build,
 * a release that uploads it) and no cargo publish sends its crate. It is
 * still a door, as a package no door publishes is, and the page says it is
 * built from its crate and that nothing ships it. Drops what the doors
 * carried for this. Mutates the doors.
 *
 * @param {object[]} doors every door of the map
 * @param {{ crates: object[], workspaces: object[] }} project
 */
function markUnshipped(doors, project) {
  const workflows = doors.filter((door) => !door.kind && !door.parseError);
  const built = new Set(workflows.flatMap((door) => (door.runs ?? []).filter((run) => run.builds || run.built).map((run) => run.path)));
  const published = new Set();
  for (const entry of workflows.flatMap((door) => door.publishedCrates ?? [])) {
    if (entry.name != null) {
      for (const crate of project.crates) if (crate.name === entry.name) published.add(crate.manifest);
      continue;
    }
    // The manifest cargo finds from where it runs; a virtual workspace's
    // root publishes its members.
    for (let at = entry.dir; ; at = at.includes('/') ? at.slice(0, at.lastIndexOf('/')) : '') {
      const manifest = at ? `${at}/Cargo.toml` : 'Cargo.toml';
      const crate = project.crates.find((item) => item.manifest === manifest);
      const workspace = project.workspaces.find((item) => item.manifest === manifest);
      if (crate) published.add(crate.manifest);
      else if (workspace) for (const member of workspace.members) published.add(member);
      if (crate || workspace || at === '') break;
    }
  }
  for (const door of doors) {
    delete door.publishedCrates;
    for (const run of door.runs ?? []) delete run.builds;
    // An example is run from a checkout, which is how it reaches people.
    if (door.kind !== 'command' || door.example || posix.basename(door.file) !== 'Cargo.toml') continue;
    if (published.has(door.file) || (door.runs ?? []).some((run) => built.has(run.path))) continue;
    door.unshipped = true;
  }
}

/**
 * A command the root package.json declares, when the package is private: npm
 * publishes no private package, so no one installs the command from here,
 * and the page says nothing ships it, as it says of a crate's binary. A
 * private workspace member's command is settled by settleInstalled.
 * Mutates the doors.
 */
function markPrivateCommands(doors, manifest) {
  if (manifest?.private !== true) return;
  for (const door of doors) {
    if (door.kind !== 'command' || door.file !== 'package.json' || door.bundledInto?.length > 0) continue;
    door.unshipped = true;
    door.privatePackage = true;
  }
}

function rootManifest(repoPath, tracked) {
  return trackedJson(repoPath, tracked, 'package.json');
}

// A tracked JSON object, parsed; null for any other file or a parse failure.
function trackedJson(repoPath, tracked, path) {
  if (!tracked.has(path)) return null;
  try {
    const value = JSON.parse(readFileSync(join(repoPath, path), 'utf8'));
    return value != null && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * The manifests at the top of the tree that name and configure the project as
 * a whole: a package.json with a name, pyproject.toml, Cargo.toml, go.mod or
 * a Godot project.godot.
 * A package.json with no name is a workspace shell or a tool's settings, not a
 * project's manifest. A manifest further down belongs to one package of the
 * repository, such as a docs site, and says nothing about the part it is in.
 */
function repositoryManifests(repoPath, tracked) {
  const found = ['pyproject.toml', 'Cargo.toml', 'go.mod', 'project.godot'].filter((path) => tracked.has(path));
  if (tracked.has('package.json')) {
    try {
      const pkg = JSON.parse(readFileSync(join(repoPath, 'package.json'), 'utf8'));
      if (typeof pkg?.name === 'string' && pkg.name.trim() !== '') found.push('package.json');
    } catch {
      // An unreadable manifest names nothing.
    }
  }
  return found;
}

/**
 * The files a test runs as a child process, read from the commands it spells
 * out in full the way a door's commands are read. A test is taken to run them
 * from the repository root, where a suite that spawns scripts usually sets its
 * cwd; when nothing it names runs from there, from its own directory and each
 * one above it. Recorded as spawns on the test file, so a test that runs a
 * script reaches it as one that imports it does.
 */
/**
 * The files each file runs as a child process. A test also runs a command
 * the repository installs by typing its name (spawnSync('atlas', ...)), which
 * runs the command's entry: those are its spawns too, and are kept apart as
 * spawnsInstalled, known through the manifest that installs them.
 */
function attachTestSpawns(files, spawned, repo, withCommands) {
  // A reading depends only on the command, the directory it runs from and the
  // view, and a monorepo's files spawn the same few commands (npm run build
  // from the root) again and again. Each such reading follows the build into
  // every member, so reading it once per file made this grow with the files
  // times the members; a directory a run stands for is likewise listed once.
  const readings = new Map();
  const reading = (command, dir, view) => {
    const key = `${view === repo ? 'repo' : 'commands'}\0${dir}\0${command}`;
    if (!readings.has(key)) readings.set(key, [...readCommands(command, dir, view).runs.values()]);
    return readings.get(key);
  };
  const codeUnder = new Map();
  const codeFilesUnder = (dir) => {
    if (!codeUnder.has(dir)) codeUnder.set(dir, [...files].filter(([other, entry]) => entry.language != null && other.startsWith(dir)).map(([other]) => other));
    return codeUnder.get(dir);
  };
  for (const [path, commands] of spawned) {
    const file = files.get(path);
    if (!file) continue;
    const test = isTestFile(path) || file.scriptTest === true;
    const view = test ? withCommands : repo;
    // Production code runs its child processes from where the door that
    // runs it stands, the repository root.
    const dirs = [''];
    if (test) for (let at = path.lastIndexOf('/'); at > 0; at = path.lastIndexOf('/', at - 1)) dirs.push(path.slice(0, at));
    for (const dir of dirs) {
      const runs = new Set();
      const installed = new Set();
      for (const command of commands) {
        const program = command.trim().split(/\s+/)[0] ?? '';
        const entry = test && !view.tracked.has(program) ? view.installed.get(program) : null;
        if (entry != null) installed.add(entry);
        for (const run of reading(command, dir, view)) {
          // Production code that type-checks or lints another part runs none
          // of it; a test's checks are how it reaches what it checks.
          if (!test && run.runKind === 'checks') continue;
          if (run.path.endsWith('/')) {
            for (const other of codeFilesUnder(run.path)) runs.add(other);
          } else if (run.path !== path) runs.add(run.path);
        }
      }
      if (runs.size > 0) {
        file.spawns = [...runs].sort();
        const named = [...installed].filter((entry) => runs.has(entry)).sort();
        if (named.length > 0) file.spawnsInstalled = named;
        break;
      }
    }
  }
}

// A part whose production code runs another part's file as a child process
// depends on it as an import does: kind spawns, one per ordered pair.
function spawnEdges(graph) {
  const pairs = new Map();
  for (const [path, file] of graph.files) {
    if (isTestFile(path)) continue;
    const from = graph.boundaryOf.get(path);
    for (const target of file.spawns ?? []) {
      const to = graph.boundaryOf.get(target);
      if (from && to && from !== to) pairs.set(`${from}\0${to}`, { from, to, kind: 'spawns' });
    }
  }
  return [...pairs.values()];
}

// The names a file hands out, from the same reading the order of work comes
// from. An anonymous default export has no name to compare, so it is not one.
function attachExports(files, facts) {
  for (const [path, fact] of facts) {
    const names = new Set();
    for (const fn of fact.functions) {
      if (fn.moduleLevel && fn.exported && fn.name !== 'default' && fn.name !== '') names.add(fn.name);
    }
    if (names.size > 0) files.get(path).exports = [...names].sort();
  }
}

function importGraph(boundaries, unassigned, overlaps) {
  const files = new Map();
  const boundaryOf = new Map();
  for (const boundary of boundaries) {
    for (const file of boundary.files) {
      files.set(file.path, file);
      boundaryOf.set(file.path, boundary.name);
    }
  }
  for (const file of [...unassigned, ...overlaps]) files.set(file.path, file);
  return { files, boundaryOf };
}

function validateBoundary(boundary) {
  if (boundary == null || typeof boundary.name !== 'string' || boundary.name.trim() === '') {
    throw new Error('boundary name is required');
  }
  const globs = boundary.globs == null ? [] : boundary.globs;
  if (!Array.isArray(globs) || globs.some((glob) => typeof glob !== 'string')) {
    throw new Error(`boundary globs must be an array of strings: ${boundary.name}`);
  }
  return {
    name: boundary.name,
    status: boundary.status,
    role: boundary.role,
    globs: [...globs],
  };
}

function listTracked(repoPath) {
  // -z: without it git octal-escapes and quotes any non-ASCII path, and the
  // core would hash a file that does not exist under that spelling. The buffer
  // is raised because the default 1 MiB is a few tens of thousands of paths,
  // which real repositories in the fleet exceed. --stage is how symlink and
  // gitlink modes are visible; without it both look like ordinary paths.
  // F-639b9eb5: strip git location variables so ls-files runs against repoPath.
  const result = spawnSync('git', ['ls-files', '-z', '--stage'], {
    cwd: repoPath,
    encoding: 'utf8',
    env: withoutGitLocation(process.env),
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) {
    const detail = (result.stderr || result.error?.message || '').trim();
    throw new Error(`git ls-files failed: ${detail || `exit ${result.status}`}`);
  }

  const regular = [];
  const symlinks = [];
  const submodules = [];
  for (const line of result.stdout.split('\0')) {
    if (line.length === 0) continue;
    const record = parseStageLine(line);
    // Stage 0 is the resolved index entry. Higher stages are an in-progress
    // merge of the same path, and listing them would count one file three times.
    if (record.stage !== '0') continue;
    if (record.mode === '120000') {
      symlinks.push({ path: record.path, target: symlinkTarget(repoPath, record.oid) });
    } else if (record.mode === '160000') {
      submodules.push(record.path);
    } else if (record.mode === '100644' || record.mode === '100755') {
      regular.push(record.path);
    } else {
      throw new Error(`unsupported index mode ${record.mode} for ${record.path}`);
    }
  }
  return { regular, symlinks, submodules };
}

function parseStageLine(line) {
  const tab = line.indexOf('\t');
  if (tab === -1) throw new Error('git ls-files --stage line has no path');
  const meta = line.slice(0, tab).split(' ');
  if (meta.length !== 3) throw new Error(`git ls-files --stage line is not mode oid stage: ${line}`);
  return {
    mode: meta[0],
    oid: meta[1],
    stage: meta[2],
    path: line.slice(tab + 1).replaceAll('\\', '/'),
  };
}

// Git stores a symlink's target as its blob. The worktree is no source: a
// checkout with core.symlinks false writes the link as a file holding the
// target, and readlink fails there, so the map would differ by host.
function symlinkTarget(repoPath, oid) {
  // F-639b9eb5: strip git location variables so cat-file reads repoPath.
  const result = spawnSync('git', ['cat-file', 'blob', oid], { cwd: repoPath, encoding: 'utf8', env: withoutGitLocation(process.env) });
  // A blob that cannot be read is still no file to hash, and the walk must
  // not throw on it.
  if (result.status !== 0) return null;
  return result.stdout;
}

// A file is read as git stores it (text.js), so what is hashed and parsed is
// the same on a checkout with either line ending. raw is the file's content
// from somewhere other than the working tree, a committed version of it.
// reread is a reading for rereadFiles, which returns imports, landings,
// spawns and failure paths alone (parseFile); structure is a reading for the
// structure atlas check compares (STRUCTURE_SKIPS).
function describeFile(repoPath, path, places, facts, spawned, attributes, builds, raw = null, { reread = false, structure = false } = {}) {
  // F-62920ed2: reject symlinks/junctions whose resolved path escapes repoPath.
  if (raw == null && escapesRoot(repoPath, path)) {
    throw new Error(`refusing to read path escaping repository root: ${path}`);
  }
  const bytes = storedBytes(raw ?? readFileSync(join(repoPath, path)), attributes);
  const hash = createHash('sha256').update(bytes).digest('hex');
  // An Astro file's frontmatter (the --- fenced script at its top) is
  // TypeScript the component runs, read for its imports as a TypeScript
  // file's are; the markup below it is not code.
  const front = /\.astro$/i.test(path) ? astroFrontmatter(bytes.toString('utf8')) : null;
  const language = front != null ? 'typescript' : languageOf(path);
  // A scene or resource Godot saves as text names what it instances and
  // reads line by line, read as text by rule (core/gdscript.js).
  if (language == null && GODOT_TEXT.test(path)) return { path, hash, language: null, ...godotResourceReadings(bytes.toString('utf8')), ...noLandings() };
  // A smoke script in the shell names the files it runs as words, read as
  // text (core/mentions.js).
  const shellNames = language == null && namesFiles(path) && isShellScript(path) ? shellWords(bytes.toString('utf8')) : [];
  if (language == null) return { path, hash, language: null, imports: 'unavailable', ...textLandings(path, bytes, places), ...(shellNames.length > 0 ? { mentions: shellNames } : {}) };
  const extracted = parseFile(language, path, front ?? bytes.toString('utf8'), places, { reread, structure });
  if (extracted.parseError) {
    const syntax = extracted.unreadSyntax ? { unreadSyntax: extracted.unreadSyntax } : {};
    return { path, hash, language, parseError: true, ...syntax, imports: [], ...noLandings() };
  }
  facts.set(path, extracted.sequence);
  if (extracted.builds.length > 0) builds.set(path, extracted.builds);
  if (extracted.spawned.commands.length > 0) spawned.set(path, extracted.spawned.commands);
  const built = extracted.spawned.built > 0 ? { dynamicSpawns: extracted.spawned.built } : {};
  const programs = extracted.spawned.programs?.length > 0 && !isTestFile(path) ? { programs: extracted.spawned.programs } : {};
  const empty = extracted.noStatements ? { noStatements: true } : {};
  // Read by settleInstalled, then dropped.
  const starts = extracted.startsOnLoad ? { startsOnLoad: true } : {};
  const holds = extracted.holds === 'reexports' ? { reexportsOnly: true } : extracted.holds === 'constant' ? { constantOnly: true } : {};
  // Read once the parts are known, then dropped (core/http.js httpEdges).
  const http = extracted.http ? { http: extracted.http } : {};
  const api = extracted.githubChanges > 0 && !isTestFile(path) ? { githubChanges: extracted.githubChanges } : {};
  // Read once imports resolve, then dropped (core/spawned.js settleSpawnHelpers).
  const helpers = Object.keys(extracted.spawned.helpers ?? {}).length > 0 ? { spawnHelpers: extracted.spawned.helpers } : {};
  const pending = extracted.spawned.pending?.length > 0 ? { pendingSpawns: extracted.spawned.pending } : {};
  // Read once every file and manifest is known, then dropped (core/rust-modules.js).
  const native = extracted.native ?? {};
  // A test's own error handling is the test's; the file's are what G6 names.
  const failures = extracted.failurePaths?.length > 0 && !isTestFile(path) ? { failurePaths: extracted.failurePaths } : {};
  // Read once every file is known, then dropped (core/mentions.js settleMentions).
  const mentions = extracted.mentions?.length > 0 ? { mentions: extracted.mentions } : {};
  // A script that ends itself with a failing status (core/script-tests.js).
  const fails = extracted.selfFails ? { selfFails: true } : {};
  // A Python file pytest's own naming and collection convention names a test
  // (core/script-tests.js, testing-os#161): read with no import of its own.
  const convention = extracted.pytestStyle ? { pytestStyle: true } : {};
  return { path, hash, language, imports: extracted.imports, ...extracted.landings, ...built, ...programs, ...helpers, ...pending, ...api, ...empty, ...holds, ...http, ...starts, ...native, ...failures, ...mentions, ...fails, ...convention };
}

// One parse serves every reading of a file: its imports, its landings, the
// order of the calls it makes and the commands it hands a child process.
// A re-read (rereadFiles) returns what a file imports, writes, reads and
// spawns and its failure paths, and nothing else, so it skips the readings
// only the whole map uses: the order of calls, the HTTP routes, the builds,
// the API writes and the rest. They are a third of the time a file takes,
// and the change check reads each changed file twice before it answers.
const REREAD_SKIPS = {
  sequence: { functions: [], topLevel: [], reexports: [] },
  githubChanges: 0,
  noStatements: false,
  startsOnLoad: false,
  holds: null,
  http: null,
  builds: [],
  mentions: [],
};

// The structure atlas check compares (the parts and their files, the edges,
// the entries, the unresolved sites) and the door checks it reports are read
// from a file's imports, the commands it hands a child process, its HTTP
// routes and its bundler calls. Its writes and reads, the order of its calls,
// its failure paths and the rest are the page's, and are more than half the
// time a file takes, so a reading for the structure alone skips them.
const STRUCTURE_SKIPS = {
  sequence: { functions: [], topLevel: [], reexports: [] },
  githubChanges: 0,
  noStatements: false,
  startsOnLoad: false,
  holds: null,
  failurePaths: [],
  mentions: [],
};

export const PARSE_COUNTS = { files: 0, sequences: 0 };

function parseFile(language, path, original, places, { reread = false, structure = false } = {}) {
  PARSE_COUNTS.files += 1;
  let tree;
  let typeSites = [];
  // The grammar stops at a raw NUL byte wherever it is, a comment or a
  // string; a space in its place reads the same, every offset unmoved.
  const source = original.includes('\0') ? original.replaceAll('\0', ' ') : original;
  try {
    parser.setLanguage(languages[language]);
    tree = parser.parse(source);
    if (tree != null && tree.rootNode.hasError && SCRIPT_LANGUAGES.has(language)) {
      const repaired = repairSource(source, (text) => parser.parse(text));
      if (repaired) {
        tree.delete();
        tree = repaired.tree;
        typeSites = repaired.sites;
      }
    }
  } catch {
    return { parseError: true, imports: [] };
  }
  if (tree == null) return { parseError: true, imports: [] };
  try {
    if (tree.rootNode.hasError) return { parseError: true, imports: [], unreadSyntax: unreadSyntax(tree.rootNode, source) };
    if (!SCRIPT_LANGUAGES.has(language) && language !== 'python') return nativeReadings(language, tree.rootNode);
    const imports = language === 'python' ? collectPython(tree.rootNode, path, places) : [...collectScript(tree.rootNode, path, language === 'typescript' || language === 'tsx'), ...(language === 'typescript' || language === 'tsx' ? typeSites : typeSites.map((site) => ({ ...site, bound: unknownBinding('dynamic') })))];
    if (reread) {
      return {
        ...REREAD_SKIPS,
        imports,
        landings: astLandings(language, tree.rootNode, path, places),
        spawned: language === 'python' ? pythonSpawns(tree.rootNode) : spawnedCommands(tree.rootNode, (node) => scriptPath(node, path)),
        failurePaths: failurePaths(language, tree.rootNode),
        selfFails: readsSelfFail(language, path) && selfFails(language, tree.rootNode),
        pytestStyle: readsPytestConvention(language, path) && hasPytestTests(tree.rootNode),
      };
    }
    if (structure) {
      return {
        ...STRUCTURE_SKIPS,
        imports,
        // Fresh, since the settling that follows adds to a file's own lists.
        landings: noLandings(),
        spawned: language === 'python' ? pythonSpawns(tree.rootNode) : spawnedCommands(tree.rootNode, (node) => scriptPath(node, path)),
        http: language === 'python' ? null : httpFacts(tree.rootNode),
        builds: language === 'python' || isTestFile(path) ? [] : buildCalls(tree.rootNode, (node) => pathShape(node, path)),
        selfFails: readsSelfFail(language, path) && selfFails(language, tree.rootNode),
        pytestStyle: readsPytestConvention(language, path) && hasPytestTests(tree.rootNode),
      };
    }
    PARSE_COUNTS.sequences += 1;
    return {
      imports,
      landings: astLandings(language, tree.rootNode, path, places),
      sequence: sequenceFacts(language, tree.rootNode),
      spawned: language === 'python' ? pythonSpawns(tree.rootNode) : spawnedCommands(tree.rootNode, (node) => scriptPath(node, path)),
      githubChanges: language === 'python' ? 0 : githubChanges(tree.rootNode),
      noStatements: statementless(tree.rootNode),
      startsOnLoad: language !== 'python' && startsOnLoad(tree.rootNode),
      holds: language === 'python' ? pythonHolds(tree.rootNode) : onlyHolds(tree.rootNode),
      http: language === 'python' ? null : httpFacts(tree.rootNode),
      builds: language === 'python' || isTestFile(path) ? [] : buildCalls(tree.rootNode, (node) => pathShape(node, path)),
      failurePaths: failurePaths(language, tree.rootNode),
      mentions: namesFiles(path) ? stringWords(language, tree.rootNode) : [],
      selfFails: readsSelfFail(language, path) && selfFails(language, tree.rootNode),
      pytestStyle: readsPytestConvention(language, path) && hasPytestTests(tree.rootNode),
    };
  } finally {
    tree.delete();
  }
}

// What a file of a language compiled or run by its own engine (Rust,
// GDScript) holds, read from its tree. `native` is what the file carries
// past its imports: testsInside, for a file holding its own unit tests, and
// what resolution reads once every file is known and then drops.
// The binaries a Rust integration test runs by the path Cargo hands it,
// env!("CARGO_BIN_EXE_<name>"): each is the command its crate installs as
// <name>.
function cargoBinaries(root) {
  const commands = new Set();
  walkNamed(root, (node) => {
    if (node.type !== 'macro_invocation' || node.childForFieldName('macro')?.text !== 'env') return;
    const named = /"CARGO_BIN_EXE_([A-Za-z0-9_-]+)"/.exec(node.text);
    if (named) commands.add(named[1]);
  });
  return { commands: [...commands].sort(), built: 0 };
}

function nativeReadings(language, root) {
  const rust = language === 'rust' ? { ...rustImports(root), paths: rustPaths(root), calls: rustCalls(root) } : null;
  const gd = language === 'gdscript' ? gdscriptReadings(root) : null;
  return {
    imports: rust ? rust.imports : gd ? gd.imports : [],
    ...(gd ? { native: { godot: gd.godot, ...(gd.testSuite ? { testSuite: true } : {}) } } : {}),
    ...(rust ? { native: { rustModule: rust.module, ...(rust.includes.length > 0 ? { rustIncludes: rust.includes } : {}), ...(rust.paths.length > 0 ? { rustPaths: rust.paths } : {}), ...(rust.calls.calls.length + rust.calls.fields.length > 0 ? { rustCalls: rust.calls } : {}), ...(rust.tests ? { testsInside: true } : {}) } } : {}),
    landings: noLandings(),
    sequence: rust ? rustSequence(root, rust.imports) : gd ? gd.sequence : { functions: [], topLevel: [], reexports: [] },
    spawned: rust ? cargoBinaries(root) : { commands: [], built: 0 },
    githubChanges: 0,
    noStatements: statementless(root),
    startsOnLoad: false,
    holds: null,
    http: null,
    builds: [],
    failurePaths: failurePaths(language, root),
  };
}

// typeof import(…) in a type, and import(…).T[], which the vendored grammar
// rejects in a type argument and before [] (found on
// xrpl-creator-capsule's mocks and forkctl's Dirent[]). The import(...) is
// rewritten to an identifier of the same length, which a type reads as a
// name, and its specifier kept as the import site a file that parses
// records for it.
// Spaces within a line only: an identifier holds no line break, so a
// construct spread over lines is left as it is.
const TYPEOF_IMPORT = /(\btypeof[ \t]+)(import[ \t]*\([ \t]*(['"`])([^'"`\n]*)\3[ \t]*\))/g;
const IMPORT_ARRAY = /\bimport[ \t]*\([ \t]*(['"`])([^'"`\n]*)\1[ \t]*\)(?=(?:[ \t]*\.[ \t]*[A-Za-z_$][\w$]*)+[ \t]*\[[ \t]*\])/g;
// abstract read as a name (let abstract: string; abstract = ...), which the
// grammar takes for the modifier at the start of a statement; the modifier
// itself is followed by what it modifies.
const ABSTRACT_NAME = /\babstract\b(?!\s+[A-Za-z_$])/g;
// A decimal character reference past five digits (&#128274;, a padlock),
// which the grammar does not read, though HTML and JSX do.
const LONG_REFERENCE = /&#[0-9]{6,};/g;
// A bare & in JSX text, and a comparison the grammar reads as the start of a
// type argument list, are rewritten one error at a time, this many at most.
const REPAIR_ROUNDS = 16;

/**
 * A file the vendored grammar cannot read for a construct TypeScript
 * accepts, read again with each such construct rewritten to a form the
 * grammar reads, of the same length, so every byte offset, line and column
 * the readings record is the original's: typeof import(…) as a type
 * argument, import(…).T[], abstract as a name, which becomes abstrac$; a
 * decimal character reference past five digits and a bare & in JSX text,
 * which become spaces; and a comparison < with a space
 * after it on a line that stops the parse, which becomes <= so that
 * { left: dx < -3, right: dx > 3 } reads as two comparisons, not a call with
 * type arguments.
 * Returns the tree and the import sites the rewrite took out of the text,
 * or null when the file still does not parse, and the original's error
 * stands, named as before.
 *
 * @param {string} source
 * @param {(text: string) => object} parse
 * @returns {null | { tree: object, sites: Array<{ specifier: string, kind: string, line: number }> }}
 */
function repairSource(source, parse) {
  const sites = [];
  const lineAt = (offset) => source.slice(0, offset).split('\n').length;
  let text = source.replace(TYPEOF_IMPORT, (match, lead, call, quote, specifier, offset) => {
    sites.push({ specifier, kind: 'dynamic-literal', line: lineAt(offset), bound: typeImportBinding() });
    return `${lead}${'_'.repeat(call.length)}`;
  });
  text = text.replace(IMPORT_ARRAY, (call, quote, specifier, offset) => {
    sites.push({ specifier, kind: 'dynamic-literal', line: lineAt(offset), bound: typeImportBinding() });
    return '_'.repeat(call.length);
  });
  text = text.replace(ABSTRACT_NAME, () => 'abstrac$');
  text = text.replace(LONG_REFERENCE, (reference) => ' '.repeat(reference.length));
  let tree = parse(text);
  for (let round = 0; round < REPAIR_ROUNDS && tree != null && tree.rootNode.hasError; round += 1) {
    const at = jsxAmpersands(text, tree.rootNode);
    const compared = at.length > 0 ? [] : comparisons(text, tree.rootNode);
    if (at.length === 0 && compared.length === 0) break;
    for (const index of at) text = `${text.slice(0, index)} ${text.slice(index + 1)}`;
    for (const index of compared) text = `${text.slice(0, index)}<=${text.slice(index + 2)}`;
    tree.delete();
    tree = parse(text);
  }
  if (tree == null) return null;
  if (tree.rootNode.hasError) {
    tree.delete();
    return null;
  }
  return { tree, sites };
}

// The offsets of each bare & in JSX text on a line where the parse stops:
// one that starts the error, or one between a tag's > and the next <. A &&
// and a character reference are left alone.
function jsxAmpersands(text, root) {
  const lines = text.split('\n');
  const starts = [];
  for (let i = 0, at = 0; i < lines.length; i += 1) {
    starts.push(at);
    at += lines[i].length + 1;
  }
  const out = new Set();
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node.type === 'ERROR' && !node.isMissing) {
      const row = node.startPosition.row;
      const line = lines[row] ?? '';
      for (let column = line.indexOf('&'); column !== -1; column = line.indexOf('&', column + 1)) {
        if (line[column + 1] === '&' || line[column - 1] === '&' || ENTITY.test(line.slice(column))) continue;
        const between = /^[^<>{}]*$/.test(line.slice(line.lastIndexOf('>', column) + 1, column)) && line.lastIndexOf('>', column) !== -1;
        if (column === node.startPosition.column || between || /^\s*[^<>{}=();]*$/.test(line.slice(0, column))) out.add(starts[row] + column);
      }
      continue;
    }
    for (const child of node.children) stack.push(child);
  }
  return [...out].sort((a, b) => a - b);
}

// Names a top-level call starts a program by: main().catch(...), run(); and
// what a server does to start: await server.connect(transport), app.listen().
const STARTERS = new Set(['main', 'run', 'cli', 'start']);
const SERVES = new Set(['connect', 'listen']);

/**
 * Whether a module runs a program the moment it loads: a statement at its
 * top, behind no condition, that parses the command line (program.parse(
 * process.argv), yargs(hideBin(process.argv)).parse()), calls the module's
 * own main(), or starts a server (await server.connect(transport)).
 */
function startsOnLoad(root) {
  const local = new Set();
  for (const child of root.namedChildren) {
    const declaration = child.type === 'export_statement' ? child.childForFieldName('declaration') : child;
    if (declaration?.type === 'function_declaration') local.add(declaration.childForFieldName('name')?.text);
  }
  const starts = (node) => {
    if (!node) return false;
    if (node.type === 'await_expression' || node.type === 'parenthesized_expression') return starts(node.namedChildren[0]);
    if (node.type === 'unary_expression' && node.childForFieldName('operator')?.text === 'void') return starts(node.childForFieldName('argument'));
    if (node.type !== 'call_expression') return false;
    const fn = node.childForFieldName('function');
    if (fn?.type === 'identifier') return STARTERS.has(fn.text) && local.has(fn.text);
    if (fn?.type !== 'member_expression') return false;
    const property = fn.childForFieldName('property')?.text;
    if ((property === 'parse' || property === 'parseAsync') && node.text.replace(/\s+/g, '').includes('process.argv')) return true;
    if (SERVES.has(property)) return true;
    // main().catch(...) and main().then(...) start main.
    return (property === 'catch' || property === 'then' || property === 'finally') && starts(fn.childForFieldName('object'));
  };
  return root.namedChildren.some((child) => child.type === 'expression_statement' && starts(child.namedChildren[0]));
}

/**
 * What the commands and packages a manifest installs are, past the files
 * they run. A package every file of which it exports runs a program as it
 * loads is no library: an import runs the program. runsCommand names the
 * command its entry is, when one of its manifest's commands runs that file,
 * and is true otherwise. A package that also exports modules that start
 * nothing (a server beside the functions it serves) is a library still. A
 * command a private workspace member declares is installed by no one: when
 * a file of a package that publishes names the command's built file by its
 * path, the command is bundled into that package (bundledInto), and
 * otherwise it is no door.
 * Mutates the doors it keeps.
 */
function settleInstalled(doors, files, repoPath, tracked) {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const manifests = new Map();
  const manifestOf = (dir) => {
    if (!manifests.has(dir)) {
      let pkg = null;
      try {
        const path = dir ? `${dir}/package.json` : 'package.json';
        pkg = tracked.has(path) ? JSON.parse(readFileSync(join(repoPath, path), 'utf8')) : null;
      } catch {
        pkg = null;
      }
      manifests.set(dir, pkg && typeof pkg === 'object' ? pkg : null);
    }
    return manifests.get(dir);
  };
  // The package a file belongs to: the nearest directory above it with a manifest.
  const ownerOf = (path) => {
    for (let at = path.lastIndexOf('/'); ; at = path.lastIndexOf('/', at - 1)) {
      const dir = at <= 0 ? '' : path.slice(0, at);
      if (tracked.has(dir ? `${dir}/package.json` : 'package.json')) return manifestOf(dir);
      if (at <= 0) return null;
    }
  };
  const kept = [];
  for (const door of doors) {
    if (door.kind === 'package' && door.entry != null && (door.exported ?? []).every((path) => byPath.get(path)?.startsOnLoad)) {
      const command = doors.find((other) => other.kind === 'command' && other.file === door.file && !other.privateMember && (other.runs ?? []).some((run) => run.path === door.entry));
      door.runsCommand = command ? command.name : true;
    }
    delete door.exported;
    if (door.privateMember) {
      const into = new Set();
      for (const file of files) {
        if (isTestMaterial(file.path) || !(file.builtNames ?? []).includes(door.declared)) continue;
        const owner = ownerOf(file.path);
        if (owner && owner.private !== true && typeof owner.name === 'string' && owner.name !== '') into.add(owner.name);
      }
      delete door.privateMember;
      delete door.declared;
      if (into.size === 0) continue;
      door.bundledInto = [...into].sort();
    }
    kept.push(door);
  }
  for (const file of files) {
    delete file.builtNames;
    delete file.startsOnLoad;
  }
  return kept;
}

// The offsets of each < on a line where the parse stops that has a space on
// both sides, as a comparison is written and a type argument list is not.
function comparisons(text, root) {
  const lines = text.split('\n');
  const starts = [];
  for (let i = 0, at = 0; i < lines.length; i += 1) {
    starts.push(at);
    at += lines[i].length + 1;
  }
  const rows = new Set();
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node.type === 'ERROR' || node.isMissing) rows.add(node.startPosition.row);
    else for (const child of node.children) stack.push(child);
  }
  const out = [];
  for (const row of [...rows].sort((a, b) => a - b)) {
    const line = lines[row] ?? '';
    for (let column = line.indexOf(' < '); column !== -1; column = line.indexOf(' < ', column + 1)) out.push(starts[row] + column + 1);
  }
  return out;
}

// A module with nothing but comments, or a Python docstring, runs nothing.
// Rust names its comments line_comment and block_comment.
function statementless(root) {
  const statements = root.namedChildren.filter((child) => !/comment$/.test(child.type));
  if (statements.length === 0) return true;
  return statements.length === 1 && statements[0].type === 'expression_statement' && statements[0].namedChildren[0]?.type === 'string';
}

/**
 * A module that does no work of its own: a barrel whose every statement hands
 * on what another file exports ('reexports'), or one that holds a single
 * constant ('constant'): a version string, or one object or array a tool
 * reads (content.config.ts's collections), beside the imports that build it.
 * A value that is a function, or a call made as the module loads, is work. A
 * reader following the work passes over both, to what the barrel hands on.
 */
// A Python module of nothing but its docstring and literal constants
// (__version__ = "1.2.0") holds a value and does no work, as a script of one
// literal does: never a step of a path, nor its end.
function pythonHolds(root) {
  const statements = root.namedChildren.filter((child) => child.type !== 'comment');
  if (statements.length === 0) return null;
  const literal = (node) => ['string', 'integer', 'float', 'true', 'false', 'none', 'concatenated_string'].includes(node?.type)
    || ((node?.type === 'list' || node?.type === 'tuple') && node.namedChildren.every((child) => child.type === 'string'));
  const constants = statements.filter((statement) => {
    const inner = statement.type === 'expression_statement' ? statement.namedChildren[0] : null;
    if (inner?.type === 'string') return false;
    return inner?.type === 'assignment' && inner.childForFieldName('left')?.type === 'identifier' && literal(inner.childForFieldName('right'));
  });
  const docstrings = statements.filter((statement) => statement.type === 'expression_statement' && statement.namedChildren[0]?.type === 'string');
  return constants.length > 0 && constants.length + docstrings.length === statements.length ? 'constant' : null;
}

function onlyHolds(root) {
  const statements = root.namedChildren.filter((child) => child.type !== 'comment');
  if (statements.length === 0) return null;
  if (statements.every((statement) => statement.type === 'export_statement' && statement.childForFieldName('source') != null)) return 'reexports';
  const own = statements.filter((statement) => statement.type !== 'import_statement');
  if (own.length !== 1) return null;
  const declaration = own[0].type === 'export_statement' ? own[0].childForFieldName('declaration') : own[0];
  if (declaration?.type !== 'lexical_declaration' && declaration?.type !== 'variable_declaration') return null;
  const declarators = declaration.namedChildren.filter((child) => child.type === 'variable_declarator');
  if (declarators.length !== 1) return null;
  let value = declarators[0].childForFieldName('value');
  while (value?.type === 'as_expression' || value?.type === 'satisfies_expression' || value?.type === 'parenthesized_expression') value = value.namedChildren[0];
  const literal = ['string', 'number', 'true', 'false', 'null', 'object', 'array'].includes(value?.type)
    || (value?.type === 'template_string' && !value.namedChildren.some((child) => child.type === 'template_substitution'));
  // One literal held beside nothing it imports is the version string case;
  // an object or array beside imports is a tool's config, and still no work.
  return literal ? 'constant' : null;
}

const PY_SPAWNS = /(^|\.)(run|call|check_call|check_output|Popen)$/;

/**
 * The command lines a Python file hands to a child process that run a
 * module under the interpreter running the file: subprocess.run([
 * sys.executable, "-m", "pytest", ...]), or with the interpreter held in a
 * name (py = sys.executable). Read as python -m <module> with the words
 * spelled out, up to the first one built at run time.
 */
function pythonSpawns(root) {
  const interpreters = new Set();
  // A command line bound to a name before it is handed on (pytest = [py,
  // "-m", "pytest", "-q"]; _run("suite", pytest)) is the list the name holds,
  // when the file binds the name to a list once.
  const lists = new Map();
  walkNamed(root, (node) => {
    if (node.type !== 'assignment') return;
    const left = node.childForFieldName('left');
    const right = node.childForFieldName('right');
    if (left?.type === 'identifier' && right?.text === 'sys.executable') interpreters.add(left.text);
    if (left?.type === 'identifier') lists.set(left.text, lists.has(left.text) || right?.type !== 'list' ? null : right);
  });
  // A function of the file that hands one of its parameters to subprocess
  // (def _run(label, cmd): subprocess.run(cmd)) runs the list each call
  // hands it there.
  const helpers = new Map();
  walkNamed(root, (node) => {
    if (node.type !== 'function_definition') return;
    const params = (node.childForFieldName('parameters')?.namedChildren ?? []).map((child) => (child.type === 'identifier' ? child.text : child.namedChildren.find((inner) => inner.type === 'identifier')?.text ?? null));
    walkNamed(node.childForFieldName('body'), (inner) => {
      if (inner.type !== 'call' || !PY_SPAWNS.test(inner.childForFieldName('function')?.text ?? '')) return;
      const first = inner.childForFieldName('arguments')?.namedChildren.find((child) => child.type !== 'comment');
      const at = first?.type === 'identifier' ? params.indexOf(first.text) : -1;
      if (at !== -1) helpers.set(node.childForFieldName('name')?.text, at);
    });
  });
  const commands = new Set();
  walkNamed(root, (node) => {
    if (node.type !== 'call') return;
    const callee = node.childForFieldName('function')?.text ?? '';
    const args = node.childForFieldName('arguments')?.namedChildren.filter((child) => child.type !== 'comment') ?? [];
    let list = null;
    if (helpers.has(callee)) list = args[helpers.get(callee)] ?? null;
    else if (PY_SPAWNS.test(callee)) list = args[0] ?? null;
    // A name a loop binds from a literal list (for label, argv, env in legs:
    // run(label, argv)) is each command line the list holds.
    const candidates = list?.type === 'identifier' ? (lists.get(list.text) ? [lists.get(list.text)] : loopItems(node, list.text, lists)) : [list];
    for (const candidate of candidates) {
      if (candidate?.type !== 'list') continue;
      const items = candidate.namedChildren.filter((child) => child.type !== 'comment');
      const head = items[0];
      if (!(head?.text === 'sys.executable' || (head?.type === 'identifier' && interpreters.has(head.text)))) continue;
      const words = ['python'];
      for (const item of items.slice(1)) {
        if (item.type !== 'string') break;
        const text = item.namedChildren.filter((child) => child.type === 'string_content').map((child) => child.text).join('');
        if (/[\s'"]/.test(text) || text === '') break;
        // An interpreter flag before -m (python -O -m pytest) runs the same
        // module.
        if (words.length === 1 && /^-[A-Za-z]$/.test(text) && text !== '-m' && text !== '-c') continue;
        words.push(text);
      }
      if (words[1] === '-m' && words[2]) commands.add(words.join(' '));
    }
  });
  return { commands: [...commands].sort(), built: 0 };
}

/**
 * The script an Astro file's frontmatter holds, with the lines before and
 * after it blank so a site keeps its line, or null when the file opens with
 * no --- fence.
 */
export function astroFrontmatter(text) {
  const lines = text.replace(/^\uFEFF/, '').split('\n');
  let first = 0;
  while (first < lines.length && lines[first].trim() === '') first += 1;
  if (lines[first]?.trim() !== '---') return null;
  const end = lines.findIndex((line, index) => index > first && line.trim() === '---');
  if (end === -1) return null;
  return lines.map((line, index) => (index > first && index < end ? line : '')).join('\n');
}

// The path a file: URL built from a repository path names, relative to the
// importing file: pathToFileURL(x).href, pathToFileURL(x), or a const
// holding either. Null for anything else.
function fileUrlImport(root, node, path) {
  let value = node?.type === 'identifier' ? constValue(root, node.text) : node;
  if (value?.type === 'member_expression' && value.childForFieldName('property')?.text === 'href') value = value.childForFieldName('object');
  if (value?.type !== 'call_expression') return null;
  const fn = value.childForFieldName('function');
  const name = fn?.type === 'identifier' ? fn.text : fn?.type === 'member_expression' ? fn.childForFieldName('property')?.text : null;
  if (name !== 'pathToFileURL') return null;
  const argument = firstArgument(value);
  const target = argument ? scriptPath(argument, path) : null;
  if (target == null || target === '') return null;
  const from = posix.dirname(path);
  const relative = posix.relative(from === '.' ? '' : from, target);
  return relative.startsWith('.') ? relative : `./${relative}`;
}

// The items a Python loop binds a name to from a literal list: each element,
// or each tuple's element where an unpacked target holds the name, the list
// spelled in the loop or bound once to a name.
function loopItems(node, name, lists) {
  for (let scope = node.parent; scope; scope = scope.parent) {
    if (scope.type !== 'for_statement') continue;
    const left = scope.childForFieldName('left');
    const at = left?.type === 'identifier' ? (left.text === name ? -1 : null)
      : (left?.type === 'pattern_list' || left?.type === 'tuple_pattern') ? left.namedChildren.findIndex((child) => child.type === 'identifier' && child.text === name) : null;
    if (at == null || (at < 0 && left?.type !== 'identifier')) continue;
    let right = scope.childForFieldName('right');
    if (right?.type === 'identifier') right = lists.get(right.text) ?? null;
    if (right?.type !== 'list' && right?.type !== 'tuple') return [];
    const elements = right.namedChildren.filter((child) => child.type !== 'comment');
    return at === -1 ? elements : elements.filter((item) => item.type === 'tuple').map((item) => item.namedChildren.filter((child) => child.type !== 'comment')[at]).filter(Boolean);
  }
  return [];
}

function walkNamed(root, visit) {
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    visit(node);
    const children = node.namedChildren;
    for (let i = children.length - 1; i >= 0; i -= 1) stack.push(children[i]);
  }
}

function lineOf(node) {
  return node.startPosition.row + 1;
}

// The constructs the vendored grammars are known not to read, found on
// ai-rpg-engine, where the newest tree-sitter-typescript build (0.23.2, the
// same bytes as the vendored one) fails on all of them. A file is named by
// the line its first error starts on; one that matches none is counted
// without a name.
const UNREAD = [
  ['import-type-array', (line) => /\bimport\(\s*(['"`])[^'"`]*\1\s*\)(\s*\.\s*[A-Za-z_$][\w$]*)+\s*\[\s*\]/.test(line)],
  ['typeof-import-argument', (line) => /<\s*typeof\s+import\(/.test(line)],
  // Rasterize & Edit in JSX text: the grammar reads & there as the start of
  // a character reference, found on glyphstudio. At the error, or failing
  // that (a column counted past a wide character), between a tag's > and <.
  ['jsx-ampersand', (line, column) => (line[column] === '&' && !ENTITY.test(line.slice(column)))
    || />[^<>{}]*&(?![A-Za-z][A-Za-z0-9]*;|#[0-9]+;|#x[0-9A-Fa-f]+;)[^<>{}]*</.test(line)],
];
const ENTITY = /^&(?:[A-Za-z][A-Za-z0-9]*|#[0-9]+|#x[0-9A-Fa-f]+);/;

function unreadSyntax(root, source) {
  let first = null;
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node.type === 'ERROR' || node.isMissing) {
      if (first == null || node.startIndex < first.startIndex) first = node;
      continue;
    }
    for (const child of node.children) stack.push(child);
  }
  if (first == null) return null;
  const line = source.split('\n')[first.startPosition.row] ?? '';
  return UNREAD.find(([, test]) => test(line, first.startPosition.column))?.[0] ?? null;
}

// A string literal passed to import() or require() names its module as surely
// as an import statement does, so it resolves as one, kind dynamic-literal.
// Anything else passed is a dynamic site, left unresolved.
function collectScript(root, path = null, typed = false) {
  const imports = [];
  walkNamed(root, (node) => {
    if (node.type === 'import_statement' || node.type === 'export_statement') {
      const literal = jsString(node.childForFieldName('source'));
      if (literal == null) return;
      const site = { specifier: literal, kind: 'static', line: lineOf(node), bound: node.type === 'import_statement' ? importBinding(node, jsString) : exportBinding(node, jsString) };
      // export * from './x' hands on every name x exports, which is what a
      // barrel index does; export * as ns names one binding, so it is not.
      if (node.type === 'export_statement' && node.children.some((child) => child.type === '*')) site.reexportsAll = true;
      imports.push(site);
      return;
    }
    if (node.type !== 'call_expression') return;
    const fn = node.childForFieldName('function');
    if (!fn) return;
    if (isResolveCall(fn)) {
      const literal = jsString(firstArgument(node));
      if (literal != null) imports.push({ specifier: literal, kind: 'dynamic-literal', line: lineOf(node), locates: true, ...(optionalCall(node) ? { optional: true } : {}) });
      return;
    }
    const isImport = fn.type === 'import';
    const isRequire = fn.type === 'identifier' && fn.text === 'require';
    if (!isImport && !isRequire) return;
    // A comment beside the argument (import(/* @vite-ignore */ name)) is no
    // part of it, and a const the argument names holds what it loads.
    const first = firstArgument(node);
    const bound = first?.type === 'identifier' ? constValue(root, first.text) : null;
    const literal = jsString(first) ?? jsString(bound);
    const optional = optionalCall(node) ? { optional: true } : {};
    if (literal != null) {
      imports.push({ specifier: literal, kind: 'dynamic-literal', line: lineOf(node), bound: callBinding(node, isRequire ? 'require' : 'dynamic', jsString, typed), ...optional });
      return;
    }
    // require(join(ROOT, 'package.json')) reads the manifest for its fields;
    // it loads no module.
    if (manifestPath(bound ?? first)) {
      imports.push({ specifier: 'package.json', kind: 'manifest', line: lineOf(node) });
      return;
    }
    // import(COMMANDS[name]), or import(path) after const path =
    // COMMANDS[name], where COMMANDS is a const object literal of paths:
    // every path the table holds is one the call may load.
    const table = tableValues(root, first);
    if (table.length > 0) {
      for (const specifier of table) imports.push({ specifier, kind: 'dynamic-literal', line: lineOf(node), table: true });
      return;
    }
    // for (const { mod } of CASES) await import(mod), CASES a const array of
    // literal paths or of objects holding them: every path the loop hands it.
    const looped = loopValues(root, node, first);
    if (looped.length > 0) {
      for (const specifier of looped) imports.push({ specifier, kind: 'dynamic-literal', line: lineOf(node), table: true });
      return;
    }
    // import(pathToFileURL(resolve(HERE, '../tools/sim.mjs')).href), or the
    // same held in a const: the file the path names, as a relative import.
    const located = isImport && path != null ? fileUrlImport(root, first, path) : null;
    if (located != null) {
      imports.push({ specifier: located, kind: 'dynamic-literal', line: lineOf(node), ...optional });
      return;
    }
    imports.push({ specifier: first ? first.text : '', kind: 'dynamic', line: lineOf(node) });
  });
  return imports;
}

// The first argument of a call, past any comment beside it.
function firstArgument(call) {
  return call.childForFieldName('arguments')?.namedChildren.find((child) => child.type !== 'comment') ?? null;
}

// A load the code is ready to go without: inside a try, or with a .catch on
// what it returns.
function optionalCall(call) {
  if (call.parent?.type === 'member_expression' && call.parent.childForFieldName('property')?.text === 'catch') return true;
  for (let node = call.parent; node != null; node = node.parent) {
    if (node.type === 'try_statement') return true;
    if (node.type === 'function_declaration' || node.type === 'arrow_function' || node.type === 'function_expression' || node.type === 'method_definition') return false;
  }
  return false;
}

// join(ROOT, 'package.json') and its kin: a path call whose last argument
// is a package.json.
function manifestPath(node) {
  if (node?.type !== 'call_expression') return false;
  const name = node.childForFieldName('function')?.text ?? '';
  if (!/(^|\.)(join|resolve)$/.test(name)) return false;
  const args = node.childForFieldName('arguments')?.namedChildren.filter((child) => child.type !== 'comment') ?? [];
  const last = jsString(args[args.length - 1] ?? null);
  return last != null && /(^|\/)package\.json$/.test(last);
}

/**
 * The string values of the const object literal a dynamic import's argument
 * looks up: TABLE[key] itself, or a const bound to TABLE[key]. Empty when
 * the argument is anything else, or the name is declared more than once.
 */
function tableValues(root, arg) {
  let lookup = arg;
  if (lookup?.type === 'identifier') lookup = constValue(root, lookup.text);
  if (lookup?.type !== 'subscript_expression') return [];
  const object = lookup.childForFieldName('object');
  if (object?.type !== 'identifier') return [];
  const table = constValue(root, object.text);
  if (table?.type !== 'object') return [];
  const values = [];
  for (const pair of table.namedChildren) {
    if (pair.type !== 'pair') continue;
    const value = jsString(pair.childForFieldName('value'));
    if (value != null && !values.includes(value)) values.push(value);
  }
  return values;
}

/**
 * The literal values a for...of loop around a call binds a name to: each
 * literal of the array it loops over, or each object's literal under the
 * key the loop destructures into the name. Empty for anything else.
 */
function loopValues(root, call, arg) {
  if (arg?.type !== 'identifier') return [];
  for (let scope = call.parent; scope != null; scope = scope.parent) {
    if (scope.type !== 'for_in_statement') continue;
    const left = scope.childForFieldName('left');
    let key = null;
    if (left?.type === 'identifier') key = left.text === arg.text ? '' : null;
    else if (left?.type === 'object_pattern') {
      for (const part of left.namedChildren) {
        if (part.type === 'shorthand_property_identifier_pattern' && part.text === arg.text) key = part.text;
        if (part.type === 'pair_pattern' && part.childForFieldName('value')?.text === arg.text) key = part.childForFieldName('key')?.text ?? null;
      }
    }
    if (key == null) continue;
    let right = scope.childForFieldName('right');
    if (right?.type === 'identifier') right = constValue(root, right.text);
    if (right?.type !== 'array') return [];
    const values = [];
    for (const element of right.namedChildren) {
      let value = null;
      if (key === '') value = jsString(element);
      else if (element.type === 'object') {
        const pair = element.namedChildren.find((child) => child.type === 'pair' && (child.childForFieldName('key')?.text ?? '').replace(/^['"]|['"]$/g, '') === key);
        value = pair ? jsString(pair.childForFieldName('value')) : null;
      }
      if (value != null && !values.includes(value)) values.push(value);
    }
    return values;
  }
  return [];
}

// The value a const declares for a name, when the file declares it once.
function constValue(root, name) {
  const found = [];
  walkNamed(root, (node) => {
    if (node.type !== 'variable_declarator' || node.childForFieldName('name')?.text !== name) return;
    const declaration = node.parent;
    if (declaration?.type === 'lexical_declaration' && declaration.children.some((child) => child.type === 'const')) found.push(node.childForFieldName('value'));
    else found.push(null);
  });
  return found.length === 1 ? found[0] : null;
}

// require.resolve('@scope/pkg/json/x.json') and import.meta.resolve(...) load
// nothing, but the file they locate has to be there at run time, which is a
// dependency on its package as surely as an import is. One built at run time
// names no module, and unlike a dynamic import runs no code, so it is not a site.
function isResolveCall(fn) {
  if (fn.type !== 'member_expression' || fn.childForFieldName('property')?.text !== 'resolve') return false;
  const object = fn.childForFieldName('object');
  return (object?.type === 'identifier' && object.text === 'require') || object?.type === 'meta_property';
}

function jsString(node) {
  if (!node || node.type !== 'string') return null;
  const parts = node.namedChildren.filter((child) => child.type === 'string_fragment');
  if (parts.length === 0) return node.text === "''" || node.text === '""' ? '' : null;
  return parts.map((part) => part.text).join('');
}

const PYTHON_IMPORT_CALLS = new Set(['importlib.import_module', 'import_module', '__import__']);
const PYTHON_LOCATION_CALLS = new Set(['importlib.util.spec_from_file_location', 'util.spec_from_file_location', 'spec_from_file_location']);

// importlib.import_module and __import__ with a string literal name their
// module; spec_from_file_location names its file, read the way a landing's
// path is read (joins, __file__, .parent), and counts when that is exactly
// one tracked file. Either is kind dynamic-literal and resolves as an import.
function collectPython(root, path, places) {
  const imports = [];
  // A directory the file puts on its own import path (sys.path.insert(0,
  // join(dirname(__file__), "..", "scripts"))) is where its bare imports are
  // looked up first, as Python does once the line has run.
  const roots = [];
  walkNamed(root, (node) => {
    if (node.type !== 'call') return;
    const name = pythonCallee(node.childForFieldName('function'));
    if (name !== 'sys.path.insert' && name !== 'sys.path.append') return;
    const args = (node.childForFieldName('arguments')?.namedChildren ?? []).filter((child) => child.type !== 'comment' && child.type !== 'keyword_argument');
    const target = name === 'sys.path.insert' ? args[1] : args[0];
    if (!target) return;
    for (const value of pythonPathValues(target, path)) {
      const dir = value === '.' ? '' : value.replace(/\/+$/, '');
      if ((dir === '' || places.dirs.has(dir)) && !roots.includes(dir)) roots.push(dir);
    }
  });
  const stamp = (site) => (roots.length > 0 && site.kind !== 'dynamic' ? { ...site, roots: [...roots] } : site);
  walkNamed(root, (node) => {
    if (node.type === 'import_statement') {
      for (const child of node.namedChildren) {
        const specifier = pythonImported(child);
        if (specifier == null) continue;
        imports.push({ specifier, kind: 'static', line: lineOf(node) });
      }
      return;
    }
    if (node.type === 'import_from_statement') {
      const module = node.childForFieldName('module_name');
      if (!module) return;
      const wildcard = node.namedChildren.some((child) => child.type === 'wildcard_import');
      // The names imported from it, which are its submodules when it is a
      // namespace package (from pipeline import foundry_ingest), and may be
      // when it is a package whose __init__.py leaves them to be loaded.
      const names = node.namedChildren
        .filter((child) => child.startIndex !== module.startIndex && (child.type === 'dotted_name' || child.type === 'aliased_import'))
        .map((child) => (child.type === 'aliased_import' ? child.childForFieldName('name')?.text : child.text))
        .filter((name) => typeof name === 'string' && /^[A-Za-z_]\w*$/.test(name));
      imports.push({
        specifier: module.text,
        kind: wildcard ? 'wildcard' : 'static',
        line: lineOf(node),
        ...(names.length > 0 ? { names } : {}),
      });
      return;
    }
    if (node.type !== 'call') return;
    const name = pythonCallee(node.childForFieldName('function'));
    const args = node.childForFieldName('arguments');
    if (PYTHON_IMPORT_CALLS.has(name)) {
      const first = args?.namedChildren[0] ?? null;
      const literal = pythonLiteral(first);
      if (literal) imports.push({ specifier: literal, kind: 'dynamic-literal', line: lineOf(node) });
      else {
        // import_module(module, __package__) with module taken from a
        // module-level table of literal names (_LAZY = {"X": ("ai",
        // ".intelligence")}): every name the table holds is one it may load.
        const table = first?.type === 'identifier' ? pythonTableModules(root, node, first.text) : [];
        if (table.length > 0) for (const specifier of table) imports.push({ specifier, kind: 'dynamic-literal', line: lineOf(node), table: true });
        else imports.push({ specifier: pythonDynamicSpecifier(first), kind: 'dynamic', line: lineOf(node) });
      }
      return;
    }
    if (!PYTHON_LOCATION_CALLS.has(name)) return;
    const location = pythonArgument(args, 1, 'location');
    const named = location ? [...new Set(pythonPathValues(location, path))].filter((value) => places.files.has(value)) : [];
    if (named.length === 1) imports.push({ specifier: named[0], kind: 'dynamic-literal', line: lineOf(node), location: true });
    else imports.push({ specifier: location ? location.text : '', kind: 'dynamic', line: lineOf(node) });
  });
  return imports.map(stamp);
}

// The module names a name holds when the enclosing function binds it from a
// subscript of a module-level dict literal, by itself (module = T[name]) or
// unpacked from a tuple (feature, module = T[name]).
function pythonTableModules(root, from, name) {
  let scope = from.parent;
  while (scope && scope.type !== 'function_definition') scope = scope.parent;
  if (!scope) return [];
  let found = null;
  walkNamed(scope, (node) => {
    if (found || node.type !== 'assignment') return;
    const left = node.childForFieldName('left');
    const right = node.childForFieldName('right');
    if (right?.type !== 'subscript' || right.childForFieldName('value')?.type !== 'identifier') return;
    const at = left?.type === 'identifier' ? (left.text === name ? -1 : null)
      : (left?.type === 'pattern_list' || left?.type === 'tuple_pattern') ? left.namedChildren.findIndex((child) => child.text === name) : null;
    if (at == null || (at < -1)) return;
    if (at === -1 && left.type !== 'identifier') return;
    found = { table: right.childForFieldName('value').text, at };
  });
  if (!found) return [];
  const table = root.namedChildren
    .map((child) => (child.type === 'expression_statement' ? child.namedChildren[0] : null))
    .find((node) => node?.type === 'assignment' && node.childForFieldName('left')?.text === found.table)?.childForFieldName('right');
  if (table?.type !== 'dictionary') return [];
  const out = new Set();
  for (const pair of table.namedChildren.filter((child) => child.type === 'pair')) {
    let value = pair.childForFieldName('value');
    if (found.at >= 0) value = value?.type === 'tuple' ? value.namedChildren.filter((child) => child.type !== 'comment')[found.at] : null;
    const text = pythonLiteral(value);
    if (text && /^\.*[A-Za-z_][\w.]*$/.test(text)) out.add(text);
  }
  return [...out].sort();
}

function pythonLiteral(node) {
  if (node?.type !== 'string') return null;
  if (node.namedChildren.some((child) => child.type === 'interpolation' || child.type === 'escape_sequence')) return null;
  const text = node.namedChildren.filter((child) => child.type === 'string_content').map((child) => child.text).join('');
  return text === '' ? null : text;
}

function pythonArgument(args, index, keyword) {
  if (!args) return null;
  const children = args.namedChildren.filter((child) => child.type !== 'comment');
  const named = children.find((child) => child.type === 'keyword_argument' && child.childForFieldName('name')?.text === keyword);
  if (named) return named.childForFieldName('value');
  const positional = children.filter((child) => child.type !== 'keyword_argument');
  return positional[index] ?? null;
}

function pythonImported(node) {
  if (node.type === 'dotted_name' || node.type === 'relative_import') return node.text;
  if (node.type === 'aliased_import') return node.childForFieldName('name')?.text ?? null;
  return null;
}

function pythonCallee(fn) {
  if (!fn) return null;
  if (fn.type === 'identifier') return fn.text;
  if (fn.type !== 'attribute') return null;
  const object = pythonCallee(fn.childForFieldName('object'));
  const attribute = fn.childForFieldName('attribute');
  return object && attribute ? `${object}.${attribute.text}` : null;
}

function pythonDynamicSpecifier(node) {
  if (!node) return '';
  if (node.type === 'string') {
    const content = node.namedChildren.find((child) => child.type === 'string_content');
    return content ? content.text : '';
  }
  return node.text;
}
