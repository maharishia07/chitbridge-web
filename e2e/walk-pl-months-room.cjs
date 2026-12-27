#!/usr/bin/env node
/**
 * e2e/walk-pl-months-room.cjs — the new Profit and loss with more rows than the window holds (switch word plmonths): at 1138 only the rows scroll while the title, the choices and the profit
 * row stay, with the chart shut and open; the large window opens from the page's own row; a phone reaches every row.
 *
 * OWNS      the room checks of place-plmonths.css (the two things of the old page the new one keeps)
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-finance
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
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

/* thirty expense ledgers of 100.00 a month for six months: rent and the like, 18,000.00; sales 60,000.00, 10,000.00 a month; profit 42,000.00 */
const MONTHS = [['2026-07-01', '2026-07-31'], ['2026-08-01', '2026-08-31'], ['2026-09-01', '2026-09-30'], ['2026-10-01', '2026-10-31'], ['2026-11-01', '2026-11-30'], ['2026-12-01', '2026-12-26']];
const EACH = MONTHS.map(() => 10000);
const account = (code, name, total, columns) => ({ code, name, role: 'x', amount_minor: total, prior_minor: 0, change_bp: null, share_bp: 100, prior_share_bp: null, columns_minor: columns });
const COSTS = Array.from({ length: 30 }, (_, n) => account(String(6100 + n), 'Cost ' + (n + 1), 60000, EACH));
const reply = (by) => {
  const months = by === 'month';
  const line = (id, label, side, total, accounts, each) => ({ line: id, label, side, amount_minor: total, prior_minor: 0, change_bp: null, share_bp: 100, accounts: accounts.map((one) => Object.assign({}, one, { columns_minor: months ? one.columns_minor : undefined })), columns_minor: months ? each : undefined });
  const out = { currency: 'AUD', from: '2026-07-01', to: '2026-12-26', income: [], expense: [], total_income_minor: 6000000, total_expense_minor: 1800000, profit_minor: 4200000, profit_share_bp: 7000, total_income_share_bp: 10000, total_expense_share_bp: 3000,
    period: { preset: 'ytd', step: 0, can_next: false, from: '2026-07-01', to: '2026-12-26' }, presets: [{ id: 'ytd', label: 'This year to date' }], compare: null,
    by_line: { income: [line('revenue', 'Revenue', 'income', 6000000, [account('4000', 'Sales', 6000000, MONTHS.map(() => 1000000))], MONTHS.map(() => 1000000))], expense: [line('other', 'Other expenses', 'expense', 1800000, COSTS, MONTHS.map(() => 300000))] } };
  if (months) Object.assign(out, { by: 'month', columns: MONTHS.map(([from, to]) => ({ from, to, income_minor: 1000000, expense_minor: 300000, profit_minor: 700000 })) });
  return out;
};

function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', langs: ['en'], cur: ['AUD'] } } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/pl') return J(route, 200, reply(u.searchParams.get('by')));
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

/* in the page: scroll the rows to their end, then say what stands where */
const room = () => {
  const box = (node) => (node ? node.getBoundingClientRect() : null);
  const select = document.querySelector('[data-testid="plm-by"]'), rows = document.querySelector('.plm .bk-scroll');
  const before = select ? Math.round(box(select).top) : null;
  const all = Array.from(document.querySelectorAll('.plm .bk-st tbody tr')), last = all[all.length - 1];
  if (last) last.scrollIntoView({ block: 'end' });
  const profit = document.querySelector('.plm tr.bk-profit td') || (last && last.querySelector('td'));
  const inView = (node) => { const rect = box(node); if (!rect) return false; const hit = document.elementFromPoint(rect.left + 4, rect.top + rect.height / 2); return rect.bottom <= window.innerHeight + 1 && rect.top >= 0 && !!hit && (node === hit || node.contains(hit) || hit.contains(node)); };
  return { moved: rows ? Math.round(rows.scrollTop) : 0, rowsTall: rows ? Math.round(box(rows).height) : 0, choicesBefore: before, choicesAfter: select ? Math.round(box(select).top) : null,
    lastRow: inView(last && last.querySelector('td')), profit: inView(profit), pageMoved: Math.round(window.scrollY), sideways: document.documentElement.scrollWidth - window.innerWidth };
};

W.run('pl-months-room', async (w) => {
  for (const vp of [{ width: 1138, height: 640 }, { width: 390, height: 844 }]) {
    const ctx = await w.browser.newContext({ viewport: vp, timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const production = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route('**/api/**', answer);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'plmonths'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
    const desk = vp.width > 700;
    const step = (id, words, run) => w.step(vp.width + '-' + id, words + ' at ' + vp.width, async () => {
      errs.length = 0;
      const out = await run();
      await page.screenshot({ path: path.join(SHOTS, 'pl-room-' + vp.width + '-' + id + '.png') });
      if (production.length) throw new Error('a request went to a production host');
      return { ok: out.ok && !errs.length, saw: JSON.stringify(out.saw) + (errs.length ? ' error ' + errs[0].slice(0, 120) : '') };
    });
    await step('1-rows', desk ? 'only the rows scroll: choices and profit stay' : 'a phone reaches the last row', async () => {
      await page.goto(w.base + '/accounts.html#pl');
      await page.waitForSelector('[data-testid="plm-income"]', { timeout: 30000 });
      await page.waitForTimeout(1200);
      const s = await page.evaluate(room);
      const ok = desk ? s.moved > 0 && s.choicesBefore === s.choicesAfter && s.lastRow && s.profit && !s.pageMoved && s.sideways <= 1 : s.lastRow && s.sideways <= 1;
      return { ok, saw: s };
    });
    if (desk) {
      await step('2-chart', 'the chart stands whole in its frame, and the table comes back', async () => {
        const choose = async (view) => { await page.locator('[data-testid="plm-by"]').click({ timeout: 8000 }); await page.locator('[data-testid="plm-by-' + view + '"]').click({ timeout: 8000 }); await page.waitForTimeout(1200); };
        await choose('chart');
        const s = await page.evaluate(() => { const frame = document.querySelector('[data-testid="pl-cols-chart"]'), box = frame && frame.getBoundingClientRect(); return { tall: box ? Math.round(box.height) : 0, sideways: document.documentElement.scrollWidth - window.innerWidth }; });
        await page.screenshot({ path: path.join(SHOTS, 'pl-room-' + vp.width + '-2-chart-open.png') });
        await choose('month');
        return { ok: s.tall >= 150 && s.sideways <= 1, saw: s };
      });
      await step('3-large', 'the button in the page\'s own row opens the large window and Close brings the page back', async () => {
        await page.locator('[data-testid="plm-large"]').click({ timeout: 8000 });
        await page.waitForTimeout(600);
        const open = await page.evaluate(() => ({ large: !!document.querySelector('.fp-body .plm'), floating: Array.from(document.querySelectorAll('.fp-btn')).filter((node) => node.offsetParent !== null).length }));
        await page.screenshot({ path: path.join(SHOTS, 'pl-room-' + vp.width + '-3-open.png') });
        await page.locator('.fp-head [data-cbsid="CMP069-B02"]').click({ timeout: 8000 });
        await page.waitForTimeout(400);
        const back = await page.evaluate(() => !document.querySelector('.fp-wrap') && !!document.querySelector('.plm .bk-st'));
        return { ok: open.large && back, saw: Object.assign(open, { back }) };
      });
    }
    await ctx.close();
  }
});
