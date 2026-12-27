#!/usr/bin/env node
/**
 * e2e/walk-tb-row.cjs — the Trial balance on one row (switch part 'tbrow'), at 1366x768, 1138x722 and 390x844, cream and dark.
 *
 * OWNS      the look of the page: one row of controls, only the list scrolls with the total in sight, the comparisons, New and the bank's chip
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-accounting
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

const ROWS = [];
for (let n = 1; n <= 30; n++) {
  const credit = n % 2 === 0;
  ROWS.push({ code: String(1000 + n * 10), name: 'Ledger number ' + n + ' with a longer name', dr_minor: credit ? 0 : 1234500, cr_minor: credit ? 1234500 : 0, net_minor: credit ? -1234500 : 1234500 });
}
function trial(compare, from) {
  const reply = { can_open_from: true, currency: 'AUD', asOf: '2026-12-27', shown_as_at: '2026-12-27',fy_from: '2026-07-01', total_dr_minor: 18517500, total_cr_minor: 18517500, balanced: true, over_rule: { pct_bp: 1000, min_minor: 100000 }, compare: null,
    bank: [{ account_id: 'b1', code: '1010', name: 'Ledger number 1 with a longer name', currency: 'AUD', state: 'never' }],
    rows: ROWS.map((row) => Object.assign({}, row)) };
  if (from) {
    Object.assign(reply, { from, total_opening_dr_minor: 18517500, total_opening_cr_minor: 18517500, total_period_dr_minor: 0, total_period_cr_minor: 0 });
    reply.rows.forEach((row) => Object.assign(row, { opening_dr_minor: row.dr_minor, opening_cr_minor: row.cr_minor, period_dr_minor: 0, period_cr_minor: 0 }));
  }
  if (compare === 'month_before') {
    reply.compare = { how: 'month', as_at: '2026-11-27' };
    reply.rows.forEach((row, at) => Object.assign(row, { prior_net_minor: at === 2 ? 0 : row.net_minor, change_minor: at === 2 ? row.net_minor : 0, change_bp: null }));
  }
  if (compare === 'side12') {
    reply.compare = { how: 'months', as_at: '2026-01-31' };
    reply.series = [];
    for (let m = 1; m <= 12; m++) reply.series.push({ as_at: '2026-' + String(m).padStart(2, '0') + '-28' });
    reply.rows.forEach((row) => { row.months_minor = reply.series.map(() => row.net_minor); row.rise_good = 0; });
  }
  return reply;
}
function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', langs: ['en'], cur: ['AUD'] } } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/trial-balance') return J(route, 200, trial(u.searchParams.get('compare'), u.searchParams.get('from')));
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

/* the page as it stands: controls on the head, the total in sight, the page itself not scrolling on a wide window, nothing wider than a phone */
const seen = () => {
  const total = document.querySelector('.tbr tfoot [data-testid="tb-dr"]'), box = total && total.getBoundingClientRect(), list = document.querySelector('.tbr-list');
  return { total: !!box && box.bottom <= window.innerHeight && box.height > 0, listScrolls: !!list && list.scrollHeight > list.clientHeight,
    wide: document.documentElement.scrollWidth - window.innerWidth, arrows: document.querySelectorAll('[data-testid^="tb-step-"]').length,
    heads: Array.from(document.querySelectorAll('.tbr thead th')).map((th) => th.textContent.trim()).join('|'), fresh: document.querySelectorAll('[data-testid="tbr-new"]').length,
    chip: !!document.querySelector('.tbr-list .tbr-flag') };
};

W.run('tb-row', async (w) => {
  for (const vp of [{ width: 1366, height: 768 }, { width: 1138, height: 722 }, { width: 390, height: 844 }]) {
    for (const scheme of ['light', 'dark']) {
      const at = vp.width + '-' + scheme;
      const ctx = await w.browser.newContext({ viewport: vp, colorScheme: scheme, timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
      const production = [];
      await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
      await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
      await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
      await ctx.route('**/api/**', answer);
      await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'head,tbrow'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
      await page.goto(w.base + '/accounts.html#tb');
      const shot = (name) => page.screenshot({ path: path.join(SHOTS, 'tb-row-' + at + '-' + name + '.png') });
      const press = (id) => page.locator('[data-testid="' + id + '"]:visible').first().click({ timeout: 8000 });
      const clean = () => !errs.length && !production.length;
      await w.step(at + '-plain', 'one row, no arrows, the total in sight, the bank chip on its line', async () => {
        await page.waitForSelector('.tbr tfoot', { timeout: 30000 });
        await page.waitForTimeout(600);
        await shot('plain');
        const s = await page.evaluate(seen);
        const ok = !s.arrows && s.chip && s.wide <= 0 && (vp.width < 1100 || (s.total && s.listScrolls)) && clean();
        return { ok, saw: JSON.stringify(s) + (errs[0] || '') };
      });
      await w.step(at + '-month-before', 'Month before is headed with its day; New on the line that had nothing', async () => {
        await press('tbr-compare');
        await press('tbr-compare-month');
        await page.waitForSelector('[data-testid="tbr-only"]', { timeout: 15000 });
        await shot('month');
        const s = await page.evaluate(seen);
        return { ok: /27 Nov/.test(s.heads) && s.fresh === 1 && clean(), saw: JSON.stringify(s) + (errs[0] || '') };
      });
      await w.step(at + '-twelve', 'twelve months scroll sideways and the name stays', async () => {
        await press('tbr-compare');
        await press('tbr-compare-side');
        await page.waitForSelector('.bk-tbm-series', { timeout: 15000 });
        const left = await page.evaluate(() => {
          const list = document.querySelector('.tbr-list'), name = document.querySelector('.tbr tbody td:nth-child(2)'), before = name.getBoundingClientRect().left;
          list.scrollLeft = 600;
          return { moved: list.scrollLeft, held: Math.abs(name.getBoundingClientRect().left - before) };
        });
        await shot('twelve');
        return { ok: (vp.width < 701 || !left.moved || left.held < 90) && clean(), saw: JSON.stringify(left) + (errs[0] || '') };
      });
      await w.step(at + '-open-close', 'Opening to closing: the period box, its four money columns and the totals in sight', async () => {
        await press('tbr-compare');
        await press('tbr-compare-open');
        await page.waitForSelector('[data-testid="tb-opening"]', { timeout: 15000 });
        await shot('open-close');
        const s = await page.evaluate(seen);
        return { ok: /Opening/.test(s.heads) && /Closing/.test(s.heads) && s.wide <= 0 && (vp.width < 1100 || s.total) && clean(), saw: JSON.stringify(s) + (errs[0] || '') };
      });
      await ctx.close();
    }
  }
});
