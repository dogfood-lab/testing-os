/**
 * check-dashboard-atlas-a11y.test.mjs — WCAG 2.2 DOM regression pins for
 * site/public/dashboard/index.html and site/public/atlas/index.html:
 *
 *   - SC 2.4.3 / 2.4.7: in-place chip mutation in renderChips, focus recovery
 *     across renderTablePanel / renderStrip, and #clearFilters moving focus to #q.
 *   - SC 2.5.8: r="12" (24x24 CSS px) hit circles in stripMarkHtml, 24px
 *     clustering threshold in clusterRuns, and pad >= 14 in renderStrip.
 *   - SC 4.1.3: #copyLive inside the dialog and #actionLive for page filters (leaving
 *     #live for refreshAll) and dedicated #atlasStatus outside <article id="page">
 *     on Atlas (no aria-live on the article itself).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const dashSrc = readFileSync(join(repoRoot, 'site', 'public', 'dashboard', 'index.html'), 'utf-8');
const atlasSrc = readFileSync(join(repoRoot, 'site', 'public', 'atlas', 'index.html'), 'utf-8');

function extractFunction(src, name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `expected function ${name} to exist`);
  const braceStart = src.indexOf('{', start);
  assert.ok(braceStart >= 0, `expected body for function ${name}`);
  let depth = 0;
  for (let i = braceStart; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  assert.fail(`unterminated function ${name}`);
}

test('dashboard: SVG run-history hit targets are 24x24 CSS px with 24px cluster spacing and unclipped edge padding', () => {
  const stripMark = extractFunction(dashSrc, 'stripMarkHtml');
  assert.match(stripMark, /<circle class="hit"[^>]*\br="12"/, 'stripMarkHtml must draw r="12" hit circles');
  assert.doesNotMatch(stripMark, /<circle class="hit"[^>]*\br="9"/, 'stripMarkHtml must not regress to r="9"');

  const cluster = extractFunction(dashSrc, 'clusterRuns');
  assert.match(cluster, /px\s*-\s*last\.px2\s*<\s*24\b/, 'clusterRuns must merge marks closer than 24px');
  assert.doesNotMatch(cluster, /px\s*-\s*last\.px2\s*<\s*4\b/, 'clusterRuns must not regress to 4px threshold');

  const renderStrip = extractFunction(dashSrc, 'renderStrip');
  const padMatch = renderStrip.match(/\bconst\s+pad\s*=\s*(\d+)/);
  assert.ok(padMatch, 'renderStrip must define pad');
  assert.ok(Number(padMatch[1]) >= 14, `renderStrip pad must be >= 14 so 2px focus stroke does not clip (got ${padMatch[1]})`);
});

test('dashboard: renderChips mutates existing button[data-chip] nodes in place to preserve focus', () => {
  const renderChips = extractFunction(dashSrc, 'renderChips');
  assert.match(renderChips, /querySelectorAll\(\s*["']button\[data-chip\]["']\s*\)/, 'renderChips must inspect existing button[data-chip] nodes');
  assert.match(renderChips, /setAttribute\(\s*["']aria-pressed["']/, 'renderChips must update aria-pressed in place');
  assert.match(renderChips, /\.disabled\s*=/, 'renderChips must update disabled in place');
  assert.match(renderChips, /\.title\s*=/, 'renderChips must update title in place');
  assert.match(renderChips, /\.cnum/, 'renderChips must update .cnum text in place');
});

test('dashboard: focus is preserved across table/strip re-renders and restored to #q on #clearFilters', () => {
  const capture = extractFunction(dashSrc, 'captureFocus');
  assert.match(capture, /\.trendbtn\[data-modal\]/, 'captureFocus must handle .trendbtn[data-modal]');
  assert.match(capture, /#clearFilters/, 'captureFocus must handle #clearFilters');
  assert.match(capture, /\.mk\[data-key\]/, 'captureFocus must handle .mk[data-key]');

  const renderTable = extractFunction(dashSrc, 'renderTablePanel');
  assert.match(renderTable, /captureFocus\(\s*tb\s*,\s*\(\)\s*=>\s*\$\(["']#q["']\)\s*\)/, 'renderTablePanel must wrap re-render with captureFocus fallback #q');

  const renderStrip = extractFunction(dashSrc, 'renderStrip');
  assert.match(renderStrip, /captureFocus\(\s*box\s*,\s*\(\)\s*=>\s*\$\(["']#stripNav["']\)\s*\)/, 'renderStrip must wrap re-render with captureFocus fallback #stripNav');

  const clearIdx = dashSrc.indexOf('closest("#clearFilters")');
  assert.ok(clearIdx >= 0, '#clearFilters click handler must exist');
  const clearBlock = dashSrc.slice(clearIdx, clearIdx + 420);
  assert.match(clearBlock, /\$\(["']#q["']\)/, '#clearFilters handler must reference #q');
  assert.match(clearBlock, /\.focus\(/, '#clearFilters handler must move focus to #q');
});

test('dashboard: dedicated #actionLive status region announces filter updates without colliding with #live', () => {
  assert.match(
    dashSrc,
    /<p\s+id="actionLive"\s+class="sr"\s+role="status"\s+aria-live="polite"\s+aria-atomic="true"><\/p>/,
    'dashboard must include visually hidden #actionLive status node',
  );
  assert.match(dashSrc, /<p\s+id="live"\s+class="live"\s+role="status"\s+aria-live="polite"><\/p>/, '#live must remain for refreshAll');

  const announce = extractFunction(dashSrc, 'announceAction');
  assert.match(announce, /#actionLive/, 'announceAction must target #actionLive');
  assert.match(announce, /textContent\s*=\s*""/, 'announceAction must clear text before re-setting repeated status messages');

  const initFn = extractFunction(dashSrc, 'init');
  assert.ok((initFn.match(/announceAction\(/g) || []).length >= 3, 'init must announce #q, #chipsRow, and #clearFilters updates');
});

test('dashboard: badge copy results stay in the originating open dialog', async () => {
  const dialog = dashSrc.match(/<dialog id="runModal"[^>]*>[\s\S]*?<\/dialog>/)?.[0] ?? '';
  assert.match(dialog, /id="mBody"/);
  assert.match(extractFunction(dashSrc, 'modalBodyHtml'),
    /<p id="copyLive" class="sr" role="status" aria-live="polite" aria-atomic="true"><\/p>/);

  // Exercise the actual handlers without loading the dashboard or touching the clipboard.
  const nodes = {
    '#runModal': { open: true },
    '#actionLive': { textContent: 'page filters' },
    '#live': { textContent: 'refresh' },
    '#badgeMount': {},
  };
  const timers = new Set();
  const pending = [];
  const wire = new Function('$', 'CONFIG', 'badgeSlug', 'fetch', 'copyText', 'setTimeout', 'clearTimeout',
    [extractFunction(dashSrc, 'announceAction'), extractFunction(dashSrc, 'wireBadge'), 'return wireBadge;'].join('\n')
  )(
    sel => nodes[sel], { base: '', badgeJsonBase: '', shieldsEndpoint: '', links: { dashboard: '' } },
    () => 'stub', () => new Promise(() => {}), () => new Promise(resolve => pending.push(resolve)),
    (fn, delay) => { if (delay === 30) timers.add(fn); return fn; }, fn => timers.delete(fn),
  );
  function open() {
    nodes['#runModal'].open = true;
    nodes['#copyLive'] = { textContent: '' };
    for (const id of ['#copyJson', '#copyMd']) {
      if (nodes[id]) nodes[id].isConnected = false;
      nodes[id] = { isConnected: true, addEventListener(type, handler) { this[type] = handler; } };
    }
    wire({ repo: 'example', surface: 'test' });
  }
  open();
  for (const [id, label] of [['#copyJson', 'badge-JSON URL'], ['#copyMd', 'Markdown badge']]) {
    for (const ok of [true, false]) {
      nodes[id].click();
      pending.shift()(ok);
      await Promise.resolve();
      assert.equal(nodes['#copyLive'].textContent, ok ? label + ' copied to clipboard' : 'could not copy ' + label);
    }
  }
  nodes['#copyMd'].click();
  pending.shift()(false);
  await Promise.resolve();
  assert.equal(nodes['#copyLive'].textContent, '');
  assert.equal(timers.size, 1);
  nodes['#copyJson'].click();
  nodes['#copyMd'].click();
  nodes['#runModal'].open = false;
  pending.shift()(true);
  await Promise.resolve();
  assert.equal(nodes['#copyLive'].textContent, '');
  open();
  pending.shift()(false);
  await Promise.resolve();
  for (const fn of timers) fn();
  assert.equal(nodes['#copyLive'].textContent, '');
  assert.equal(nodes['#actionLive'].textContent, 'page filters');
  assert.equal(nodes['#live'].textContent, 'refresh');
});

test('atlas: <article id="page"> has no aria-live and status updates route through dedicated #atlasStatus', () => {
  const articleTag = atlasSrc.match(/<article\b[^>]*\bid="page"[^>]*>/i);
  assert.ok(articleTag, 'atlas must contain <article id="page">');
  assert.doesNotMatch(articleTag[0], /\baria-live\s*=/i, '<article id="page"> must not have aria-live');

  const statusMatch = atlasSrc.match(/<p\s+id="atlasStatus"\s+class="sr"\s+role="status"\s+aria-live="polite"\s+aria-atomic="true"><\/p>/);
  assert.ok(statusMatch, 'atlas must include visually hidden #atlasStatus node');

  const statusPos = atlasSrc.indexOf(statusMatch[0]);
  const articleStart = atlasSrc.indexOf(articleTag[0]);
  const articleEnd = atlasSrc.indexOf('</article>', articleStart);
  assert.ok(statusPos < articleStart || statusPos > articleEnd, '#atlasStatus must be outside <article id="page">');

  assert.match(atlasSrc, /\.sr\s*\{/, 'atlas must define .sr visually-hidden styling');

  const showFn = extractFunction(atlasSrc, 'show');
  assert.match(showFn, /statusEl\.textContent\s*=/, 'show() must update #atlasStatus');
});
