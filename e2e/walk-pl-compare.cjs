#!/usr/bin/env node
/**
 * e2e/walk-pl-compare.cjs — requirements 14-16 (27 Dec): the P&L's quarters side by side with the change between them (switch words plmonths, compare), at 1366 and 390, with pictures.
 *
 * OWNS      the pictures and the checks of books-compare.js on hand figures
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-finance
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * Which api: a STAND-IN answering in the page. /config.js is answered by this walk; any request to a production host is aborted and fails the run.
 *   node e2e/walk-pl-compare.cjs
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;
const SHOTS = path.join(__dirname, 'shots');
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };

/* HAND FIGURES, cents. Quarters Jan-Mar, Apr-Jun, Jul-Sep 2026 and 1 Oct to 27 Dec (still running: no change).
   Sales 40,000 · 50,000 · 60,000 · 15,000. Rent 10,000 · 12,000 · 9,000 · 3,000. Profit 30,000 · 38,000 · 51,000 · 12,000.
   Sales +10,000 (25%) and +10,000 (20%). Rent +2,000 (20%) and -3,000 (-25%). Profit +8,000 (26.67%) and +13,000 (34.21%). */
const DAYS = [['2026-01-01', '2026-03-31'], ['2026-04-01', '2026-06-30'], ['2026-07-01', '2026-09-30'], ['2026-10-01', '2026-12-27']];
const SALES = [4000000, 5000000, 6000000, 1500000];
const RENT = [1000000, 1200000, 900000, 300000];
const PROFIT = [3000000, 3800000, 5100000, 1200000];
const CHANGE = { income: [[null, 1000000, 1000000, null], [null, 2500, 2000, null]], expense: [[null, 200000, -300000, null], [null, 2000, -2500, null]], profit: [[null, 800000, 1300000, null], [null, 2667, 3421, null]] };
const WHY = 'this period is still running, so a change would compare part of a period with a whole one';

const line = (id, label, code, name, each, side) => ({ line: id, label, amount_minor: each[3], share_bp: null, columns_minor: each, columns_change_minor: CHANGE[side][0], columns_change_bp: CHANGE[side][1],
  accounts: [{ code, name, amount_minor: each[3], share_bp: null, columns_minor: each, columns_change_minor: CHANGE[side][0], columns_change_bp: CHANGE[side][1] }] });
const column = ([from, to], n) => Object.assign({ from, to, partial: n === 3, income_minor: SALES[n], expense_minor: RENT[n], profit_minor: PROFIT[n] }, n === 3 ? { change_why: WHY } : {},
  ...['income', 'expense', 'profit'].map((word) => ({ [word + '_change_minor']: CHANGE[word][0][n], [word + '_change_bp']: CHANGE[word][1][n] })));
const reply = (count) => Object.assign({ currency: 'AUD', from: '2026-10-01', to: '2026-12-27', income: [], expense: [], total_income_minor: SALES[3], total_expense_minor: RENT[3], profit_minor: PROFIT[3], profit_share_bp: 8000,
  total_income_share_bp: 10000, total_expense_share_bp: 2000, period: { preset: 'custom', step: 0, can_next: false, from: '2026-10-01', to: '2026-12-27' }, presets: [{ id: 'ytd', label: 'This year to date' }], compare: null,
  by_line: { income: [line('revenue', 'Revenue', '4000', 'Sales', SALES, 'income')], expense: [line('other', 'Other expenses', '6010', 'Rent', RENT, 'expense')] } },
count ? { by: 'quarter', count: 4, columns: DAYS.map(column) } : {});

const asked = [];
function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', langs: ['en'], cur: ['AUD'] } } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/pl') {
    asked.push(u.search);
    return J(route, 200, reply(u.searchParams.get('count')));
  }
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

W.run('pl-compare', async (w) => {
  for (const vp of [{ width: 1366, height: 700 }, { width: 390, height: 844 }]) {
    const ctx = await w.browser.newContext({ viewport: vp, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const production = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route('**/api/**', answer);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'plmonths,compare'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
    await w.step(vp.width + '-quarters', 'Compare by quarters: four columns, the change between them, the running one to date, at ' + vp.width, async () => {
      await page.goto(w.base + '/accounts.html#pl');
      await page.waitForSelector('[data-testid="cmp-bar"]', { timeout: 30000 });
      await page.waitForTimeout(800);
      /* the choices stand in one Compare panel behind the row's one button (30 Dec), a sheet at the foot on a phone */
      const opener = page.locator(vp.width < 620 ? '[data-testid="cmp-sheet"]' : '[data-testid="cmp-by"]');
      const pressed = (locator, what) => locator.click({ timeout: 8000 }).catch(async (failure) => {
        await page.screenshot({ path: path.join(SHOTS, 'pl-compare-stuck-' + vp.width + '.png') });
        throw new Error(what + ' could not be pressed: ' + String(failure.message).replace(/\s+/g, ' ').slice(0, 600));
      });
      await pressed(opener, 'Compare');
      await pressed(page.locator('[data-testid="cmp-by-quarter"]'), 'quarters');
      await page.waitForSelector('[data-testid="pl-cols-table"] .cmp-chg', { timeout: 15000 });
      await page.waitForTimeout(600);
      /* the change opens as a percent; the amounts are one pick away */
      const percents = await page.locator('[data-testid="pl-cols-table"] tbody tr.bk-tot').last().innerText().then((said) => said.replace(/\s+/g, ' '));
      const amounts = page.locator('[data-testid="cmp-change-amt"]');
      if (!(await amounts.isVisible())) await pressed(opener, 'Compare again');
      await pressed(amounts, 'amounts');
      await page.waitForFunction(() => /8,000[.]00/.test((document.querySelector('[data-testid="pl-cols-table"]') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(400);
      const s = await page.evaluate(() => ({
        heads: Array.from(document.querySelectorAll('[data-testid="pl-cols-table"] thead th')).map((one) => one.textContent),
        rows: Array.from(document.querySelectorAll('[data-testid="pl-cols-table"] tbody tr.bk-tot')).map((row) => Array.from(row.cells).map((one) => one.textContent.trim())),
        sideways: document.documentElement.scrollWidth - window.innerWidth,
        /* the first column's names (Ledger, Income, each ledger, Profit) are in view when the table opens, at every width */
        hidden: Array.from(document.querySelectorAll('[data-testid="pl-cols-table"] tr')).map((row) => row.cells[0]).filter((cell) => cell.textContent.trim()).filter((cell) => {
          const range = document.createRange(); range.selectNodeContents(cell);
          const words = range.getBoundingClientRect(), box = cell.closest('.bk-scroll').getBoundingClientRect();
          return words.width > 0 && (words.left < box.left - 1 || words.right > Math.min(box.right, window.innerWidth) + 1); /* a row the page does not draw has no width */
        }).map((cell) => cell.textContent.trim())
      }));
      await page.screenshot({ path: path.join(SHOTS, 'pl-compare-' + vp.width + '.png') });
      const last = asked[asked.length - 1] || '';
      const heads = s.heads.join(' | ');
      const profit = (s.rows[s.rows.length - 1] || []).join(' | ');
      const ok = /by=quarter/.test(last) && /count=4/.test(last) && !/from=|preset=/.test(last) && s.heads.length === 7 /* the running quarter has no change column (books-pl-drawn showsChange) */ && /to date/.test(s.heads[6]) &&/Jan – Mar 2026/.test(heads) && /to date/.test(heads) && /30,000\.00.*38,000\.00.*\+.*8,000\.00.*51,000\.00.*\+.*13,000\.00.*12,000\.00$/.test(profit) && /30,000[.]00.*38,000[.]00.*[+]26[.]7%.*51,000[.]00.*[+]34[.]2%/.test(percents) && s.sideways <= 1 && !s.hidden.length;
      return { ok: ok && !errs.length && !production.length, saw: JSON.stringify({ asked: last, heads: s.heads, percents, profit, sideways: s.sideways, hidden: s.hidden, error: errs[0] }) };
    });
    await ctx.close();
  }
});
