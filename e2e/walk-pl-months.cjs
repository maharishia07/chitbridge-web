#!/usr/bin/env node
/**
 * e2e/walk-pl-months.cjs — the new Profit and loss (switch word plmonths) at 1366 and 390, with pictures: month by month, the results line, a month's figure opening the ledger window
 * on that month with the same amount, Whole period, and a phone reading the whole period.
 *
 * OWNS      the pictures and the checks of books-pl-months.js on hand figures
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-finance
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * Which api: a STAND-IN answering in the page. /config.js is answered by this walk; any request to a production host is aborted and fails the run.
 * Until feat/page-places-1226 wires the page, the walk loads books-pl-months.js itself and hands it the Profit and loss tab.
 *   node e2e/walk-pl-months.cjs
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;
const SHOTS = path.join(__dirname, 'shots');
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };

/* HAND FIGURES: five months, July to November 2026. Sales 2,000.00 a month (10,000.00). Rent eight entries a month of 100.00 + n x 10.00 = 1,080.00 (5,400.00). Profit 920.00 a month, 4,600.00, 46% of income */
const MONTHS = [['2026-07-01', '2026-07-31'], ['2026-08-01', '2026-08-31'], ['2026-09-01', '2026-09-30'], ['2026-10-01', '2026-10-31'], ['2026-11-01', '2026-11-30']];
const LINES = [];
MONTHS.forEach(([from]) => [2, 5, 9, 12, 16, 19, 23, 26].forEach((day, n) => LINES.push({ date: from.slice(0, 8) + String(day).padStart(2, '0'), what: 'Rent, part ' + (n + 1), ref: 'PV/' + from.slice(5, 7) + '/' + (n + 1), dr_minor: 10000 + n * 1000, cr_minor: 0 })));
const five = (each) => [each, each, each, each, each];
const account = (code, name, month, share, months) => ({ code, name, role: 'x', amount_minor: month * 5, prior_minor: 0, change_bp: null, share_bp: share, prior_share_bp: null, columns_minor: months ? five(month) : undefined });
const reply = (by) => {
  const months = by === 'month';
  const line = (id, label, side, code, name, month, share) => ({ line: id, label, side, amount_minor: month * 5, prior_minor: 0, change_bp: null, share_bp: share, accounts: [account(code, name, month, share, months)], columns_minor: months ? five(month) : undefined });
  const out = { currency: 'AUD', from: '2026-07-01', to: '2026-11-30', income: [], expense: [], total_income_minor: 1000000, total_expense_minor: 540000, profit_minor: 460000, profit_share_bp: 4600, total_income_share_bp: 10000, total_expense_share_bp: 5400,
    period: { preset: 'ytd', step: 0, can_next: false, from: '2026-07-01', to: '2026-11-30' }, presets: [{ id: 'ytd', label: 'This year to date' }], compare: null,
    by_line: { income: [line('revenue', 'Revenue', 'income', '4000', 'Sales', 200000, 10000)], expense: [line('other', 'Other expenses', 'expense', '6010', 'Rent', 108000, 5400)] } };
  if (months) Object.assign(out, { by: 'month', columns: MONTHS.map(([from, to]) => ({ from, to, total_income_minor: 200000, total_expense_minor: 108000, profit_minor: 92000 })) });
  return out;
};

function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD' } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/pl') return J(route, 200, reply(u.searchParams.get('by')));
  if (/^\/api\/books\/ledger\//.test(p)) {
    const from = u.searchParams.get('from') || '2026-07-01', to = u.searchParams.get('to') || '2026-11-30';
    const inside = LINES.filter((line) => line.date >= from && line.date <= to), sum = inside.reduce((total, line) => total + line.dr_minor, 0);
    return J(route, 200, books.ledger('6010', 'Rent', inside, { currency: 'AUD', closing_minor: sum }));
  }
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

W.run('pl-months', async (w) => {
  for (const vp of [{ width: 1366, height: 700 }, { width: 390, height: 844 }]) {
    const ctx = await w.browser.newContext({ viewport: vp, locale: 'en', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const production = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route('**/api/**', answer);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'ledgerwin'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
    const seen = () => page.evaluate(() => {
      const text = (tid) => (document.querySelector('[data-testid="' + tid + '"]') || {}).textContent || '';
      return { income: text('plm-income'), expenses: text('plm-expense'), profit: text('plm-profit'), period: text('plm-period'), columns: document.querySelectorAll('[data-testid="pl-cols-table"] thead th').length, sideways: document.documentElement.scrollWidth - window.innerWidth };
    });
    const step = (id, words, run) => w.step(vp.width + '-' + id, words + ' at ' + vp.width, async () => {
      errs.length = 0;
      const out = await run();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SHOTS, 'pl-months-' + vp.width + '-' + id + '.png') });
      if (production.length) throw new Error('a request went to a production host');
      return { ok: out.ok && !errs.length, saw: JSON.stringify(out.saw) + (errs.length ? ' error ' + errs[0].slice(0, 120) : '') };
    });

    await step('1-page', vp.width > 700 ? 'month by month, the results line and the three totals' : 'a phone reads the whole period', async () => {
      await page.goto(w.base + '/accounts.html#pl');
      await page.waitForSelector('[data-testid="pl-table"]', { timeout: 30000 });
      await page.addScriptTag({ url: '/app/books-pl-months.js' });
      await page.evaluate(() => { window.bkPL = window.CBPlMonths.view; window.bkTab('pl'); });
      await page.waitForSelector('[data-testid="plm-income"]', { timeout: 15000 });
      await page.waitForTimeout(800);
      const s = await seen();
      const columns = vp.width > 700 ? 8 : 0; /* name, five months, total, % of income */
      return { ok: /10,000\.00/.test(s.income) && /5,400\.00/.test(s.expenses) && /4,600\.00/.test(s.profit) && /01 Jul 2026 to 30 Nov 2026/.test(s.period) && s.columns === columns && s.sideways <= 1, saw: s };
    });
    if (vp.width > 700) {
      await step('2-window', 'October rent opens the ledger window on October, with the same amount', async () => {
        const cell = page.locator('[data-testid="pl-cols-table"] tr', { hasText: 'Rent' }).locator('button.bk-dl').nth(3);
        await cell.click({ timeout: 8000 });
        await page.waitForSelector('[data-testid="ledger-window-row"]', { timeout: 15000 });
        const s = await page.evaluate(() => ({ title: document.querySelector('[data-testid="ledger-window-title"]').parentElement.textContent, rows: document.querySelectorAll('[data-testid="ledger-window-row"]').length, movement: (document.querySelector('[data-testid="ledger-window-movement"]') || {}).textContent || '', differs: document.querySelectorAll('[data-testid="ledger-window-differs"]').length }));
        return { ok: s.rows === 8 && /1,080\.00/.test(s.movement) && !s.differs && /Oct/.test(s.title), saw: s };
      });
      await step('3-whole', 'Whole period: the statement as one column', async () => {
        await page.locator('[data-testid="ledger-window-close"]').click({ timeout: 8000 });
        await page.selectOption('#plm_by', 'whole');
        await page.waitForSelector('[data-testid="pl-table"]', { timeout: 15000 });
        const s = await seen();
        return { ok: s.columns === 0 && /4,600\.00/.test(s.profit), saw: s };
      });
    }
    await ctx.close();
  }
});
