import { createHash } from 'node:crypto';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { answered, CANNOT_SEE_SCHEMA, cutMarks, FACT_GROUP_SCHEMA, failed, freshnessSentences, group, provenance, PROVENANCE_SCHEMA } from './answer.js';
import { changesAnswerAsync } from './changes-tool.js';
import { checkChangeAnswerAsync } from './check-change-tool.js';
import { explainAnswer } from './explain-tool.js';
import { asName, unplainNames } from './data.js';
import { changedFilesAsync, checkoutStateAsync, mapHashes, stateAtAsync } from './freshness.js';
import { blobAtAsync, distanceFromHeadAsync, headAsync, inHistoryAsync, REF_PATTERN } from './git.js';
import { newerUpstream, noMapAdviceAsync, readCommittedMapAsync, readExportedMap, readSnapshotAtAsync, upstreamMapAsync } from './map.js';
import { overviewAnswer } from './overview-tool.js';
import { reachAnswer } from './reach-tool.js';
import { createRefresher } from './refresh.js';
import { refreshAnswerAsync, REFRESH_ANSWER } from './refresh-tool.js';
import { rereadAsync, rereadFacts } from './reread.js';
import { chooseRoot, fixRoots } from './roots.js';
import { outputSchema, problems } from './schema.js';
import { SIZE_NOTE, SIZE_PROPERTIES, sizeAnswer } from './size.js';
import { testGapsAnswer } from './test-gaps-tool.js';

/**
 * The sidecar's tools. Names, titles, descriptions and schemas are static
 * strings written here; nothing read from a repository ever reaches them.
 * Every tool only reads, so every one carries the same annotations.
 */

const READ_ONLY = Object.freeze({ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });

// How many changed files one answer reads again; a question about more is
// better answered by a refresh.
const REREAD_CAP = 20;

const QUESTION_PATH = {
  type: 'object',
  properties: { path: { type: 'string' } },
  required: ['path'],
};

const FOUND = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['file', 'directory', 'part'] },
    path: { type: ['string', 'null'] },
    part: { type: ['string', 'null'] },
  },
  required: ['kind', 'path', 'part'],
};

// What an answer narrowed by part or kind says it was narrowed to, and how
// many entries that did not match it leaves out.
const FILTER = {
  type: 'object',
  properties: { part: { type: 'string' }, kind: { type: 'string' }, left: { type: 'integer', minimum: 0 } },
  required: ['left'],
};

// The count and cut marks beside a list other than a fact list.
function listMarks(list) {
  return { [`${list}Total`]: { type: 'integer', minimum: 0 }, ...cutMarks(list) };
}

// Every answer: the question as asked, the facts in groups of one basis, and
// what Atlas cannot see for it; a tool adds what else it names. Any list may
// be cut to fit the answer's size, and then carries its marks.
function answerSchema(question, extra = {}) {
  const lists = Object.entries(extra).filter(([, schema]) => [schema.type].flat().includes('array')).map(([key]) => key);
  return {
    type: 'object',
    properties: {
      question,
      facts: { type: 'array', items: FACT_GROUP_SCHEMA },
      cannotSee: { type: 'array', items: CANNOT_SEE_SCHEMA },
      ...extra,
      ...listMarks('facts'),
      ...listMarks('cannotSee'),
      ...Object.assign({}, ...lists.map(listMarks)),
      filter: FILTER,
    },
    required: ['question', 'facts', 'cannotSee', ...Object.keys(extra)],
  };
}

const EXPLAIN_ANSWER = answerSchema(QUESTION_PATH, { found: FOUND });

// A test-gaps question may be about the whole repository.
const GAPS_ANSWER = answerSchema({
  type: 'object',
  properties: { path: { type: ['string', 'null'] } },
  required: ['path'],
}, {
  found: { ...FOUND, properties: { ...FOUND.properties, kind: { type: 'string', enum: ['repository', 'file', 'directory', 'part'] } } },
  suggestions: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        rule: { type: 'string', enum: ['G1', 'G2', 'G3', 'G4', 'G6'] },
        path: { type: 'string' },
        part: { type: 'string' },
        kind: { type: 'string' },
        facts: { type: 'object' },
        suggest: { type: 'object', properties: { runner: { type: 'string' }, text: { type: 'string' } }, required: ['text'] },
        source: { type: ['object', 'null'] },
      },
      required: ['rule', 'facts', 'suggest', 'source'],
    },
  },
});

// Every tool that answers from a map may be asked to answer from the map a
// ref holds, read with git, never checked out and never fetched.
const REF_ARGUMENT = {
  type: 'string',
  minLength: 1,
  maxLength: 200,
  pattern: REF_PATTERN,
  description: 'A ref this clone holds, such as origin/main, a tag or a commit: the answer comes from the Atlas map at that ref, '
    + 'and the files it names are read at that ref. Nothing is fetched. Left out, the map in the checkout answers.',
};

// Every tool but atlas_repos may be asked about another repository among
// the roots fixed when the server started (docs/atlas-buildup.spec.md,
// slice AN); atlas_repos lists them.
const REPO_ARGUMENT = {
  type: 'string',
  minLength: 1,
  maxLength: 1024,
  description: 'The repository to answer for, as atlas_repos lists it: its absolute path or its name. Only the repositories '
    + 'fixed when Atlas started are answered for. Left out, the repository Atlas was started in.',
};

// atlas_check_change compares the working tree with the map, so the map a ref
// holds must be made from a commit this checkout holds.
const CHECK_REF_ARGUMENT = {
  ...REF_ARGUMENT,
  description: 'A ref this clone holds whose Atlas map was made from a commit in the history of this checkout, such as the '
    + 'default branch a feature branch started from: the working tree is compared with that map. Nothing is fetched.',
};

const DEFINED = [
  {
    name: 'atlas_explain',
    title: 'Explain a file, directory or part',
    description: 'What one file, directory or part of this repository is, from its Atlas map: the part it is in and its role, '
      + 'the doors that run it or pass through its part, what it imports and what imports it, what it writes and who reads that, '
      + 'who writes it and who reads it when it is a place, the order of work inside it, and what it changes with. '
      + 'Every fact says how it was known, and the answer lists what Atlas cannot see for it. '
      + 'Give a path from the repository root, or a part name from atlas/boundaries.yaml.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          minLength: 1,
          maxLength: 1024,
          description: 'A file or directory, from the repository root, or the name of a part.',
        },
      },
      required: ['path'],
      additionalProperties: false,
    },
    outputSchema: outputSchema(PROVENANCE_SCHEMA, EXPLAIN_ANSWER),
    answer: (snapshot, repo, args) => {
      const result = explainAnswer(snapshot, repo, args.path);
      if (!result.ok) return result;
      return {
        ok: true,
        answer: { question: { path: args.path }, found: result.found, facts: result.facts, cannotSee: result.cannotSee },
        sentences: result.sentences,
        files: result.files,
      };
    },
  },
  {
    name: 'atlas_overview',
    title: 'Overview of the repository',
    description: 'What this repository is, from its Atlas map: its parts, every door work comes in by (its trigger, '
      + 'what it runs and what it sends), how far each door reaches, the main flow and the order of work in it, '
      + 'and where to start reading. Every fact says how it was known, and the answer lists what Atlas cannot see.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: outputSchema(PROVENANCE_SCHEMA, answerSchema({ type: 'object' })),
    answer: (snapshot) => overviewAnswer(snapshot),
  },
  {
    name: 'atlas_reach',
    title: 'What a change to these files reaches',
    description: 'What a change to these files reaches, from the Atlas map: the doors that run them or pass through their part, '
      + 'the files and parts that import them or read what they write (production and tests apart), followed as far as '
      + 'the code says; what is known only by text, a guess or history is listed one step out and not followed, and '
      + 'where the map stops is listed with what Atlas cannot see. With more than one repository among the roots it also '
      + 'names the other repositories that declare a package holding these files, each link with how it was made and the '
      + 'skew of the producer\'s map against the version the consumer resolved.',
    inputSchema: {
      type: 'object',
      properties: {
        paths: {
          type: 'array',
          minItems: 1,
          maxItems: 100,
          items: { type: 'string', minLength: 1, maxLength: 1024 },
          description: 'Files or directories, from the repository root.',
        },
      },
      required: ['paths'],
      additionalProperties: false,
    },
    outputSchema: outputSchema(PROVENANCE_SCHEMA, answerSchema({
      type: 'object',
      properties: { paths: { type: 'array', items: { type: 'string' } } },
      required: ['paths'],
    })),
    // With more than one repository among the roots it also names the others that declare a package holding these files.
    answer: (snapshot, repo, args, workspace) => reachAnswer(snapshot, args.paths, workspace ? { ...workspace, producer: repo } : null),
  },
  {
    name: 'atlas_test_gaps',
    title: 'What no test reaches, and what should',
    description: 'What no test imports or runs in this repository, a part, a directory or a file, from its Atlas map, and '
      + 'what should reach it: the test runs CI makes and the runner behind each, which parts and files tests reach and how, '
      + 'the code gaps ranked (on a shipping door\'s path, then fan-in, changes and failure paths; five shown with a count '
      + 'of the rest), and apart the test files no workflow runs, coverage not collected and installed commands nothing runs. '
      + 'Facts come first; each suggestion after them names its rule, the facts that triggered it and the source of what it '
      + 'suggests. Reach is not proof a test exercises a file. Give a path from the repository root or a part name, or none '
      + 'for the whole repository.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          minLength: 1,
          maxLength: 1024,
          description: 'A file or directory, from the repository root, or the name of a part; left out, the whole repository.',
        },
      },
      additionalProperties: false,
    },
    outputSchema: outputSchema(PROVENANCE_SCHEMA, GAPS_ANSWER),
    answer: (snapshot, repo, args) => testGapsAnswer(snapshot, repo, args.path),
  },
  {
    name: 'atlas_changes',
    title: 'What changed structurally since a commit',
    description: 'What changed structurally between the Atlas map committed at a commit and the map Atlas answers from: '
      + 'imports between parts gained or lost (a new cycle first), doors, new writers and readers of places, origins, '
      + 'the order of work, parts, and new files in no part, with the file counts.',
    inputSchema: {
      type: 'object',
      properties: {
        since: {
          type: 'string',
          minLength: 1,
          maxLength: 200,
          pattern: REF_PATTERN,
          description: 'A commit or ref whose tree holds an Atlas map, such as the base of a pull request.',
        },
      },
      required: ['since'],
      additionalProperties: false,
    },
    outputSchema: outputSchema(PROVENANCE_SCHEMA, answerSchema({
      type: 'object',
      properties: { since: { type: 'string' } },
      required: ['since'],
    }, { base: { type: 'object', properties: { commit: { type: 'string' } }, required: ['commit'] } })),
    answer: (snapshot, repo, args) => changesAnswerAsync(snapshot, repo, args.since),
  },
  {
    name: 'atlas_check_change',
    title: 'Check a change against the map',
    description: 'What a change does before it is committed, from the Atlas map and a re-read of only the changed files: '
      + 'the tests that reach them, the doors that run them or pass through their parts, the imports between parts '
      + 'gained or lost, files in no part, writers and readers gained or lost, and whether the map must be regenerated '
      + 'before commit. A change to a manifest, a workflow, a configuration file the engine reads or the boundary file, '
      + 'or a deleted file, gets "a full refresh is needed" and no partial answer. Give the changed files, or none to '
      + 'take every file that differs from the map.',
    inputSchema: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          minItems: 1,
          maxItems: 200,
          items: { type: 'string', minLength: 1, maxLength: 1024 },
          description: 'The changed files, from the repository root; left out, every file that differs from the map.',
        },
      },
      additionalProperties: false,
    },
    outputSchema: outputSchema(PROVENANCE_SCHEMA, answerSchema({
      type: 'object',
      properties: { files: { type: ['array', 'null'], items: { type: 'string' } }, from: { type: 'string', enum: ['given', 'checkout'] } },
      required: ['files', 'from'],
    }, {
      changed: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            path: { type: 'string' },
            status: { type: 'string', enum: ['modified', 'added', 'deleted', 'untracked', 'unmerged', 'unchanged'] },
            committed: { type: 'boolean' },
            uncommitted: { type: 'boolean' },
            part: { type: ['string', 'null'] },
          },
          required: ['path', 'status', 'committed', 'uncommitted', 'part'],
        },
      },
      verdict: {
        type: 'object',
        properties: {
          fullRefresh: {
            type: 'object',
            properties: { needed: { type: 'boolean' }, because: { type: 'array' } },
            required: ['needed', 'because'],
          },
          regenerate: {
            type: 'object',
            properties: { needed: { type: 'boolean' }, because: { type: 'array', items: { type: 'string' } }, alsoStale: { type: 'array', items: { type: 'string' } } },
            required: ['needed', 'because'],
          },
        },
        required: ['fullRefresh', 'regenerate'],
      },
    })),
    // It reads the changed files again itself, as they are and as the map
    // read them; the generic re-read beside the map's view would repeat it.
    rereadsItself: true,
    // It compares the working tree with the map, whatever map answers.
    readsTree: true,
    answer: (snapshot, repo, args) => checkChangeAnswerAsync(snapshot, repo, args),
  },
  {
    name: 'atlas_refresh',
    title: 'Map the checkout again',
    description: 'Maps this checkout again with this Atlas engine, in the background, into a cache outside the repository; '
      + 'the repository is never written. The first call starts the map; later calls report its progress, then that it '
      + 'finished. Answers keep using the map they had until the new one is swapped in whole, and every answer names '
      + 'the map it used.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: outputSchema(PROVENANCE_SCHEMA, REFRESH_ANSWER),
    refresh: true,
  },
  {
    name: 'atlas_repos',
    title: 'The repositories Atlas answers for',
    description: 'The repositories Atlas answers for, fixed when it started: each one\'s name and path, where it came from '
      + '(the --repos file, a root the client offered, or the directory Atlas was started in), whether it answers a call '
      + 'that names no repo, the commit and engine of the map it answers from, and how many commits its HEAD holds that '
      + 'the map was not made from. Pass a name or a path from here as repo to any other tool; any other repository is '
      + 'refused. An answer is at most 8 KB of JSON; a cut list says complete: false with a cursor for the rest, and '
      + 'full: true allows 64 KB.',
    inputSchema: {
      type: 'object',
      properties: { full: SIZE_PROPERTIES.full, cursor: SIZE_PROPERTIES.cursor },
      additionalProperties: false,
    },
    outputSchema: outputSchema(PROVENANCE_SCHEMA, answerSchema({ type: 'object' })),
    listsRoots: true,
  },
];

// Every tool that answers from a map takes the size arguments (full, part,
// kind, cursor) and says in its description how its answers are cut.
// Every tool but the refresh also takes a ref to answer from, and every
// tool but atlas_repos a repository.
const TOOLS = DEFINED.map((tool) => {
  if (tool.listsRoots) return tool;
  if (tool.refresh) return { ...tool, inputSchema: { ...tool.inputSchema, properties: { ...tool.inputSchema.properties, repo: REPO_ARGUMENT } } };
  return {
    ...tool,
    description: `${tool.description}${SIZE_NOTE}`,
    inputSchema: { ...tool.inputSchema, properties: { ...tool.inputSchema.properties, repo: REPO_ARGUMENT, ref: tool.readsTree ? CHECK_REF_ARGUMENT : REF_ARGUMENT, ...SIZE_PROPERTIES } },
  };
});

// The order the specification lists the questions in, by how often the
// evidence says each is asked: reachability first.
const ORDER = ['atlas_reach', 'atlas_explain', 'atlas_overview', 'atlas_check_change', 'atlas_test_gaps', 'atlas_changes', 'atlas_refresh', 'atlas_repos'];

/**
 * The tools of one server process, with the refresher whose snapshots they
 * answer from.
 *
 * @param {{ refresher?: ReturnType<typeof createRefresher> }} [options]
 */
export function createTools({ refresher = createRefresher() } = {}) {
  /** The tools as tools/list gives them, in a fixed order. */
  function listTools() {
    return [...TOOLS].sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name)).map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: tool.inputSchema,
      outputSchema: tool.outputSchema,
      annotations: { title: tool.title, ...READ_ONLY },
    }));
  }

  /**
   * The snapshot one answer is read from, chosen once: the newest refresh of
   * this checkout that its history holds and the committed map does not
   * postdate, else the committed map.
   */
  async function snapshotForAsync(repo) {
    const committed = await readCommittedMapAsync(repo.root);
    const committedCommit = committed.ok ? committed.snapshot.commit : null;
    const refreshed = refresher.snapshotForAsync
      ? await refresher.snapshotForAsync(repo.root, committedCommit)
      : refresher.snapshotFor(repo.root, committedCommit);
    if (refreshed) return { ok: true, snapshot: refreshed };
    return committed;
  }

  /**
   * @param {string} name a tool listTools names
   * @param {unknown} args the call's arguments
   * @param {{ fixed?: object, roots?: string[], cwd: string, repos?: object[] | null }} context
   *   fixed: the server's roots, resolved once (roots.js fixRoots); a caller
   *   without them, such as a test, gives the client's roots and --repos list
   * @returns {Promise<object>} the tool result: one text block and the structured content
   */
  async function callTool(name, args, context) {
    const tool = TOOLS.find((entry) => entry.name === name);
    const invalid = problems(tool.inputSchema, args);
    if (invalid.length > 0) {
      return failed(provenance(), { code: 'ATLAS_SIDECAR_INVALID_ARGUMENTS', details: invalid.slice(0, 8), whatToDo: `call ${name} with the arguments its input schema names` });
    }
    const fixed = context.fixed ?? fixRoots({ cwd: context.cwd, clientDirs: context.roots ?? [], repos: context.repos ?? null });
    if (tool.listsRoots) return reposAnswer(fixed, args);
    const chosen = chooseRoot(fixed, args.repo);
    if (chosen.error) return failed(provenance(), chosen.error);
    // An answer names its repository whenever the server has more than one.
    const repo = { ...chosen.repo, shown: chosen.count > 1 };
    if (repo.exported) return exportedAnswer(tool, repo, args);
    const ref = tool.refresh ? null : args.ref ?? null;
    const read = ref ? await readSnapshotAtAsync(repo.root, ref) : await snapshotForAsync(repo);
    if (tool.refresh) return refreshAnswerAsync(refresher, repo, read.ok ? read.snapshot : null);
    if (!read.ok) {
      const [tip, error] = await Promise.all([
        headAsync(repo.root),
        ref ? Promise.resolve(read.error) : withNoMapAdviceAsync(repo.root, read.error),
      ]);
      return failed(provenance({ repo, head: tip }), error);
    }
    const { snapshot } = read;
    if (ref && tool.readsTree) {
      // The working tree is compared with the map at the ref only when the
      // checkout holds the commit that map was made from; otherwise what
      // differs would mix this change with the commits the checkout lacks.
      if (!(await inHistoryAsync(repo.root, snapshot.commit))) {
        return failed(provenance({ repo, snapshot, head: await headAsync(repo.root) }), {
          code: 'ATLAS_SIDECAR_MAP_FOREIGN',
          details: [`${snapshot.label} was made from ${snapshot.commit.slice(0, 7)}, which is not in this checkout's history, and ${name} compares this checkout's working tree with the map`],
          whatToDo: `ask ${name} without ref after atlas_refresh, or with a ref whose map was made from a commit this checkout holds; the other tools answer from ${ref} as it is`,
        });
      }
      snapshot.ref.treeCompared = true;
    }
    let workspace = null;
    if (tool.name === 'atlas_reach' && fixed.roots.length > 1) {
      const preloaded = new Map(await Promise.all(fixed.roots.map(async (root) => [
        root.key,
        root.exported ? readExportedMap(root.root) : await snapshotForAsync(root),
      ])));
      workspace = { roots: fixed.roots, snapshotOf: (root) => preloaded.get(root.key) };
    }
    // Run the tool handler before checking repository freshness so invalid or
    // failing queries never pay for a git status / diff scan, and valid
    // queries can scope freshness checks to only the paths the answer names.
    const result = await tool.answer(snapshot, repo, args, workspace);
    if (!result.ok) {
      const [tip, upstream] = await Promise.all([
        result.head !== undefined ? Promise.resolve(result.head) : headAsync(repo.root),
        ref ? Promise.resolve(null) : upstreamMapAsync(repo.root),
      ]);
      const shown = newerUpstream(upstream) ? upstream : null;
      return failed(provenance({ repo, snapshot, head: tip, upstream: shown }), result.error, unplainNames(snapshot));
    }
    const known = mapHashes(snapshot.structure);
    const files = [...result.files, ...pathsIn(result.answer, known)];
    // Asked of the checkout's own map, an answer says when the fetched
    // upstream holds another map the checkout may be behind, and names the
    // ref to pass; it never switches to it by itself.
    const statePromise = result.state
      ? completeScopedStateAsync(repo.root, snapshot.commit, result.state, files)
      : (ref && !tool.readsTree
        ? stateAtAsync(repo.root, snapshot.commit, snapshot.ref.commit, { paths: files })
        : checkoutStateAsync(repo.root, snapshot.commit, { paths: files }));
    const [state, upstream] = await Promise.all([
      statePromise,
      ref ? Promise.resolve(null) : upstreamMapAsync(repo.root),
    ]);
    const shown = newerUpstream(upstream) ? upstream : null;
    const changed = await changedFilesAsync(repo.root, snapshot, state, files);
    const sentences = [...freshnessSentences(snapshot, changed), ...result.sentences];
    // A file asked about that changed after the map is read again, and what
    // it does now is set beside what the map says it did.
    const asked = new Set(tool.rereadsItself ? [] : result.files);
    // At a ref, a file is read as the ref holds it.
    const present = async (path) => (state.at ? (await blobAtAsync(repo.root, state.at, path)) != null : access(join(repo.root, path)).then(() => true, () => false));
    const candidates = changed.map((entry) => entry.path).filter((path) => asked.has(path));
    const presence = await Promise.all(candidates.map((path) => present(path)));
    const rereadable = candidates.filter((_, i) => presence[i]).slice(0, REREAD_CAP);
    if (rereadable.length > 0) {
      for (const reading of await rereadAsync(snapshot, repo, rereadable, { at: state.at ?? null })) {
        const view = rereadFacts(snapshot, reading);
        result.answer.facts.push(...view.facts);
        result.answer.cannotSee.push(...view.cannotSee);
        sentences.push(view.sentence);
      }
    }
    // The names the text quotes as data, taken before any list is cut, so a
    // name a sentence keeps is quoted though its entry was cut.
    const names = unplainNames(snapshot, result.answer);
    // Narrowed as asked, most important first, and cut to its size.
    const sized = sizeAnswer({ tool: name, snapshot, args, atlas: provenance({ repo, snapshot, head: state.head, changed, upstream: shown }), answer: result.answer, sentences, names });
    if (sized.error) return failed(provenance({ repo, snapshot, head: state.head, upstream: shown }), sized.error, names);
    return answered(sized.atlas, sized.answer, sized.sentences, names);
  }

  /**
   * An answer for a tree exported without its history: from atlas/ alone,
   * by the tools that need nothing else. No commit is checked, nothing is
   * said to have changed after the map, and no file is read again.
   */
  function exportedAnswer(tool, repo, args) {
    if (!MAP_ONLY.includes(tool.name) || args.ref != null) {
      return failed(provenance({ repo }), exportedRefusal(tool.name, args.ref != null));
    }
    const read = readExportedMap(repo.root);
    if (!read.ok) return failed(provenance({ repo }), read.error);
    const { snapshot } = read;
    const result = tool.answer(snapshot, repo, args);
    if (!result.ok) return failed(provenance({ repo, snapshot }), result.error, unplainNames(snapshot));
    const names = unplainNames(snapshot, result.answer);
    const sentences = [...freshnessSentences(snapshot, []), ...result.sentences];
    const sized = sizeAnswer({ tool: tool.name, snapshot, args, atlas: provenance({ repo, snapshot }), answer: result.answer, sentences, names });
    if (sized.error) return failed(provenance({ repo, snapshot }), sized.error, names);
    return answered(sized.atlas, sized.answer, sized.sentences, names);
  }

  /**
   * atlas_repos: every root, with the map an answer about it would use, read
   * as that answer would read it, and the commits HEAD holds since. No file
   * of the repository is read beyond its map.
   */
  async function reposAnswer(fixed, args) {
    const { roots } = fixed;
    const fallback = chooseRoot(fixed, undefined).repo ?? null;
    const items = await Promise.all(roots.map(async (root) => {
      const [read, tip] = await Promise.all([
        root.exported ? Promise.resolve(readExportedMap(root.root)) : snapshotForAsync(root),
        root.exported ? Promise.resolve(null) : headAsync(root.root),
      ]);
      const map = read.ok ? { snapshot: read.snapshot.id, commit: read.snapshot.commit, engine: read.snapshot.engine } : null;
      const since = map && tip ? (await distanceFromHeadAsync(root.root, map.commit))?.behind ?? null : null;
      return {
        name: root.name,
        path: root.real,
        from: root.from,
        default: fallback != null && root.key === fallback.key,
        exported: root.exported,
        head: tip,
        map,
        ...(read.ok ? {} : { mapProblem: read.error.code }),
        headAhead: since,
      };
    }));
    const sentences = [
      `Atlas answers for ${items.length === 1 ? '1 repository' : `${items.length} repositories`}, fixed when it started${fixed.fromFile ? ' from the --repos file' : ''}; `
        + (fallback ? `a call that names no repo answers for ${asName(fallback.name)}.` : 'a call that names no repo is refused, since Atlas was started in none of them.'),
      // A Windows path is shown with forward slashes, which repo takes as well,
      // so it reads as one name and is not quoted for its backslashes.
      ...items.map((item) => `${asName(item.name)} at ${asName(item.path.replaceAll('\\', '/'))} (${item.from}): ${mapWords(item)}.`),
    ];
    // The roots are the answer's subject: a digest of their real paths keys
    // its cursors, as a map's commit keys those of an answer from a map.
    const subject = { id: 'roots', commit: createHash('sha256').update(roots.map((root) => root.key).join('\0')).digest('hex'), structure: { boundaries: [] } };
    const answer = { question: {}, facts: [group('repositories', 'declared', items)], cannotSee: [] };
    const sized = sizeAnswer({ tool: 'atlas_repos', snapshot: subject, args, atlas: provenance(), answer, sentences });
    if (sized.error) return failed(provenance(), sized.error);
    return answered(sized.atlas, sized.answer, sized.sentences);
  }

  return { listTools, callTool, stop: () => refresher.stopAll() };
}

// What atlas_repos says of one root's map.
function mapWords(item) {
  if (!item.map) return `no map Atlas can answer from (${item.mapProblem})`;
  const made = `map ${item.map.commit.slice(0, 7)} made by ${item.map.engine ? `Atlas ${item.map.engine}` : 'an Atlas that did not record its version'}`;
  if (item.exported) return `${made}, a tree exported without its history`;
  if (item.headAhead == null) return `${made}; HEAD's commits since it cannot be counted`;
  if (item.headAhead === 0) return `${made}; HEAD holds no commit it was not made from`;
  return `${made}; HEAD holds ${item.headAhead === 1 ? '1 commit' : `${item.headAhead} commits`} it was not made from`;
}

const shared = createTools();

/** The tools of this process, as the server lists them. */
export const listTools = shared.listTools;
/** A call to one of this process's tools. */
export const callTool = shared.callTool;
/** Stops a refresh still running when the server's input closes. */
export const stopTools = shared.stop;

// If a tool (such as atlas_check_change with explicit files) already ran a
// scoped status/diff check, top it up only for additional paths named in the
// answer rather than re-scanning the repository.
async function completeScopedStateAsync(root, commit, state, files) {
  if (!state.scoped) return state;
  const covered = state.coveredPaths ?? [];
  const isCovered = (path) => covered.some((base) => path === base || path.startsWith(`${base}/`));
  const extraPaths = [...new Set(files)].filter((path) => path && path !== 'atlas' && !path.startsWith('atlas/') && !isCovered(path));
  if (extraPaths.length === 0) return state;
  const extra = await checkoutStateAsync(root, commit, { paths: extraPaths });
  for (const path of extra.committed) state.committed.add(path);
  for (const [path, code] of extra.uncommitted) state.uncommitted.set(path, code);
  return state;
}

// Every tracked path an answer's facts name, in the order they appear, so
// the provenance can say which of them changed after the map.
function pathsIn(answer, known) {
  const dirs = new Set();
  for (const file of known.keys()) for (let at = file.indexOf('/'); at !== -1; at = file.indexOf('/', at + 1)) dirs.add(file.slice(0, at));
  const out = [];
  const visit = (value) => {
    if (typeof value === 'string') {
      const path = value.endsWith('/') ? value.slice(0, -1) : value;
      if (known.has(path) || dirs.has(path)) out.push(path);
      return;
    }
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') for (const key of ['by', 'path', 'file', 'place', 'a', 'b']) if (key in value) visit(value[key]);
  };
  for (const factGroup of answer.facts ?? []) visit(factGroup.items);
  return out;
}

// A checkout with no map is told first of a fetched ref that holds one, then
// of atlas_refresh, and last of a map made and committed here: a clone a few
// commits behind is not a repository without a map.
async function withNoMapAdviceAsync(root, error) {
  if (error.code !== 'ATLAS_SIDECAR_NO_MAP') return error;
  const { steps, offered } = await noMapAdviceAsync(root, { passRef: (name) => `ask again with ref ${name}`, refresh: true });
  return {
    ...error,
    details: [...error.details, ...(offered ? [`${offered.name} (${offered.commit.slice(0, 7)}) holds a map`] : [])],
    whatToDo: steps.join('; else '),
  };
}

// The tools that answer from the map alone, and so answer in an exported tree.
const MAP_ONLY = ['atlas_overview', 'atlas_explain', 'atlas_reach', 'atlas_test_gaps'];

// A question an exported tree cannot answer: it has no history for a ref, a
// commit to compare with or a checkout to map.
function exportedRefusal(name, ref) {
  return {
    code: 'ATLAS_NOT_A_REPOSITORY',
    details: [ref ? 'a ref is read from git history, and an exported tree has none' : `${name} needs a git repository, and this is a tree exported without its history`],
    whatToDo: `in an exported tree, ${MAP_ONLY.join(', ')} answer from atlas/ without a ref; ${ref ? 'ask without ref' : `run ${name} in a clone of the repository`}`,
  };
}
