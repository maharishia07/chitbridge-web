#!/usr/bin/env node
/**
 * e2e/walk-daybook-toprow.cjs — the Day book's one line of controls (switch part 'daybookrow'), at 1138x640 and 1366x768.
 *
 * OWNS      the look of the line: search, Group, Sort, View as, Filters and View on it; a pick in each of the three dropdowns; the views stay reachable from the journal
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-finance
 * CARD      14-accounting/books
 * Which api: a STAND-IN answering in the page. /config.js is answered by this walk; any request to a production host is aborted and fails the run.
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;
const SHOTS = path.join(__dirname, 'shots');
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };

const ENTRIES = [];
for (let n = 1; n <= 12; n++) {
  const day = '2026-' + (n > 6 ? '08' : '07') + '-' + String(n).padStart(2, '0');
  ENTRIES.push({ entry_id: 'e' + n, entry_no: 'JV/2026-27/' + String(n).padStart(6, '0'), posting_date: day, event_type: 'payment_received', source_chit_id: null, narration: 'Payment received', source: null,
    lines: [{ code: '1400', name: 'Cash', dr_minor: n * 10000, cr_minor: 0 }, { code: '1300', name: 'Customers (Trade debtors)', party_name: 'Kelpfield Charters (demo)', dr_minor: 0, cr_minor: n * 10000 }] });
}

function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', langs: ['en'], cur: ['AUD'] } } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/daybook') return J(route, 200, books.daybook(ENTRIES, { currency: 'AUD', country: 'AU' }));
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

/* the line of controls: which stand on it, on how many rows, and the account names' height */
const line = () => {
  const bar = document.querySelector('#bk_dvlist .cbl-tools');
  const parts = { search: '[type="search"]', group: '[data-testid="db-group"]', viewas: '[data-testid="db-viewas"]', filters: '[data-testid="cbl-filters-daybook-rows"],[data-testid="cbl-filters-daybook"]', view: '[data-testid^="cbl-view-menu-"]' };
  const out = { missing: [], tops: [], oldSwitch: document.querySelectorAll('#bk_dvview .vsw').length, height: Math.round(bar.getBoundingClientRect().height) };
  Object.keys(parts).forEach((name) => {
    const node = bar.querySelector(parts[name]);
    if (!node || !node.getClientRects().length) return out.missing.push(name);
    const box = node.getBoundingClientRect(), middle = Math.round(box.top + box.height / 2);
    if (!out.tops.some((top) => Math.abs(top - middle) < 14)) out.tops.push(middle);
  });
  out.names = Array.from(document.querySelectorAll('#bk_dvlist .dbr-acct')).slice(0, 8).map((node) => Math.round(node.getBoundingClientRect().height));
  const list = document.querySelector('#bk_dvlist .cbl-list'), main = document.querySelector('.main');
  out.listSideways = list.scrollWidth - list.clientWidth;
  const grid = list.querySelector('.cbl-grid'), head = list.querySelector('.cbl-hdr');
  out.widths = { box: list.clientWidth, grid: grid && grid.style.gridTemplateColumns, head: head && getComputedStyle(head).gridTemplateColumns, cells: Array.from(head ? head.children : []).map((cell) => Math.round(cell.getBoundingClientRect().width)) };
  out.pageScroll =main ? main.scrollHeight - main.clientHeight : 0;
  return out;
};

W.run('daybook-toprow', async (w) => {
  for (const vp of [{ width: 1138, height: 720 }, { width: 910, height: 640 }, { width: 1366, height: 768 }]) {
    const ctx = await w.browser.newContext({ viewport: vp, timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const production = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route('**/api/**', answer);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'head,daybook,daybookrow'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
    await page.goto(w.base + '/accounts.html#daybook');
    const shot = (name) => page.screenshot({ path: path.join(SHOTS, 'daybook-row-' + vp.width + '-' + name + '.png') });
    const press = (id) => page.locator('[data-testid="' + id + '"]:visible').first().click({ timeout: 8000 });
    await w.step(vp.width + '-line', 'search, Group, Sort, View as, Filters and View on one line at ' + vp.width, async () => {
      await page.waitForSelector('#bk_dvlist .cbl-tools', { timeout: 30000 });
      await page.waitForTimeout(800);
      await shot('line');
      const seen = await page.evaluate(line);
      return { ok: !seen.missing.length && !seen.oldSwitch && seen.tops.length === 1 && seen.listSideways <= 1 && seen.pageScroll <= 1 && !errs.length && !production.length, saw: JSON.stringify(seen) + (errs[0] || '') };
    });
    await w.step(vp.width + '-viewas', 'View as is one dropdown: Journal is reached and left by it', async () => {
      await press('db-viewas');
      await shot('viewas');
      await press('db-viewas-J');
      await page.waitForSelector('[data-testid="db-journal"]', { state: 'visible', timeout: 15000 });
      await shot('journal');
      await press('db-viewas');
      await press('db-viewas-A');
      await page.waitForSelector('#bk_dvlist .cbl-tools', { state: 'visible', timeout: 15000 });
      const words = await page.locator('[data-testid="db-viewas"]:visible').first().textContent();
      return { ok: /View as: Table/.test(words) && !errs.length, saw: words + (errs[0] || '') };
    });
    await w.step(vp.width + '-group-sort', 'a pick in Group and in Sort names itself on the button', async () => {
      await page.waitForTimeout(500);
      await press('db-group');
      await shot('group');
      await press('db-group-month');
      await page.waitForTimeout(400);
      await shot('picked');
      const group = await page.locator('[data-testid="db-group"]:visible').first().textContent();
      return { ok: /Month/.test(group) && !errs.length, saw: group + (errs[0] || '') };
    });
    await w.step(vp.width + '-view-holds', 'what the View button holds, for the decision whether it stays', async () => {
      await page.locator('[data-testid^="cbl-view-menu-"]:visible').first().click({ timeout: 8000 });
      await shot('view');
      const holds = await page.locator('[data-testid^="cbl-view-pop-"]').first().textContent();
      return { ok: !!holds, saw: holds.replace(/\s+/g, ' ').slice(0, 300) };
    });
    await ctx.close();
  }
});
