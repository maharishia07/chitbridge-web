#!/usr/bin/env node
/**
 * e2e/walk-bs-onerow.cjs — the Balance sheet on one row (switch word bs) and every chart form, with pictures at 1138 and 390 in Cream, Dark and High Contrast Dark.
 * OWNS      the pictures and the checks of books-bs-page.js on hand figures: the row, the tile filter, Month by month from one read, the chart In groups, one account large, One column, Close and Esc
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-accounting
 * CARD      14-accounting/books
 * Which api: a STAND-IN answering in the page; a request to a production host is aborted and fails the run.
 *   node e2e/walk-bs-onerow.cjs
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;
const SHOTS = path.join(__dirname, 'shots');
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };
const THEMES = ['cream', 'dark', 'hcdark'];

/* HAND: bank 5,00,000 cents five months then 5,50,000; customers 24,571,949.0 rising; suppliers nil then 30,000.00 in December */
const DAYS = ['2026-07-31', '2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30', '2026-12-27'];
const ROWS = [['assets', '1100', 'Customers (Trade debtors)', 'debtors', [245719490, 246499194, 246499194, 248553361, 251577238, 256373048]],
  ['assets', '1500', 'Business bank account', 'bank', [500000, 500000, 500000, 500000, 500000, 550000]],
  ['liabilities', '2100', 'Suppliers (Trade creditors)', 'creditors', [0, 0, 0, 0, 0, 3000000]],
  ['liabilities', '2400', 'Customer deposits', 'customer_advance', [0, 0, 0, 0, 0, 50000]],
  ['equity', '3000', "Owner's capital", 'capital', [500000, 500000, 500000, 500000, 500000, 500000]],
  ['equity', null, 'Profit for the year to date', 'profit_to_date', [245719490, 246499194, 246499194, 248553361, 251577238, 253373048]]];
const sum = (side, at) => ROWS.filter((row) => row[0] === side).reduce((total, row) => total + row[4][at], 0);
const series = (side) => DAYS.map((day, at) => sum(side, at));
const carried = (minor) => ({ minor, change_first_minor: minor[minor.length - 1] - minor[0], change_prev_minor: minor[minor.length - 1] - minor[minor.length - 2] });
const monthsReply = () => {
  const assets = series('assets'), owes = series('liabilities'), equity = series('equity');
  return {
    currency: 'AUD', months: DAYS.map((day, at) => ({ month: day.slice(0, 7), as_at: day, to_date: at === 5, before_books: false })), balanced: DAYS.map(() => true),
    totals: { total_assets: carried(assets), total_liabilities: carried(owes), total_equity: carried(equity), total_liab_equity: carried(assets), net_assets: carried(equity) },
    rows: ROWS.map(([side, code, name, role, minor]) => Object.assign({ side, code, name, role }, carried(minor))), groups: {}
  };
};
const dayReply = () => {
  const out = example('GET /api/books/bs') || {};
  const lines = (side) => ROWS.filter((row) => row[0] === side).map(([, code, name, role, minor]) => ({ code, name, role, group: null, amount_minor: minor[5], prior_month_minor: minor[4], prior_year_minor: null, month_change_minor: minor[5] - minor[4], month_change_bp: null }));
  const totals = (at) => ({ total_assets_minor: sum('assets', at), total_liabilities_minor: sum('liabilities', at), total_equity_minor: sum('equity', at), total_liab_equity_minor: sum('assets', at), net_assets_minor: sum('equity', at) });
  return Object.assign(out, totals(5), {
    balanced: true, net_assets_ok: true, groups_ok: true, currency: 'AUD', asOf: '2026-12-27', shown_as_at: '2026-12-27', fy_from: '2026-07-01', groups: { assets: [], liabilities: [], equity: [] },
    assets: lines('assets'), liabilities: lines('liabilities'), equity: lines('equity'), as_at: { can_next: false },
    compare: { month: Object.assign({ as_at: '2026-11-27' }, totals(4)), year: { before_books: true } }
  });
};

let monthReads = 0;
function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', langs: ['en'], cur: ['AUD'] } } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/bs') {
    if (u.searchParams.get('by') !== 'month') return J(route, 200, dayReply());
    monthReads++;
    const { currency, ...months } = monthsReply(); /* the server's shape: the day's answer and one more key */
    return J(route, 200, Object.assign(dayReply(), { currency, by_month: months }));
  }
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

W.run('bs-onerow', async (w) => {
  for (const vp of [{ width: 1138, height: 722 }, { width: 390, height: 844 }]) {
    for (const theme of THEMES) {
      const ctx = await w.browser.newContext({ viewport: vp, locale: 'en-US', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
      const production = [];
      await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
      await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
      await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
      await ctx.route('**/api/**', answer);
      await ctx.addInitScript(([s, look]) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'bs'); localStorage.setItem('cb_theme', look); } catch (_) {} }, [JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')), theme]);
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
      const tag = vp.width + '-' + theme;
      const shot = (id) => page.screenshot({ path: path.join(SHOTS, 'bs-' + tag + '-' + id + '.png') });
      const pick = async (menu, value) => {
        await page.locator('[data-testid="' + menu + '"]').click({ timeout: 8000 });
        await page.locator('[data-testid="' + menu + '-' + value + '"]').click({ timeout: 8000 });
        await page.waitForTimeout(500);
      };
      const count = (testid) => page.locator('[data-testid="' + testid + '"]').count();
      const step = (id, words, run) => w.step(tag + '-' + id, words + ' at ' + tag, async () => {
        errs.length = 0;
        const out = await run();
        await page.waitForTimeout(300);
        await shot(id);
        if (production.length) throw new Error('a request went to a production host');
        return { ok: out.ok && !errs.length, saw: JSON.stringify(out.saw) + (errs.length ? ' error ' + errs[0].slice(0, 160) : '') };
      });

      await step('1-day', 'one row, three figures, the sheet with a month ago beside', async () => {
        monthReads = 0;
        await page.goto(w.base + '/accounts.html#bs');
        await page.waitForSelector('[data-testid="bsp-row"]', { timeout: 30000 });
        await page.waitForTimeout(800);
        const saw = await page.evaluate(() => ({ owns: (document.querySelector('[data-testid="bs-owns"]') || {}).textContent || '', verdict: (document.querySelector('[data-testid="bsp-verdict"]') || {}).textContent || '', oldBar: Array.from(document.querySelectorAll('[data-testid="bs-bar"]')).filter((n) => n.offsetParent).length, sideways: document.documentElement.scrollWidth - window.innerWidth }));
        return { ok: /2,569,230\.48/.test(saw.owns) && /Balances/.test(saw.verdict) && saw.oldBar === 0 && saw.sideways <= 1 && monthReads === 0, saw };
      });
      await step('2-filter', 'a press on What it owes leaves only the liabilities', async () => {
        await page.locator('[data-testid="bs-owes"]').click({ timeout: 8000 });
        const saw = await page.evaluate(() => ({ rows: Array.from(document.querySelectorAll('[data-testid="bs-table"] tbody tr')).filter((r) => !r.hidden).map((r) => r.textContent.trim().slice(0, 30)) }));
        await page.locator('[data-testid="bs-owes"]').click({ timeout: 8000 });
        return { ok: saw.rows.length > 0 && !saw.rows.some((row) => /bank|capital/i.test(row)), saw };
      });
      await step('3-months', 'Month by month from one read, the change since July', async () => {
        monthReads = 0;
        await pick('bsp-view', 'months');
        await page.waitForSelector('[data-testid="bs-months-table"]', { timeout: 15000 });
        const table = await page.locator('[data-testid="bs-months-table"]').textContent();
        return { ok: /Since Jul 2026/.test(table) && /2,461,995\.48|2,457,194\.90/.test(table) && monthReads === 1, saw: { monthReads, head: table.slice(0, 200) } };
      });
      await step('4-groups', 'the chart In groups: the equation, three groups, lines with side and bottom lines', async () => {
        await pick('bsp-view', 'chart');
        await page.waitForSelector('[data-testid="bsp-equation"]', { timeout: 15000 });
        const saw = await page.evaluate(() => ({ equation: document.querySelector('[data-testid="bsp-equation"]').textContent, groups: document.querySelectorAll('[data-testid^="bsp-group-"]').length, sides: document.querySelectorAll('.bsp-part [data-axis="side"]').length, parts: document.querySelectorAll('.bsp-part').length, sideways: document.documentElement.scrollWidth - window.innerWidth }));
        return { ok: / = /.test(saw.equation) && saw.groups === 3 && saw.sides === saw.parts && saw.sideways <= 1, saw };
      });
      for (const type of ['line', 'columns', 'bars']) {
        await step('5-' + type, 'one ledger large as ' + type + ', with the advances said', async () => {
          if (!(await count('bsp-one'))) await page.locator('[data-testid="bsp-part-l:assets:1100"]').click({ timeout: 8000 });
          await pick('bsp-type', type);
          const saw = await page.evaluate(() => ({ side: document.querySelectorAll('[data-testid="bsp-one"] [data-axis="side"]').length, advances: (document.querySelector('[data-testid="bsp-advances"]') || {}).textContent || '' }));
          return { ok: saw.side === 1 && /500\.00/.test(saw.advances), saw };
        });
      }
      await step('6-column', 'One column: net assets and what it owes, stacked', async () => {
        await pick('bsp-shown', 'column');
        const saw = await page.evaluate(() => { const svg = document.querySelector('[data-testid="bsp-column"]'); return svg ? { stacked: svg.getAttribute('data-stacked'), side: svg.querySelectorAll('[data-axis="side"]').length, width: Math.round(svg.querySelector('[data-axis="step"], [data-axis="zero"]').getBoundingClientRect().width) } : {}; });
        return { ok: saw.stacked === 'true' && saw.side === 1 && saw.width > 100, saw };
      });
      await step('7-close', 'Close and Esc go back to the groups', async () => {
        await page.locator('[data-testid="bsp-close"]').click({ timeout: 8000 });
        const closed = await count('bsp-equation');
        await page.locator('[data-testid="bsp-part-assets"]').click({ timeout: 8000 });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        return { ok: closed === 1 && (await count('bsp-equation')) === 1, saw: { closed } };
      });
      await step('8-shared', 'the other shared charts: money bars, cash line, sideways bars, compare, payments', async () => {
        await page.addScriptTag({ url: '/engine/chart-draw-rows.js' }).catch(() => {});
        await page.addScriptTag({ url: '/app/chart-draw-control.js' });
        const saw = await page.evaluate(() => {
          const points = [{ key: 'a', label: 'Jul', value: 5830000 }, { key: 'b', label: 'Aug', value: 5620000 }, { key: 'c', label: 'Sep', value: 6110000 }];
          const box = document.createElement('div');
          box.id = 'all-charts';
          box.style.cssText = 'position:fixed;inset:0;overflow:auto;background:var(--card);color:var(--ink);z-index:9999;padding:8px;display:grid;gap:12px;align-content:start';
          const drawn = [CBDraw.bars(points, { currency: 'AUD' }), CBDraw.cashLine(points.map((p) => ({ label: p.label, value: p.value })), { currency: 'AUD' }),
            CBDraw.hbars(points.map((p) => ({ label: p.label, value: p.value, words: bkMoney(p.value, 'AUD') })), {}), CBDraw.compare([{ label: 'Jul', now: 10000, before: 5000 }], {}),
            CBDraw.control([{ day: '2026-12-01', minor: 100000, shown: true }, { day: '2026-12-09', minor: 900000, shown: true }], { id: 'c', format: (minor) => bkMoney(minor, 'AUD'), codes: {} })];
          box.innerHTML = drawn.map((one) => '<div>' + one + '</div>').join('');
          document.body.appendChild(box);
          return { drawn: drawn.map((one) => (/data-axis="side"/.test(one) ? 1 : 0)) };
        });
        return { ok: saw.drawn.every((one) => one === 1), saw };
      });
      await ctx.close();
    }
  }
});
