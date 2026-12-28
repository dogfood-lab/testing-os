/**
 * Weekly render of every public repository that has adopted Atlas.
 * Listing and clones are unauthenticated. A token is used only to push
 * atlas-render and to open or comment on an issue.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import {
  BACKOFF_MS,
  ENGINE,
  HISTORY_CAP,
  REPO_BUDGET_MS,
  RENDER_FILES,
  WINDOW_DAYS,
  appendHistory,
  changeCount,
  cloneWithBackoff,
  commandReason,
  defaultRun,
  earlierWindow,
  fleetIndex,
  headSha,
  historyEntry,
  mergeFleet,
  renderOne,
  shallowSinceDate,
  skipReason,
  stateFrom,
  unauthenticatedGitEnv,
} from '@dogfood-lab/atlas/fleet';

// The render of one repository, its history and the state and fleet shapes
// live in the package, shared with the container service; this script keeps
// what is GitHub's: the listing, the render branch and the issue.
export { BACKOFF_MS, HISTORY_CAP, REPO_BUDGET_MS, WINDOW_DAYS, appendHistory, changeCount, earlierWindow, historyEntry, shallowSinceDate };

export const ORGS = ['mcp-tool-shop-org', 'dogfood-lab'];
export const HOME = 'dogfood-lab/testing-os';
// The render branch as agents and the site read it: every file the run writes, over plain HTTP.
export const RAW_BRANCH = `https://raw.githubusercontent.com/${HOME}/atlas-render/`;
export const JOB_BUDGET_MS = 50 * 60 * 1000;
const PUBLIC_HEADERS = {
  accept: 'application/vnd.github+json',
  'user-agent': 'atlas-render',
  'x-github-api-version': '2022-11-28',
};

// A run removes at most this many folders, or this share of those present,
// whichever is larger, unless ATLAS_RENDER_ALLOW_REMOVALS says more. A
// listing that succeeds but comes back empty or cut short (an API fault, a
// token that lost an org) would otherwise blank the public site.
export const REMOVAL_FLOOR = 3;
export const REMOVAL_SHARE = 0.1;

function renderError(code, message, hint) {
  return Object.assign(new Error(message), { code, hint });
}

/**
 * The removals a person has allowed this run, from ATLAS_RENDER_ALLOW_REMOVALS:
 * null when unset or empty, else a whole number. Anything else stops the run
 * before a repository is cloned.
 */
export function removalAllowance(env) {
  const raw = String(env.ATLAS_RENDER_ALLOW_REMOVALS ?? '').trim();
  if (raw === '') return null;
  if (!/^\d+$/.test(raw)) {
    throw renderError('ATLAS_RENDER_BAD_ALLOWANCE', `ATLAS_RENDER_ALLOW_REMOVALS is ${JSON.stringify(raw)}, not a count of repositories`,
      'set it to the number of repository folders this run may remove, or leave it empty');
  }
  return Number(raw);
}

function repoRootDefault() {
  return join(dirname(fileURLToPath(import.meta.url)), '..');
}

export function readExclusions(text) {
  const names = new Set();
  for (const line of String(text).split(/\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    names.add(trimmed);
  }
  return names;
}

export function rejectForeignPaths(paths, publicNames) {
  const foreign = [];
  for (const path of paths) {
    if (path.startsWith('.github/')) foreign.push(path);
    const match = /^indexes\/atlas\/([^/]+)\/([^/]+)(?:\/|$)/.exec(path);
    if (!match) continue;
    const name = `${match[1]}/${match[2]}`;
    if (!publicNames.has(name)) foreign.push(path);
  }
  if (foreign.length > 0) {
    throw new Error(`refusing to publish a path outside the public listing: ${foreign.join(', ')}`);
  }
}

function header(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(name);
  const found = Object.keys(headers).find((key) => key.toLowerCase() === name.toLowerCase());
  return found ? headers[found] : null;
}

function nextLink(headers) {
  const link = header(headers, 'link');
  if (!link) return null;
  const part = link.split(',').find((entry) => /rel="next"/.test(entry));
  const match = part && part.match(/<([^>]+)>/);
  return match ? match[1] : null;
}

async function github(fetchImpl, url, extraHeaders = {}) {
  const response = await fetchImpl(url, { headers: { ...PUBLIC_HEADERS, ...extraHeaders } });
  const status = response.status ?? (response.ok === false ? 500 : 200);
  const ok = response.ok ?? status < 400;
  let json = null;
  if (ok && typeof response.json === 'function') json = await response.json();
  return { ok, status, json, headers: response.headers };
}

export async function listPublic(fetchImpl) {
  const repos = [];
  for (const org of ORGS) {
    let url = `https://api.github.com/orgs/${org}/repos?type=public&per_page=100`;
    while (url) {
      const page = await github(fetchImpl, url);
      if (!page.ok) throw new Error(`listing ${org} failed: ${page.status}`);
      for (const repo of page.json ?? []) {
        if (repo.visibility !== 'public' || repo.archived === true) continue;
        if (typeof repo.full_name !== 'string') continue;
        repos.push({ fullName: repo.full_name, defaultBranch: repo.default_branch || 'main' });
      }
      url = nextLink(page.headers);
    }
  }
  return repos;
}

async function readJsonUrl(fetchImpl, url) {
  const response = await github(fetchImpl, url);
  if (!response.ok) return null;
  return response.json;
}

function gitError(message, result) {
  const detail = (result?.stderr || result?.stdout || '').trim().slice(0, 200);
  return detail ? `${message}: ${detail}` : message;
}

export function pushAuthEnv(token) {
  const env = unauthenticatedGitEnv();
  if (!token) return env;
  env.GIT_CONFIG_COUNT = '2';
  env.GIT_CONFIG_KEY_1 = 'http.extraheader';
  env.GIT_CONFIG_VALUE_1 = `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`;
  return env;
}

async function defaultBranchHead(run, fullName, branch) {
  const url = `https://github.com/${fullName}.git`;
  const result = await run('git', ['ls-remote', '--heads', '--', url, branch], { env: unauthenticatedGitEnv() });
  const sha = result?.status === 0 ? headSha(result.stdout) : null;
  if (!sha) throw new Error(commandReason('head', result));
  return { branch, sha };
}

function openIds(envelope) {
  const ids = new Set();
  for (const row of envelope?.rows ?? []) {
    if (row.state === 'open' && row.id) ids.add(row.id);
  }
  return ids;
}

function rowLine(row) {
  if (row.rule === 'two-may-be-one') return `${row.rule} ${(row.boundaries ?? []).join(' · ')}`;
  if (row.rule === 'file-moved') return `${row.rule} ${row.boundary} ${row.file} → ${row.partner_boundary}`;
  return `${row.rule} ${row.boundary ?? ''}`.trim();
}

function diffRows(beforeEnvelope, afterEnvelope) {
  const before = new Map((beforeEnvelope?.rows ?? []).filter((row) => row.state === 'open').map((row) => [row.id, row]));
  const after = new Map((afterEnvelope?.rows ?? []).filter((row) => row.state === 'open').map((row) => [row.id, row]));
  const opened = [];
  const cleared = [];
  for (const [id, row] of after) if (!before.has(id)) opened.push(row);
  for (const [id, row] of before) if (!after.has(id)) cleared.push(row);
  return { opened, cleared };
}

// The history already on the render branch. Absent is a first run; any other
// failure is not, and returns undefined so the render writes no history.json
// and the branch keeps the one it has, rather than restarting a year of
// entries from one.
async function previousHistory(fetchImpl, fullName) {
  const url = `${RAW_BRANCH}indexes/atlas/${fullName}/history.json`;
  let response;
  try {
    response = await github(fetchImpl, url);
  } catch {
    return undefined;
  }
  if (response.status === 404) return null;
  if (!response.ok) return undefined;
  const doc = response.json;
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || !Array.isArray(doc.entries)) return undefined;
  return doc;
}

// One public repository, cloned fresh from GitHub into scratch; the last
// render's divergence and history are read from the render branch.
function renderPublic({ run, sleep, fetchImpl, repoRoot, fullName, branch, sha, now, state, outRoot, log, engine }) {
  return renderOne({
    engine,
    run,
    fullName,
    sha,
    now,
    state,
    outRoot,
    log,
    cli: join(repoRoot, 'packages', 'atlas', 'cli.js'),
    checkout: async ({ remaining, since }) => {
      const dir = mkdtempSync(join(tmpdir(), 'atlas-clone-'));
      const env = unauthenticatedGitEnv();
      const cloned = await cloneWithBackoff({
        run, sleep, url: `https://github.com/${fullName}.git`, branch, dest: dir, timeoutMs: remaining, since, env,
      });
      return { ...cloned, dir, env, dispose: () => rmSync(dir, { recursive: true, force: true }) };
    },
    previous: {
      divergence: () => readJsonUrl(fetchImpl, `${RAW_BRANCH}indexes/atlas/${fullName}/divergence.json`),
      history: () => previousHistory(fetchImpl, fullName),
    },
  });
}

function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...filesUnder(abs));
    else found.push(abs);
  }
  return found;
}

function issueBody(date, changes) {
  const lines = [`Compare: https://github.com/${HOME}/compare/main...atlas-render`, ''];
  for (const change of changes) {
    lines.push(`## ${change.repo}`);
    for (const row of change.opened) lines.push(`opened: ${rowLine(row)}`);
    for (const row of change.cleared) lines.push(`cleared: ${rowLine(row)}`);
    if (change.opened.length === 0 && change.cleared.length === 0) lines.push('unchanged');
    lines.push('');
  }
  return { title: `atlas: divergence changed ${date}`, body: lines.join('\n') };
}

async function publishIssue(issues, date, changes) {
  const { title, body } = issueBody(date, changes);
  const open = await issues.listOpen();
  const existing = (open ?? []).find((issue) => typeof issue.title === 'string' && issue.title.startsWith('atlas: divergence changed'));
  if (existing) {
    await issues.comment(existing.number, body);
    return { action: 'comment', number: existing.number, title };
  }
  await issues.create(title, body);
  return { action: 'open', title };
}

export async function renderFleet(options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
  const run = options.run ?? defaultRun;
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const now = options.now ? options.now() : new Date();
  const dryRun = options.dryRun === true;
  const allowRemovals = removalAllowance(options.env ?? process.env);
  const repoRoot = options.repoRoot ?? repoRootDefault();
  // The job runs the engine in this tree, which changes between releases
  // without the version moving, so the stamp carries the tree's commit too.
  const engine = options.engine ?? (process.env.GITHUB_SHA ? `${ENGINE}+${process.env.GITHUB_SHA.slice(0, 12)}` : ENGINE);
  const logs = [];
  const log = (line) => {
    logs.push(line);
    if (options.log) options.log(line);
    else process.stdout.write(`${line}\n`);
  };
  const excludeText = existsSync(join(repoRoot, 'indexes', 'atlas', 'exclude.txt'))
    ? readFileSync(join(repoRoot, 'indexes', 'atlas', 'exclude.txt'), 'utf8')
    : '';
  const excluded = readExclusions(excludeText);
  const listed = await listPublic(fetchImpl);
  const publicNames = new Set(listed.map((repo) => repo.fullName));
  log(`listed ${listed.length} public repositories`);
  let work = listed.filter((repo) => !excluded.has(repo.fullName));
  if (options.only) work = work.filter((repo) => repo.fullName === options.only);
  work.sort((a, b) => (a.fullName < b.fullName ? -1 : a.fullName > b.fullName ? 1 : 0));
  const clock = options.clock ?? (() => new Date());
  const jobStartedMs = clock().getTime();
  const jobBudgetMs = options.jobBudgetMs ?? JOB_BUDGET_MS;
  const stateResponse = await readJsonUrl(fetchImpl, `${RAW_BRANCH}indexes/atlas/state.json`);
  const previousFleet = await readJsonUrl(fetchImpl, `${RAW_BRANCH}indexes/atlas/fleet.json`);
  const state = stateFrom(stateResponse);
  const ownOut = !options.outRoot;
  const outRoot = options.outRoot ?? mkdtempSync(join(tmpdir(), 'atlas-out-'));
  const renderedNow = [];
  const withHistory = new Set();
  const changes = [];
  let changed = false;
  try {
  for (let index = 0; index < work.length; index += 1) {
    if (clock().getTime() - jobStartedMs >= jobBudgetMs) {
      const remain = work.length - index;
      const noun = remain === 1 ? 'repository remains' : 'repositories remain';
      log(`job budget reached, ${remain} ${noun}`);
      break;
    }
    const repo = work[index];
    let head;
    try {
      head = await defaultBranchHead(run, repo.fullName, repo.defaultBranch);
    } catch (error) {
      const reason = error.message || 'head';
      state.failures[repo.fullName] = { commit: null, at: now.toISOString(), reason };
      log(`failure ${repo.fullName} ${reason}`);
      continue;
    }
    const before = (previousFleet?.repositories ?? []).find((entry) => entry?.repo === repo.fullName);
    const skip = skipReason(state.rendered[repo.fullName], head.sha, before, engine);
    if (skip) {
      log(`skip ${repo.fullName} ${skip}`);
      continue;
    }
    let result;
    try {
      result = await renderPublic({
        run, sleep, fetchImpl, repoRoot, fullName: repo.fullName, branch: head.branch, sha: head.sha, now, state, outRoot, log, engine,
      });
    } catch (error) {
      state.failures[repo.fullName] = { commit: head.sha, at: now.toISOString(), reason: error.message || 'map' };
      rmSync(join(outRoot, ...repo.fullName.split('/')), { recursive: true, force: true });
      log(`failure ${repo.fullName} ${error.message || 'map'}`);
      continue;
    }
    if (result.kind !== 'rendered') continue;
    renderedNow.push(result.entry);
    if (result.historyWritten) withHistory.add(repo.fullName);
    const delta = diffRows(result.previous, result.envelope);
    if (delta.opened.length > 0 || delta.cleared.length > 0) {
      changed = true;
      changes.push({ repo: repo.fullName, ...delta });
    }
  }
  for (const bucket of [state.rendered, state.failures]) {
    for (const name of Object.keys(bucket)) {
      if (!publicNames.has(name)) delete bucket[name];
    }
  }
  const keep = (name) => publicNames.has(name) && !excluded.has(name) && !state.rendered[name]?.notMapped;
  const fleet = mergeFleet(previousFleet?.repositories, renderedNow, keep, now);
  const onList = new Set([...publicNames].filter(keep));
  const date = now.toISOString().slice(0, 10);
  const paths = ['indexes/atlas/state.json', 'indexes/atlas/fleet.json', 'indexes/atlas/llms.txt'];
  for (const entry of renderedNow) {
    const names = [...RENDER_FILES, 'divergence.json', ...(withHistory.has(entry.repo) ? ['history.json'] : [])];
    for (const name of names) paths.push(`indexes/atlas/${entry.repo}/${name}`);
  }
  rejectForeignPaths(paths, publicNames);
  const fleetDoc = { generatedAt: now.toISOString(), repositories: fleet };
  const index = fleetIndex(fleetDoc, `${RAW_BRANCH}indexes/atlas/`);
  log(`would commit atlas: weekly render ${date}`);
  for (const path of paths) log(`file ${path}`);
  let issue = null;
  if (!dryRun) {
    if (options.writeBranch) {
      const rendered = renderedNow.map((entry) => entry.repo);
      await options.writeBranch({ state, fleet: fleetDoc, index, outRoot, paths, rendered, onList, allowRemovals, date, publicNames, log });
    }
    if (changed && options.issues) issue = await publishIssue(options.issues, date, changes);
  }
  return { logs, state, fleet: fleetDoc, index, paths, changed, changes, issue, publicCount: listed.length };
  } finally {
    if (ownOut) rmSync(outRoot, { recursive: true, force: true });
  }
}

const USAGE = `Usage:
  node scripts/atlas-render.mjs [options]

Weekly render of every public repository that has adopted Atlas.

Options:
  --dry-run             render without pushing atlas-render or opening/commenting on issues
  --only <owner/repo>   render only a single repository from the public listing
  -h, --help            print this help message and exit 0
`;

function parseCliArgs(argv) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: {
      'dry-run': { type: 'boolean', default: false },
      only: { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.only !== undefined) {
    const trimmed = values.only.trim();
    if (!trimmed || trimmed.startsWith('-')) {
      throw new Error(`Option '--only' requires a repository value (got ${JSON.stringify(values.only)})`);
    }
  }
  return {
    dryRun: values['dry-run'],
    only: values.only ?? null,
    help: values.help,
  };
}

async function main() {
  const { dryRun, only, help } = parseCliArgs(process.argv.slice(2));
  if (help) {
    process.stdout.write(USAGE);
    return;
  }
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
  const issues = !dryRun && token ? githubIssues(globalThis.fetch.bind(globalThis), token) : null;
  const result = await renderFleet({
    dryRun,
    only,
    issues,
    writeBranch: dryRun ? null : (payload) => commitBranch(payload, token),
  });
  process.stdout.write(`public ${result.publicCount}\n`);
}

const MAX_ISSUE_ERROR_DETAIL = 200;

async function readIssueErrorDetail(response, token) {
  let raw = '';
  if (typeof response?.text === 'function') {
    try {
      raw = await response.text();
    } catch {
      raw = '';
    }
  }
  if (!raw && typeof response?.json === 'function') {
    try {
      const data = await response.json();
      if (data && typeof data === 'object' && typeof data.message === 'string') {
        raw = data.message;
      } else if (data != null) {
        raw = JSON.stringify(data);
      }
    } catch {
      raw = '';
    }
  }
  if (!raw && typeof response?.statusText === 'string') {
    raw = response.statusText;
  }
  let detail = String(raw).replace(/\s+/g, ' ').trim();
  if (token) detail = detail.replaceAll(token, '[REDACTED]');
  return detail.slice(0, MAX_ISSUE_ERROR_DETAIL);
}

async function assertIssueResponse(action, response, token) {
  const status = response?.status ?? (response?.ok === false ? 500 : 200);
  const ok = response?.ok ?? (status >= 200 && status < 300);
  if (ok) return;
  const detail = await readIssueErrorDetail(response, token);
  const suffix = detail ? `: ${detail}` : '';
  throw new Error(`GitHub issues ${action} failed (HTTP ${status})${suffix}`);
}

export function githubIssues(fetchImpl, token) {
  const headers = { ...PUBLIC_HEADERS, authorization: `Bearer ${token}` };
  return {
    async listOpen() {
      const response = await fetchImpl(`https://api.github.com/repos/${HOME}/issues?state=open&per_page=100`, {
        headers,
      });
      await assertIssueResponse('listOpen', response, token);
      const data = typeof response?.json === 'function' ? await response.json() : null;
      return data ?? [];
    },
    async create(title, body) {
      const response = await fetchImpl(`https://api.github.com/repos/${HOME}/issues`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title, body }),
      });
      await assertIssueResponse('create', response, token);
    },
    async comment(number, body) {
      const response = await fetchImpl(`https://api.github.com/repos/${HOME}/issues/${number}/comments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ body }),
      });
      await assertIssueResponse('comment', response, token);
    },
  };
}

// Every owner/repo folder the render branch holds, sorted.
function repositoryFolders(atlasDir) {
  if (!existsSync(atlasDir)) return [];
  const names = [];
  for (const owner of readdirSync(atlasDir, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
    for (const repo of readdirSync(join(atlasDir, owner.name), { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
      names.push(`${owner.name}/${repo.name}`);
    }
  }
  return names.sort();
}

/**
 * Throws ATLAS_RENDER_MASS_REMOVAL, naming every folder the run would have
 * removed, when the list the fleet is drawn from is empty while the branch
 * holds folders, or when the removals exceed REMOVAL_FLOOR or REMOVAL_SHARE of
 * the folders present, whichever is larger. `allowRemovals`, from
 * ATLAS_RENDER_ALLOW_REMOVALS, lets through a run that removes at most that
 * many.
 */
export function checkRemovals({ present, leaving, listed, allowRemovals = null }) {
  if (leaving.length === 0) return;
  const bound = Math.max(REMOVAL_FLOOR, present.length * REMOVAL_SHARE);
  const empty = listed === 0;
  if (!empty && leaving.length <= bound) return;
  if (allowRemovals != null && leaving.length <= allowRemovals) return;
  const why = empty
    ? `the list the fleet is drawn from is empty while the branch holds ${present.length} repository folders`
    : `${leaving.length} of ${present.length} repository folders would be removed, more than the ${Math.floor(bound)} one run may remove`;
  throw renderError('ATLAS_RENDER_MASS_REMOVAL', `refusing to remove repository folders: ${why}. It would have removed: ${leaving.join(', ')}`,
    `check that the listing of ${ORGS.join(' and ')} is whole; if these removals are meant, run again with ATLAS_RENDER_ALLOW_REMOVALS=${leaving.length} (the allow_removals input of a manual run)`);
}

// The two files a render carries from one run to the next: history.json,
// which it keeps unwritten when the last one could not be read, and
// divergence.json, which the next render compares against.
const CARRIED = new Set(['divergence.json', 'history.json']);

/**
 * One run laid into `work`, a checkout of the render branch: the state, the
 * fleet and its agent index beside it, then every render over what the branch
 * held. In a repository the run rendered, a file it neither wrote (`paths`)
 * nor carries was written by an earlier engine and is removed; a repository
 * the run skipped keeps what it has. A repository no longer on the list the
 * fleet is drawn from (`onList`: made private, archived, excluded, or its map
 * removed) loses its folder, which would otherwise hold a path outside the
 * public listing and refuse every later commit; one still on the list keeps
 * its folder when its render failed this run. Before anything is written,
 * the run refuses (checkRemovals) when the list is empty while folders are
 * present, or when it would remove more than the bound allows. Split from the
 * clone and the push so a fixture branch can take a run.
 */
export function writeRenderFiles(work, { state, fleet, index, outRoot, paths, rendered, onList, allowRemovals = null, publicNames, log }) {
  const atlasDir = join(work, 'indexes', 'atlas');
  const present = repositoryFolders(atlasDir);
  const leaving = present.filter((name) => !onList.has(name));
  checkRemovals({ present, leaving, listed: onList.size, allowRemovals });
  mkdirSync(atlasDir, { recursive: true });
  for (const name of leaving) {
    rmSync(join(atlasDir, ...name.split('/')), { recursive: true, force: true });
    log(`removed indexes/atlas/${name}: no longer on the list`);
    const ownerDir = join(atlasDir, name.split('/')[0]);
    if (readdirSync(ownerDir).length === 0) rmSync(ownerDir, { recursive: true, force: true });
  }
  writeFileSync(join(atlasDir, 'state.json'), `${JSON.stringify(state, null, 2)}\n`);
  writeFileSync(join(atlasDir, 'fleet.json'), `${JSON.stringify(fleet, null, 2)}\n`);
  writeFileSync(join(atlasDir, 'llms.txt'), index);
  cpSync(outRoot, atlasDir, { recursive: true });
  const written = new Set(paths);
  for (const repo of rendered) {
    const dir = join(atlasDir, ...repo.split('/'));
    const retired = filesUnder(dir)
      .filter((abs) => !written.has(relative(work, abs).replaceAll('\\', '/')) && !CARRIED.has(relative(dir, abs).replaceAll('\\', '/')))
      .sort();
    for (const abs of retired) {
      rmSync(abs);
      log(`removed ${relative(work, abs).replaceAll('\\', '/')}`);
    }
  }
  const published = filesUnder(atlasDir).map((abs) => relative(work, abs).replaceAll('\\', '/'));
  rejectForeignPaths(published, publicNames);
}

async function commitBranch(payload, token) {
  const { date } = payload;
  const work = mkdtempSync(join(tmpdir(), 'atlas-render-branch-'));
  try {
    const remote = `https://github.com/${HOME}.git`;
    const anon = { env: unauthenticatedGitEnv() };
    const probe = await defaultRun('git', ['ls-remote', '--heads', remote, 'atlas-render'], anon);
    if (probe.status !== 0) throw new Error(gitError('listing atlas-render failed', probe));
    const exists = probe.stdout.includes('refs/heads/atlas-render');
    const branch = exists ? 'atlas-render' : 'main';
    // This checkout is the branch being published. It is not mapped, so blob contents are never walked.
    const cloned = await defaultRun('git', ['clone', '--filter=blob:none', '--single-branch', '--branch', branch, remote, work], anon);
    if (cloned.status !== 0) throw new Error(gitError('clone of the render branch failed', cloned));
    if (!exists) {
      const created = await defaultRun('git', ['checkout', '-B', 'atlas-render'], { cwd: work });
      if (created.status !== 0) throw new Error(gitError('could not create atlas-render', created));
    }
    writeRenderFiles(work, payload);
    // --all stages the files the run removed as well as those it wrote.
    await defaultRun('git', ['add', '--all', '--', 'indexes/atlas'], { cwd: work });
    const committed = await defaultRun('git', ['-c', 'user.email=64996768+mcp-tool-shop@users.noreply.github.com', '-c', 'user.name=mcp-tool-shop', 'commit', '-m', `atlas: weekly render ${date}`], { cwd: work });
    if (committed.status !== 0) throw new Error(gitError('commit of atlas-render failed', committed));
    // A missing remote ref has no lease to compare. Create it with a plain push; later runs use the lease.
    const pushArgs = exists
      ? ['push', '--force-with-lease', 'origin', 'HEAD:atlas-render']
      : ['push', 'origin', 'HEAD:atlas-render'];
    const pushed = await defaultRun('git', pushArgs, { cwd: work, env: pushAuthEnv(token) });
    if (pushed.status !== 0) throw new Error(gitError('push of atlas-render failed', pushed));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) {
  main().catch((error) => {
    const lines = [error.code ? `${error.code}: ${error.message}` : error.message];
    if (error.hint) lines.push(`hint: ${error.hint}`);
    process.stderr.write(`${lines.join('\n')}\n`);
    process.exit(1);
  });
}
