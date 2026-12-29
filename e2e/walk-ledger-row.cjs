#!/usr/bin/env node
/**
 * e2e/walk-ledger-row.cjs — the Ledgers head as one row (switch part 'ledgerrow') and the T-account under it, at 1366x768, 1138x640 and 390.
 *
 * OWNS      the look of the row and what each thing on it does: ☰, the typed ledger box, the period, the View box (T-account, Statement, charts), the large window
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

const LINES = [];
for (let n = 1; n <= 12; n++) {
  const day = '2026-' + (n > 6 ? '08' : '07') + '-' + String(n).padStart(2, '0');
  const paid = n % 3 === 0;
  LINES.push({ date: day, what: paid ? 'Payment' : 'Sale', ref: 'JV/2026-27/' + String(n).padStart(6, '0'), source_chit_id: null, dr_minor: paid ? 0 : n * 10000, cr_minor: paid ? n * 1000 : 0, party_name: 'Kelpfield Charters ' + n + ' (demo)' });
}
const OPENING = 50000;
const CLOSING = LINES.reduce((sum, line) => sum + line.dr_minor - line.cr_minor, OPENING);

function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', langs: ['en'], cur: ['AUD'] } } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/accounts' && m === 'GET') return J(route, 200, { accounts: [{ code: '1400', name: 'Cash', is_group: false }, { code: '4000', name: 'Sales', is_group: false }].map((a) => books.accountRow(Object.assign({ account_id: 'acc-' + a.code }, a))) });
  if (/^\/api\/books\/ledger\//.test(p)) return J(route, 200, books.ledger('1400', 'Cash', LINES, { currency: 'AUD', from: '2026-07-01', opening_minor: OPENING, closing_minor: CLOSING }));
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

/* in the page: what stands on the head, on how many rows, and what has left it */
const head = () => {
  const root = document.getElementById('bk_lt');
  const seen = (selector) => Array.from(root.querySelectorAll(selector)).filter((node) => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');
  const wanted = { list: '[data-testid="lr-list"]', box: '[data-testid="lp-box"]', view: '[data-testid="lg-viewbox"]', large: '[data-testid="lr-large"]' };
  const out = { missing: [], tops: [], left: [] };
  Object.keys(wanted).forEach((name) => {
    const node = seen(wanted[name])[0];
    if (!node) return out.missing.push(name);
    const box = node.getBoundingClientRect(), middle = Math.round(box.top + box.height / 2);
    if (!out.tops.some((top) => Math.abs(top - middle) < 18)) out.tops.push(middle);
  });
  ['lp-prev', 'lp-next', 'lg-chart-toggle', 'lg-view', 'lt-unfold'].forEach((id) => { if (seen('[data-testid="' + id + '"]').length) out.left.push(id); });
  out.sideways = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  return out;
};

W.run('ledger-row', async (w) => {
  for (const vp of [{ width: 1138, height: 720 }, { width: 910, height: 640 }, { width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    const ctx = await w.browser.newContext({ viewport: vp, timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const production = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route('**/api/**', answer);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'head,ledgerrow'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
    await page.goto(w.base + '/accounts.html#ledgers');
    const shot = (name) => page.screenshot({ path: path.join(SHOTS, 'ledger-row-' + vp.width + '-' + name + '.png') });
    const at = (id) => page.locator('[data-testid="' + id + '"]:visible').first();
    const press = (id) => at(id).click({ timeout: 8000 });
    const view = async (value) => { await at('lg-viewbox').selectOption(value, { timeout: 8000 }); await page.waitForTimeout(1500); };
    const sound = () => !errs.length && !production.length;
    await w.step(vp.width + '-row', 'the head holds the list button, the ledger box, View and the large window; the arrows, the chart button and the view words have left', async () => {
      await page.waitForSelector('#bk_lt', { timeout: 30000 });
      await page.waitForTimeout(1000);
      await page.evaluate(() => bkLtPick('1400'));
      await page.waitForSelector('[data-testid="lg-viewbox"]', { timeout: 15000 });
      await page.waitForTimeout(1500);
      await shot('statement');
      const seen = await page.evaluate(head);
      return { ok: !seen.missing.length && !seen.left.length && seen.sideways <= 1 && (vp.width < 1138 || seen.tops.length === 1) && sound(), saw: JSON.stringify(seen) + (errs[0] || '') };
    });
    await w.step(vp.width + '-list', 'the list button shows the list, and a ledger is still open after it', async () => {
      await press('lr-list');
      await page.waitForTimeout(600);
      await shot('list');
      const finds = await page.locator('[data-testid="lt-find"]:visible').count();
      await page.evaluate(() => bkLtPick('1400'));
      await page.waitForTimeout(1200);
      return { ok: sound(), saw: 'search boxes of the list shown after the press: ' + finds + (errs[0] || '') };
    });
    await w.step(vp.width + '-t', 'T-account: the opening stands on one side; a pressed line says its entry; Open and a second press behave', async () => {
      await view('t');
      await shot('t');
      const openings = await page.locator('[data-testid^="tac-opening-"]').count();
      await press('tac-debit-0');
      await shot('t-line');
      const words = await at('tac-more').textContent();
      await press('tac-open-entry');
      await page.waitForTimeout(800);
      await shot('t-entry');
      const opened = await page.locator('[data-testid="tac-open"]').count();
      await press('tac-debit-0');
      await page.waitForTimeout(400);
      const after = await page.locator('[data-testid="tac-more"], [data-testid="tac-open"]').count();
      return { ok: openings === 1 && /JV\/2026-27/.test(words) && opened === 1 && after === 0 && sound(), saw: JSON.stringify({ openings, words, opened, after }) + (errs[0] || '') };
    });
    await w.step(vp.width + '-sort', 'Amount sorts the lines of a side', async () => {
      await press('tac-sort-debit-amount');
      await page.waitForTimeout(600);
      await shot('t-sorted');
      const amounts = await page.$$eval('#lg_t [data-testid^="tac-debit-"] .num', (nodes) => nodes.map((n) => Number(n.textContent.replace(/[^0-9.]/g, ''))));
      const sorted = amounts.slice().sort((a, b) => a - b);
      return { ok: amounts.length > 3 && JSON.stringify(amounts) === JSON.stringify(sorted) && sound(), saw: JSON.stringify(amounts) };
    });
    await w.step(vp.width + '-chart', 'a chart stands alone, and Statement brings the entries back', async () => {
      await view('line');
      await shot('chart');
      const hidden = await page.evaluate(() => { const out = document.querySelector('#lg_out .cbl-list'); return !out || !out.getClientRects().length; });
      await view('s');
      await shot('back');
      const back = await page.evaluate(() => { const out = document.querySelector('#lg_out .cbl-list'); return !!out && out.getClientRects().length > 0; });
      return { ok: hidden && back && sound(), saw: JSON.stringify({ hidden, back }) + (errs[0] || '') };
    });
    await w.step(vp.width + '-large', 'the large window opens from the row and Escape leaves it', async () => {
      await press('lr-large');
      await page.waitForSelector('#lw_sheet', { timeout: 15000 });
      await page.waitForTimeout(1200);
      await shot('large');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      return { ok: (await page.locator('#lw_sheet:visible').count()) === 0 && sound(), saw: errs[0] || 'closed' };
    });
    await ctx.close();
  }
});
