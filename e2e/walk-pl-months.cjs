#!/usr/bin/env node
/**
 * e2e/walk-pl-months.cjs — the new Profit and loss (switch word plmonths) at 1366 and 390, with pictures: month by month, the results line, a month's figure opening the ledger window
 * on that month with the same amount, Whole period, and a phone reading the whole period.
 *
 * OWNS      the pictures and the checks of place-plmonths.js on hand figures
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-finance
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * Which api: a STAND-IN answering in the page. /config.js is answered by this walk; any request to a production host is aborted and fails the run.
 *   node e2e/walk-pl-months.cjs
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const PAGE = require('../public/app/place-plmonths.js');
const J = C.json;
const SHOTS = path.join(__dirname, 'shots');
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };

/* HAND FIGURES (the drawing's): 01 Jul to 26 Dec 2026. Sales 2,457,194.90 · 7,797.04 · 0 · 20,541.67 · 30,238.77 · 50,568.10 = 2,566,340.48. Rent 30,000.00 in December. Profit 2,536,340.48. October sales are eight entries: seven of 2,500.00 and one of 3,041.67 */
const MONTHS = [['2026-07-01', '2026-07-31'], ['2026-08-01', '2026-08-31'], ['2026-09-01', '2026-09-30'], ['2026-10-01', '2026-10-31'], ['2026-11-01', '2026-11-30'], ['2026-12-01', '2026-12-26']];
const SALES = [245719490, 779704, 0, 2054167, 3023877, 5056810];
const RENT = [0, 0, 0, 0, 0, 3000000];
const LINES = [2, 5, 9, 12, 16, 19, 23, 26].map((day, n) => ({ date: '2026-10-' + String(day).padStart(2, '0'), what: 'Sale, part ' + (n + 1), ref: 'INV/10/' + (n + 1), dr_minor: 0, cr_minor: n < 7 ? 250000 : 304167 }));
const account = (code, name, total, share, columns) => ({ code, name, role: 'x', amount_minor: total, prior_minor: 0, change_bp: null, share_bp: share, prior_share_bp: null, columns_minor: columns });
const reply = (by) => {
  const months = by === 'month';
  const line = (id, label, side, code, name, total, share, each) => ({ line: id, label, side, amount_minor: total, prior_minor: 0, change_bp: null, share_bp: share, accounts: [account(code, name, total, share, months ? each : undefined)], columns_minor: months ? each : undefined });
  const out = { currency: 'AUD', from: '2026-07-01', to: '2026-12-26', income: [], expense: [], total_income_minor: 256634048, total_expense_minor: 3000000, profit_minor: 253634048, profit_share_bp: 9883, total_income_share_bp: 10000, total_expense_share_bp: 117,
    period: { preset: 'ytd', step: 0, can_next: false, from: '2026-07-01', to: '2026-12-26' }, presets: [{ id: 'ytd', label: 'This year to date' }], compare: null,
    by_line: { income: [line('revenue', 'Revenue', 'income', '4000', 'Sales', 256634048, 10000, SALES)], expense: [line('other', 'Other expenses', 'expense', '6010', 'Rent', 3000000, 117, RENT)] } };
  if (months) Object.assign(out, { by: 'month', columns: MONTHS.map(([from, to], n) => ({ from, to, income_minor: SALES[n], expense_minor: RENT[n], profit_minor: SALES[n] - RENT[n] })) }); /* a column's keys as the api writes them (lib/books-pl-columns columnsAnswerOf) */
  return out;
};

function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', langs: ['en'], cur: ['AUD'] } /* the shop's pack locale, as /me sends it */ } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/pl') return J(route, 200, reply(u.searchParams.get('by')));
  if (/^\/api\/books\/ledger\//.test(p)) {
    const from = u.searchParams.get('from') || '2026-07-01', to = u.searchParams.get('to') || '2026-12-26';
    const inside = LINES.filter((line) => line.date >= from && line.date <= to), sum = inside.reduce((total, line) => total + line.cr_minor, 0);
    return J(route, 200, books.ledger('4000', 'Sales', inside, { currency: 'AUD', closing_minor: -sum }));
  }
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

W.run('pl-months', async (w) => {
  for (const vp of [{ width: 1366, height: 700 }, { width: 390, height: 844 }]) {
    const ctx = await w.browser.newContext({ viewport: vp, locale: 'en-US' /* an American browser: the Australian shop's own country decides how a day is written */, timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const production = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route('**/api/**', answer);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'plmonths'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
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
      await page.waitForSelector('[data-testid="plm-income"]', { timeout: 30000 });
      await page.waitForTimeout(800);
      const s = await seen();
      const columns = vp.width > 700 ? 9 : 0; /* name, six months, total, % of income */
      const table = vp.width > 700 ? await page.locator('[data-testid="pl-cols-table"]').textContent() : '';
      if (vp.width > 700 && !(table.includes('Sep 26') && !table.includes('Sept') && /Total income[^E]*2,457,194\.90[^E]*50,568\.10/.test(table))) return { ok: false, saw: table.slice(0, 600) };
      /* the month headings on screen are the page module's own words (the string layer's month names, three letters) */
      if (vp.width > 700) {
        const headings = await page.locator('[data-testid="pl-cols-table"] thead th').allTextContents();
        const names = await page.evaluate(() => window.monthNames('short'));
        global.monthNames = () => names;
        const wanted = MONTHS.map(([from, to]) => PAGE.heading({ from, to }, 'month'));
        if (!wanted.every((word) => headings.includes(word))) return { ok: false, saw: { headings, wanted } };
      }
      return { ok: /2,566,340\.48/.test(s.income) && /30,000\.00/.test(s.expenses) && /2,536,340\.48/.test(s.profit) && /01 Jul 2026 to 26 Dec 2026/.test(s.period) && s.columns === columns && s.sideways <= 1, saw: s };
    });
    if (vp.width > 700) {
      await step('2-window', 'October sales open the ledger window on October, with the same amount', async () => {
        const cell = page.locator('[data-testid="pl-cols-table"] button.bk-dl', { hasText: '20,541.67' }).first();
        await cell.click({ timeout: 8000 });
        await page.waitForSelector('[data-testid="ledger-window-row"]', { timeout: 15000 });
        const s = await page.evaluate(() => ({ title: document.querySelector('[data-testid="ledger-window-title"]').parentElement.textContent, rows: document.querySelectorAll('[data-testid="ledger-window-row"]').length, movement: (document.querySelector('[data-testid="ledger-window-movement"]') || {}).textContent || '', differs: document.querySelectorAll('[data-testid="ledger-window-differs"]').length }));
        return { ok: s.rows === 8 && /20,541\.67/.test(s.movement) && !s.differs && /Oct/.test(s.title), saw: s };
      });
      await step('3-whole', 'Whole period: the statement as one column', async () => {
        await page.locator('[data-testid="ledger-window-close"]').click({ timeout: 8000 });
        await page.locator('[data-testid="plm-by"]').click({ timeout: 8000 });
        await page.locator('[data-testid="plm-by-whole"]').click({ timeout: 8000 });
        await page.waitForSelector('[data-testid="pl-table"]', { timeout: 15000 });
        const s = await seen();
        return { ok: s.columns === 0 && /2,536,340\.48/.test(s.profit), saw: s };
      });
      await step('4-contrast', 'the quiet words pass AA contrast, cream and dark', async () => {
        const s = {};
        for (const theme of ['light', 'dark']) {
          await page.evaluate((name) => document.documentElement.setAttribute('data-theme', name), theme);
          await page.waitForTimeout(300);
          s[theme] = await page.evaluate(() => {
            const parts = (colour) => (colour.match(/[\d.]+/g) || []).map(Number);
            const light = (rgb) => { const [r, g, b] = rgb.slice(0, 3).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
            const word = document.querySelector('[data-testid="plm-period"]');
            let under = word, back = [];
            while (under && !(back.length && back[3] !== 0)) { back = parts(getComputedStyle(under).backgroundColor); under = under.parentElement; }
            const one = light(parts(getComputedStyle(word).color)), two = light(back.length ? back : [255, 255, 255]);
            return Math.round(((Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05)) * 100) / 100;
          });
        }
        await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
        return { ok: s.light >= 4.5 && s.dark >= 4.5, saw: s };
      });
      await step('5-chart', 'the chart draws the marked figure, and a press on another draws that', async () => {
        await page.locator('[data-testid="plm-by"]').click({ timeout: 8000 });
        await page.locator('[data-testid="plm-by-chart"]').click({ timeout: 8000 });
        await page.waitForSelector('[data-testid="pl-cols-chart"]', { timeout: 15000 });
        const drawn = () => page.evaluate(() => ({ marked: Array.from(document.querySelectorAll('.plm-tile[aria-pressed="true"]')).map((one) => one.getAttribute('data-testid')).join(), title: (document.querySelector('[data-testid="pl-cols-chart-title"]') || {}).textContent || '' }));
        const first = await drawn();
        await page.locator('[data-testid="plm-income"]').click({ timeout: 8000 });
        await page.waitForTimeout(500);
        const second = await drawn();
        return { ok: first.marked === 'plm-profit' && /Profit by month/.test(first.title) && second.marked === 'plm-income' && /Income by month/.test(second.title), saw: { first, second } };
      });
      await step('6-refused', 'a read that is refused is said in words, never an empty page', async () => {
        await page.route('**/api/books/pl**', (route) => J(route, 403, { error: 'not for this sign-in' }));
        await page.locator('[data-testid="plm-by"]').click({ timeout: 8000 });
        await page.locator('[data-testid="plm-by-month"]').click({ timeout: 8000 });
        await page.waitForTimeout(1500);
        const words = await page.evaluate(() => (document.getElementById('bk_body') || {}).textContent || '');
        await page.unroute('**/api/books/pl**');
        return { ok: /Profit and loss/.test(words) && !/2,536,340/.test(words), saw: words.slice(0, 200) };
      });
    }
    await ctx.close();
  }
});
