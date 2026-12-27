#!/usr/bin/env node
/**
 * e2e/walk-ledger-window-tie.cjs — the ledger's window opened from a statement line, at 1138 and 390, with pictures: the calendar and the list move together both ways,
 * a line chosen lights its day, a day chosen shows its lines (REP-86 and the calendar tie, 26 Dec).
 *
 * OWNS      the pictures and the checks of the two ties and the two presses, on a filled ledger (40 entries over July to November)
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-finance
 * CARD      14-accounting/books
 * Which api: a STAND-IN answering in the page (lib/books-api.cjs). /config.js is answered by this walk, so the site's own file is never used; any request to a production host is aborted and fails the run.
 *   node e2e/walk-ledger-window-tie.cjs
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;
const SHOTS = path.join(__dirname, 'shots');
const WIDTHS = [{ width: 1138, height: 640 }, { width: 390, height: 844 }];
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };

/* HAND FIGURES: eight rent entries in each of July to November 2026. Entry n of a month (0 to 7) is 100.00 + n x 10.00, so a month is 8 x 100.00 + 280.00 = 1,080.00 and five months are 5,400.00 */
const LINES = [];
for (let month = 7; month <= 11; month++) {
  [2, 5, 9, 12, 16, 19, 23, 26].forEach((day, n) => LINES.push({ date: '2026-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0'), what: 'Rent, part ' + (n + 1), ref: 'PV/' + month + '/' + (n + 1), dr_minor: 10000 + n * 1000, cr_minor: 0, party_name: ['Acme Cafe', 'Zed Stores', ''][n % 3] || null }));
}
const SUM = 540000;
const RENT = { code: '6010', name: 'Rent', role: 'x', amount_minor: SUM, prior_minor: 0, change_bp: 0, share_bp: 10000, prior_share_bp: null };
const PL = {
  currency: 'AUD', from: '2026-07-01', to: '2026-11-30', income: [], expense: [], total_income_minor: 0, total_expense_minor: SUM, profit_minor: -SUM, profit_share_bp: 0, total_income_share_bp: 0, total_expense_share_bp: 10000,
  period: { preset: 'ytd', step: 0, can_next: false, from: '2026-07-01', to: '2026-11-30' }, presets: [{ id: 'ytd', label: 'This year to date' }], compare: null,
  by_line: { income: [], expense: [{ line: 'other', label: 'Other expenses', side: 'expense', amount_minor: SUM, prior_minor: 0, change_bp: 0, share_bp: 10000, accounts: [RENT] }] }
};

function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD' } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/pl') return J(route, 200, PL);
  if (/^\/api\/books\/ledger\//.test(p)) return J(route, 200, books.ledger('6010', 'Rent', LINES, { currency: 'AUD', closing_minor: SUM }));
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

/** the month at the top of the calendar and of the list, and the days lit */
const stands = (page) => page.evaluate(() => {
  const top = (pane, selector) => { const edge = pane.getBoundingClientRect().top + 24; return [...pane.querySelectorAll(selector)].find((one) => one.getBoundingClientRect().bottom > edge); };
  const node = document.getElementById('lw_sheet'), calendar = node.querySelector('.bgc-cal'), list = node.querySelector('.bgc-list');
  const month = top(calendar, '[data-cbcal-month]'), row = top(list, '[data-day]');
  /* a lit day is one a person can SEE: selected, and its box carries an outline */
  return { calendar: month ? month.dataset.cbcalMonth : '', list: row ? row.dataset.day.slice(0, 7) : '', lit: [...node.querySelectorAll('[data-cbcal-day][aria-selected="true"]')].filter((c) => getComputedStyle(c.querySelector('.cbcal-box')).outlineStyle !== 'none').map((c) => c.dataset.cbcalDay),
    seen: [...node.querySelectorAll('.lw-row.seen')].map((r) => r.dataset.day), sideways: document.documentElement.scrollWidth - window.innerWidth };
});
/** bring a month's table or a day's first row to the top of its pane, as a finger or a wheel would */
const scroll = (page, pane, selector) => page.evaluate(([pane, selector]) => {
  const box = document.querySelector('#lw_sheet ' + pane), item = box.querySelector(selector);
  box.scrollTop += item.getBoundingClientRect().top - box.getBoundingClientRect().top;
}, [pane, selector]);

W.run('ledger-window-tie', async (w) => {
  for (const vp of WIDTHS) {
    const ctx = await w.browser.newContext({ viewport: vp, locale: 'en', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const production = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route('**/api/**', answer);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'ledgerwin,ledgergroup'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
    const shot = (name) => page.screenshot({ path: path.join(SHOTS, 'ledger-window-' + vp.width + '-' + name + '.png') });
    const verdict = (ok, saw) => { if (production.length) throw new Error('a request went to a production host'); return { ok: ok && !errs.length, saw: JSON.stringify(saw) + (errs.length ? ' error ' + errs[0].slice(0, 120) : '') }; };
    const step = (id, words, run) => w.step(vp.width + '-' + id, words + ' at ' + vp.width, async () => { const out = await run(); await page.waitForTimeout(500); await shot(id); return out; });

    await step('1-opened', 'a Profit and loss line opens the large window on its own period', async () => {
      await page.goto(w.base + '/accounts.html#pl');
      await page.waitForSelector('[data-testid="pl-table"]', { timeout: 30000 });
      await page.locator('[data-testid="pl-table"] button.bk-dl', { hasText: 'Rent' }).first().click({ timeout: 8000 });
      await page.waitForSelector('[data-testid="ledger-window-row"]', { timeout: 15000 });
      await page.waitForTimeout(600);
      const seen = await stands(page);
      const differs = await page.locator('[data-testid="ledger-window-differs"]').count();
      return verdict(!differs && seen.sideways <= 1, Object.assign({ differs }, seen));
    });
    await step('2-calendar-moved', 'the calendar moved to September: the list follows', async () => {
      await scroll(page, '.bgc-cal', '[data-cbcal-month="2026-09"]');
      await page.waitForTimeout(600);
      const seen = await stands(page);
      return verdict(seen.list === '2026-09', seen);
    });
    await step('3-list-moved', 'the list moved to October: the calendar follows', async () => {
      await scroll(page, '.bgc-list', '[data-day="2026-10-02"]');
      await page.waitForTimeout(600);
      const seen = await stands(page);
      return verdict(seen.calendar === '2026-10', seen);
    });
    await step('4-line-chosen', 'a line chosen in the list lights its day', async () => {
      await page.locator('#lw_sheet .lw-row[data-day="2026-10-09"]').click({ timeout: 8000 });
      await page.waitForTimeout(600);
      const seen = await stands(page);
      return verdict(seen.lit.join() === '2026-10-09' && seen.seen.join() === '2026-10-09', seen);
    });
    await step('5-day-chosen', 'a day chosen in the calendar shows its lines', async () => {
      await page.locator('#lw_sheet [data-cbcal-day="2026-08-12"]').click({ timeout: 8000 });
      await page.waitForTimeout(600);
      const seen = await stands(page);
      return verdict(seen.seen.join() === '2026-08-12' && seen.lit.join() === '2026-08-12', seen);
    });
    /* Group by (26 Dec): 40 entries of 5,400.00 by month (five groups of 8, 1,080.00 each) and by name; Acme Cafe holds entries 1, 4 and 7 of each month = 390.00 a month, 1,950.00 */
    const groups = () => page.evaluate(() => ({ groups: [...document.querySelectorAll('[data-testid="ledger-window-group"]')].map((g) => [g.children[0].textContent, g.children[1].textContent, g.children[2].textContent]), rows: document.querySelectorAll('[data-testid="ledger-window-row"]').length, count: document.querySelector('[data-testid="ledger-window-count"]').textContent, sideways: document.documentElement.scrollWidth - window.innerWidth }));
    await step('6-by-month', 'grouped by month, one group opened: its entries under it', async () => {
      await page.locator('[data-testid="ledger-window-group-by"]').click({ timeout: 8000 });
      await page.locator('[data-testid="ledger-window-group-by-month"]').click({ timeout: 8000 });
      await page.locator('[data-testid="ledger-window-group"]', { hasText: 'Sep 2026' }).click({ timeout: 8000 });
      await page.waitForTimeout(400);
      const seen = await groups();
      /* a new grouping starts closed, whatever day was chosen before: only the group pressed is open */
      return verdict(seen.groups.length === 5 && seen.groups.every((g) => /1,080\.00/.test(g[2])) && seen.rows === 8 && /5,400\.00/.test(seen.count) && seen.sideways <= 1, seen);
    });
    await step('7-by-name', 'grouped by name, largest first; no name last; the same total; kept after closing', async () => {
      await page.locator('[data-testid="ledger-window-group-by"]').click({ timeout: 8000 });
      await page.locator('[data-testid="ledger-window-group-by-party"]').click({ timeout: 8000 });
      await page.locator('[data-testid="ledger-window-sort"]').click({ timeout: 8000 });
      await page.locator('[data-testid="ledger-window-sort-amount"]').click({ timeout: 8000 });
      await page.waitForTimeout(400);
      const seen = await groups();
      const kept = await page.evaluate(() => localStorage.getItem('cb_lw_group'));
      return verdict(seen.groups.length === 3 && seen.groups[2][0] === 'No name' && seen.rows === 0 && /5,400\.00/.test(seen.count) && kept === 'party' && seen.sideways <= 1, Object.assign({ kept }, seen));
    });
    await ctx.close();
  }
});
