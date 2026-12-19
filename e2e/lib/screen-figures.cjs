'use strict';
// @type: system
/* OWNS: SCREEN = API (the owner 11 Dec 2026, ATHI-DECISIONS 8adc86194): every circle walk compares each figure the SCREEN shows with the integrity check's API figure for the same shop, seat and as-at.
   Why: the integrity check (toolset/pathcheck/api-compare.cjs) reads only routes, so it is blind to a sum or a slice the web code does itself (the firm Day book summing debit lines, Months profit = sales).
   HOW (three small parts, one comparison):
     1. HOOKS (below): the stable data-testid of an element that shows ONE register figure, and the api figure it must equal. A new generic hook is allowed: data-figure="<key>" data-minor="<integer>"
        (+ optional data-ccy, data-asat); capture() reads both. No page text is scraped: only the text of a hooked element, and only its first amount.
     2. capture(page, label): reads the visible hooked elements of the screen NOW -> cells {screen, key, shown_minor, text, tid, window}. observe(page) remembers the page's own api requests
        (route + query + headers) so the as-at the screen used is the as-at the api is read with, and the seat's token is the seat's own (a firm seat keeps x-books-for / x-books-role).
     3. join(cells, apiFigs): pure. apiFigs = api-compare.cjs rowsOf() shape ({key: [{screen, value:'AUD 12.34', asat}]}). Equal minor units = ok; different = SCREEN-DIFF;
        a hooked figure the api side has no reader for = SCREEN-UNKNOWN (the register does not know it: add the reader, never ignore it); a refused route = REFUSED (not a difference).
   NOT: no fuzzy match, no tolerance, no rounding: money is integer minor units. A screen with no hook is listed (screens_without_hooks), never counted as equal.
   CALLED BY: e2e/walk-circle-fresh.cjs (owner seat, end of every screen), e2e/firm-parity-box.cjs (owner and firm seats).   TEST: e2e/screen-figures.test.cjs (offline, both directions). */

/** the hooks that exist TODAY on develop (verified in public/app/cap-books.js, cap-finance-cash.js): testid -> the register key and the api reader it must equal.
 *  win: 'asof' the route takes asOf, 'range' it takes from/to, null none.  abs: the screen paints the size (the sign is a word or absent).  word: 'Loss' in the text means negative. */
const HOOKS = [
  { tid: 'tb-dr', key: 'tb.total.debit', route: 'tb', api: 'Trial balance', win: 'asof' },
  { tid: 'tb-cr', key: 'tb.total.credit', route: 'tb', api: 'Trial balance', win: 'asof' },
  { tid: 'pl-profit', key: 'pl.profit', route: 'pl', api: 'Profit and loss', win: 'range', word: true },
  { tid: 'pl-total-profit', key: 'pl.profit', route: 'pl', api: 'Profit and loss', win: 'range', abs: true },
  { tid: 'bs-total-assets', key: 'bs.assets', route: 'bs', api: 'Balance sheet', win: 'asof' },
  { tid: 'bs-total-liabilities', key: 'bs.liabilities', route: 'bs', api: 'Balance sheet', win: 'asof' },
  { tid: 'bs-total-equity', key: 'bs.equity', route: 'bs', api: 'Balance sheet', win: 'asof' },
  { tid: 'bs-total-le', key: 'bs.liab+equity', route: 'bs', api: 'Balance sheet', win: 'asof' },
  { tid: 'bs-net', key: 'bs.net_assets', route: 'bs', api: 'Balance sheet', win: 'asof' },
  { tid: 'fc-opening-row', key: 'cash.opening', route: 'cashflow', api: 'Finance cash position (opening)', win: 'asof' },
  { tid: 'fc-bank', key: 'cash.bank', route: 'cashflow', api: 'Finance cash position (bank)', win: 'asof' },
  { tid: 'db-total-', prefix: true, key: 'daybook.total', route: 'daybook', api: 'Day book', win: 'range', per: 'entry' },
];
/** the api routes a page asks (path -> the key api-compare.cjs ROUTES uses); the query string the screen sent is kept so the api is read for the same as-at */
const ROUTE_OF = { '/api/books/trial-balance': 'tb', '/api/books/pl': 'pl', '/api/books/bs': 'bs', '/api/books/cashflow': 'cashflow', '/api/books/daybook': 'daybook', '/api/books/dues': 'dues', '/api/books/overview': 'overview', '/api/books/returns': 'returns' };
/** the screens of the circle that SHOULD have a hook and do not yet (named with the file that paints them; the list is the ask to the owning web lane, never a scrape) */
const MISSING = [
  ['Bank (home, statement screen)', 'bank.difference / books.balance / statement.closing: cap-bank-home.js, bank-band.js (no testid on the figure)'],
  ['Day book, firm view (rows table)', 'amount_minor cell: books-grant-cells.js moneyCell / books-grant-list.js row (no testid; the firm rows are a generic table)'],
  ['Months (firm and owner)', 'profit_minor cell: books-grant-reports.js monthRows, cap-books-lock.js:65'],
  ['Ledgers (tree and account page)', 'per-account balance and the With activity count: cap-books-tree.js, cap-books-party.js'],
  ['Trial balance rows', 'per-account net (acct:<code>) cells: cap-books.js bkTbRows'],
  ['Profit and loss rows', 'total income / expense lines and gross profit: cap-books.js (pl-gross has a testid, no value attribute)'],
  ['GST / BAS and return screens', 'return boxes (1A 1B 9, GSTR-3B heads): cap-finance-returns.js (fr-totals is a block, not a figure)'],
  ['Receivables / Payables / Who owes whom', 'party rows and the totals: cap-books.js dues-list, books-grant-list.js (bv-dues-*)'],
  ['CRM party page', 'balance cell: cap-crm-dues.js (party-balance exists on the books party page only)'],
  ['Home cards (How we are doing)', 'to collect / to pay / cash / profit cards: cap-books-overview.js (ov-headline is a sentence)'],
];

/** "A$1,234.50" "-₹12.00" "(5.00)" "1,23,456.00" -> minor units (integer), never a float; null when the text holds no amount. Loss/Profit words are handled by the caller. */
function minorOf(text) {
  const t = String(text == null ? '' : text).replace(/ /g, ' ');
  const re = (decimals) => new RegExp(String.raw`(\(|-|−)?\s*(?:[A-Za-z]{0,3}[$₹€£])?\s*(\d[\d,]*)` + (decimals ? String.raw`\.(\d{2})` : '()') + String.raw`(?!\d)(\))?`);   /* amounts with two decimals first, a bare integer only when the text has none */
  const m = re(true).exec(t) || re(false).exec(t);
  if (!m) return null;
  let n = Number(m[2].replace(/,/g, '')) * 100 + Number(m[3] || 0);
  if (m[1] || m[4]) n = -n;
  return n;
}
/** "AUD 1234.50" (api-compare fmt) -> { minor, ccy } */
function apiMinor(value) {
  const m = /^([A-Z?]{3}|\?\?\?) (-?\d+)(?:\.(\d\d))?$/.exec(String(value || ''));
  if (!m) return null;
  const neg = m[2].startsWith('-'), n = Math.abs(Number(m[2])) * 100 + Number(m[3] || 0);
  return { minor: neg ? -n : n, ccy: m[1] };
}
/** the screen-side reading of a hooked element's text for a hook (sign by word, size only) */
function shownMinor(hook, text) {
  let n = minorOf(text);
  if (n === null) return null;
  if (hook.word && /\bLoss\b/i.test(text)) n = -Math.abs(n);
  return n;
}
function hookOf(testid) { return HOOKS.find((h) => (h.prefix ? String(testid).startsWith(h.tid) : h.tid === testid)) || null; }

/** the path + query of the latest request per route this page made, and the headers of the seat. Call once per page, before the first screen. */
function observe(page) {
  const st = { routes: {}, headers: {}, base: '' };
  page.on('request', (r) => {
    try {
      const u = new URL(r.url()); if (!u.pathname.startsWith('/api/')) return;
      const h = r.headers(); if (h.authorization) st.headers.authorization = h.authorization; if (h['x-device-id']) st.headers['x-device-id'] = h['x-device-id'];
      if (u.pathname === '/api/books' || u.pathname.startsWith('/api/books/')) { if (h['x-books-for']) { st.headers['x-books-for'] = h['x-books-for']; st.headers['x-books-role'] = h['x-books-role'] || ''; } else { delete st.headers['x-books-for']; delete st.headers['x-books-role']; } }   /* only the books routes carry the grant headers: a network or practice call must not clear them */
      st.base = u.origin; const k = ROUTE_OF[u.pathname]; if (k) st.routes[k] = u.pathname + u.search;
    } catch (_) {}
  });
  return st;
}
const asOfOf = (p) => { const m = /[?&](?:asOf|asof|as_at|to)=(\d{4}-\d\d-\d\d)/.exec(p || ''); return m ? m[1] : null; };
const rangeOf = (p) => { const f = /[?&](?:from|start)=(\d{4}-\d\d-\d\d)/.exec(p || ''), t = /[?&](?:to|end)=(\d{4}-\d\d-\d\d)/.exec(p || ''); return { from: f ? f[1] : null, to: t ? t[1] : null }; };

/** read the visible hooked elements of the screen now. seat = 'owner' | 'adviser' | 'auditor' ..., shop = the shop's name or handle. Returns { cells, hooks_found, generic_found }. */
async function capture(page, st, { screen, seat, shop, shot }) {
  const raw = await page.evaluate((hooks) => {
    const vis = (e) => !!(e.offsetParent || (e.getClientRects && e.getClientRects().length));
    const out = { tid: [], fig: [] };
    for (const e of document.querySelectorAll('[data-testid]')) {
      const id = e.getAttribute('data-testid');
      if (hooks.some((h) => (h.prefix ? id.startsWith(h.tid) : id === h.tid)) && vis(e)) out.tid.push({ id, text: (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160) });
    }
    for (const e of document.querySelectorAll('[data-figure]')) if (vis(e)) out.fig.push({ key: e.getAttribute('data-figure'), minor: e.getAttribute('data-minor'), ccy: e.getAttribute('data-ccy') || '', asat: e.getAttribute('data-asat') || '', text: (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 100) });
    return out;
  }, HOOKS.map((h) => ({ tid: h.tid, prefix: !!h.prefix }))).catch(() => ({ tid: [], fig: [] }));
  const cells = [], seen = new Set();
  for (const t of raw.tid) {
    const h = hookOf(t.id); if (!h) continue;
    const per = h.per === 'entry' ? t.id.slice(h.tid.length) : null, key = h.key + (per ? ':' + per : '');
    const dup = key + '|' + t.text; if (seen.has(dup)) continue; seen.add(dup);
    const path = (st && st.routes[h.route]) || '';
    const win = h.win === 'asof' ? { to: asOfOf(path) } : h.win === 'range' ? rangeOf(path) : {};
    cells.push({ screen, seat, shop, key, tid: t.id, text: t.text, shown_minor: shownMinor(h, t.text), abs: !!h.abs, route: h.route, api_screen: h.api, window: win, path, shot: shot || '', source: 'testid' });
  }
  for (const f of raw.fig) {
    const minor = /^-?\d+$/.test(String(f.minor)) ? Number(f.minor) : minorOf(f.text);
    cells.push({ screen, seat, shop, key: f.key, tid: '', text: f.text, shown_minor: minor, abs: false, route: '', api_screen: '', window: { to: f.asat || null }, ccy: f.ccy, path: '', shot: shot || '', source: 'data-figure' });
  }
  return { cells, hooks_found: cells.length };
}

/** the api rows that answer a cell: the figure's own route (api screen label), key equal or `key|window`; the window must match the one the screen used when the api row carries one */
function candidates(cell, apiFigs) {
  const keys = Object.keys(apiFigs || {}).filter((k) => k === cell.key || k.startsWith(cell.key + '|'));
  const rows = [];
  for (const k of keys) for (const r of apiFigs[k]) if (!cell.api_screen || r.screen === cell.api_screen) rows.push(Object.assign({ key: k }, r));
  return rows;
}
/** join: cells (this run's screens) against api rows. Pure. Returns { cells: [...with state], summary }. */
function join(cells, apiFigs, { refused } = {}) {
  const out = [];
  for (const c of cells) {
    const row = Object.assign({}, c);
    if (c.shown_minor === null || c.shown_minor === undefined) { row.state = 'SCREEN-UNREAD'; row.why = 'the hooked element holds no amount: ' + JSON.stringify(c.text); out.push(row); continue; }
    if (refused && refused.has(c.route)) { row.state = 'REFUSED'; row.why = 'the api refused this seat the ' + c.route + ' route (not a difference)'; out.push(row); continue; }
    const cand = candidates(c, apiFigs);
    if (!cand.length) { row.state = 'SCREEN-UNKNOWN'; row.why = 'no api reader for ' + c.key + (c.api_screen ? ' on "' + c.api_screen + '"' : '') + ': the register does not know this figure (add the reader to api-compare.cjs)'; out.push(row); continue; }
    const want = c.window && c.window.to ? cand.filter((r) => !r.asat || r.asat === c.window.to) : cand;
    if (!want.length) { row.state = 'PERIOD-MISMATCH'; row.why = 'screen as-at ' + c.window.to + ' but the api rows are as at ' + [...new Set(cand.map((r) => r.asat))].join(','); out.push(row); continue; }
    const a = apiMinor(want[0].value); row.api_value = want[0].value; row.api_key = want[0].key; row.api_minor = a ? a.minor : null;
    if (!a) { row.state = 'SCREEN-UNKNOWN'; row.why = 'api value unreadable: ' + want[0].value; out.push(row); continue; }
    const apiCmp = c.abs ? Math.abs(a.minor) : a.minor;
    row.state = apiCmp === c.shown_minor ? 'ok' : 'SCREEN-DIFF';
    if (row.state === 'SCREEN-DIFF') row.why = c.screen + ' (' + c.seat + ') shows ' + (c.shown_minor / 100).toFixed(2) + ' for ' + c.key + ', the api says ' + (a.minor / 100).toFixed(2) + ' (' + want[0].value + ')';
    out.push(row);
  }
  return { cells: out, summary: summarise(out) };
}
function summarise(cells, visited) {
  const by = {};
  for (const c of cells) { const k = c.seat + ' | ' + c.screen; const m = by[k] = by[k] || { seat: c.seat, screen: c.screen, hooks: 0, ok: 0, diff: 0, unknown: 0, other: 0 }; m.hooks++; if (c.state === 'ok') m.ok++; else if (c.state === 'SCREEN-DIFF') m.diff++; else if (c.state === 'SCREEN-UNKNOWN') m.unknown++; else m.other++; }
  const screens = Object.values(by), none = (visited || []).filter((v) => !by[v.seat + ' | ' + v.screen]).map((v) => v.seat + ' | ' + v.screen);
  return { cells: cells.length, ok: cells.filter((c) => c.state === 'ok').length, screen_diff: cells.filter((c) => c.state === 'SCREEN-DIFF').length, screen_unknown: cells.filter((c) => c.state === 'SCREEN-UNKNOWN').length,
    other: cells.filter((c) => !['ok', 'SCREEN-DIFF', 'SCREEN-UNKNOWN'].includes(c.state)).length, screens, screens_without_hooks: [...new Set(none)] };
}
/** the matrix as lines (walk log + findings): "screen=api" per screen */
function matrixLines(res, visited) {
  const s = summarise(res.cells, visited), L = [];
  for (const m of s.screens) L.push('SCREEN=API ' + m.seat + ' · ' + m.screen + ' · hooks ' + m.hooks + ' · equal ' + m.ok + ' · SCREEN-DIFF ' + m.diff + ' · unknown ' + m.unknown + (m.other ? ' · other ' + m.other : ''));
  for (const n of s.screens_without_hooks) L.push('SCREEN=API ' + n + ' · NO HOOK (nothing compared)');
  L.push('SCREEN=API total cells ' + s.cells + ' · equal ' + s.ok + ' · SCREEN-DIFF ' + s.screen_diff + ' · SCREEN-UNKNOWN ' + s.screen_unknown + ' · screens without hooks ' + s.screens_without_hooks.length);
  return L;
}

/** read the api for the seat, with the queries the screens used. api = require of toolset/pathcheck/api-compare.cjs (readSeat + rowsOf). Returns { figs, refused:Set(route key), matrix } */
async function readApi(api, st, seat) {
  const r = await api.readSeat(st.base, st.headers, { paths: st.routes });
  const figs = api.rowsOf([{ status: 200, R: r.R }], seat), refused = new Set(r.matrix.filter((m) => m.status >= 400).map((m) => m.key));
  return { figs, refused, matrix: r.matrix };
}
module.exports = { HOOKS, MISSING, ROUTE_OF, minorOf, apiMinor, shownMinor, hookOf, observe, capture, candidates, join, summarise, matrixLines, readApi };
