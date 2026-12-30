#!/usr/bin/env node
/**
 * e2e/walk-compare-bas-bank.cjs — requirement 17, part 2: the BAS and "Bank, money in and out" compared through the reports' one chooser, at 1366 and 390, with pictures.
 *
 * OWNS      the pictures and the checks of books-returns-over.js and books-bank-over.js on hand figures
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-reports
 * CARD      14-accounting/books
 * Which api: a STAND-IN answering in the page. /config.js is answered by this walk; any request to a production host is aborted and fails the run.
 *   node e2e/walk-compare-bas-bank.cjs
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;
const SHOTS = path.join(__dirname, 'shots');
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };

/* HAND FIGURES, cents. Two returns: the earlier one lodged and agreeing (net 60.00), the later one open (net 20.00), so what is to pay falls by 40.00, 66.7% */
const BOX = (tax) => [{ code: '1A', label: 'GST on sales', amount_minor: tax }, { code: '1B', label: 'GST on purchases', amount_minor: 0 }];
const PERIODS = [{ period: '2025-Q1', label: 'Jul – Sep 2025', start: '2025-07-01', end: '2025-09-30', closed: true }, { period: '2025-Q2', label: 'Oct – Dec 2025', start: '2025-10-01', end: '2025-12-31', closed: false }];
const RETURN = { currency: 'AUD', pack: 'AU', form: 'BAS', name: 'Business activity statement', short: 'BAS', authority: 'ATO', portal: 'Online services for business', prepared: 'Prepared, not lodged', asked: {}, periods: PERIODS, period: PERIODS[1], boxes: BOX(2000), payable_minor: 2000, refund_minor: 0, net_minor: 2000, notes: [], cite: '' };
const MOVED = (minor, bp) => ({ change_minor: minor, change_bp: bp });
const BY_RETURN = { columns: [
  Object.assign({ lodged: { closed_at: '2025-10-21T02:00:00Z', net_minor: 6000 }, boxes: BOX(6000), net_minor: 6000, boxes_note: 'agreed' }, PERIODS[0]),
  Object.assign({ lodged: null, boxes: BOX(2000), net_minor: 2000, box_changes: { '1A': MOVED(-4000, -6667), '1B': MOVED(0, 0) }, net_change_minor: -4000, net_change_bp: -6667 }, PERIODS[1])
] };
/* one bank account over three quarters: 1,100.00 in and 440.00 out, then 220.00 in, then nothing: the last day stands at 660.00, 880.00, 880.00 */
const LINE = (key, better, figures, changes, percents) => ({ key, better, figures_minor: figures, change_minor: changes, change_bp: percents });
const BANK = {
  columns: [['2025-07-01', '2025-09-30'], ['2025-10-01', '2025-12-31'], ['2026-01-01', '2026-03-31']].map(([from, to]) => ({ from, to, partial: false })),
  accounts: [{ code: '1100', name: 'Business bank account', lines: [
    LINE('opening', null, [0, 66000, 88000], [null, 66000, 22000], [null, null, 3333]),
    LINE('in', true, [110000, 22000, 0], [null, -88000, -22000], [null, -8000, -10000]),
    LINE('out', false, [44000, 0, 0], [null, -44000, 0], [null, -10000, null]),
    LINE('closing', true, [66000, 88000, 88000], [null, 22000, 0], [null, 3333, 0])
  ] }]
};

const asked = [];
function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', langs: ['en'], cur: ['AUD'] } } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/returns') {
    asked.push(u.search);
    return J(route, 200, u.searchParams.get('count') ? Object.assign({ by_period: BY_RETURN }, RETURN) : RETURN);
  }
  if (p === '/api/books/trial-balance' && u.searchParams.get('moves')) {
    asked.push(u.search);
    return J(route, 200, { currency: 'AUD', asOf: '2026-03-31', rows: [], total_dr_minor: 0, total_cr_minor: 0, balanced: true, bank_moves: BANK });
  }
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

/** pick one entry of a menu of the chooser; on a phone the choices stand behind one button */
async function pick(page, width, menu, value) {
  if (width < 620) {
    const list = page.locator('select[data-testid="' + menu + '"]');
    if (!(await list.isVisible())) await page.locator('[data-testid="cmp-sheet"]').click({ timeout: 8000 });
    await list.selectOption(value);
    return;
  }
  await page.locator('[data-testid="' + menu + '"]').click({ timeout: 8000 });
  await page.locator('[data-testid="' + menu + '-' + value + '"]').click({ timeout: 8000 });
}

/** runs in the page: each row of the named table as its cells, joined */
const tableRows = (testid) => Array.from(document.querySelectorAll('[data-testid="' + testid + '"] tr')).map((row) => Array.from(row.cells).map((cell) => cell.textContent.trim()).join(' | '));
const sideways = () => document.documentElement.scrollWidth - window.innerWidth;

W.run('compare-bas-bank', async (w) => {
  for (const vp of [{ width: 1366, height: 700 }, { width: 390, height: 844 }]) {
    const ctx = await w.browser.newContext({ viewport: vp, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const production = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route('**/api/**', answer);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'compare'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
    const fine = () => !errs.length && !production.length;
    await w.step(vp.width + '-bas', 'The BAS by quarters: the lodged column with its date, what is to pay 60.00 then 20.00 with its change, at ' + vp.width, async () => {
      await page.goto(w.base + '/accounts.html#gstclose');
      await page.waitForSelector('[data-testid="cmp-row"]', { timeout: 30000 });
      await pick(page, vp.width, 'cmp-by', 'quarter');
      await page.waitForSelector('[data-testid="rov-table"]', { timeout: 15000 }).catch(async (missed) => {
        const shown = await page.locator('#bk_body').innerText().catch(() => '');
        throw new Error('no table · asked ' + JSON.stringify(asked.slice(-3)) + ' · errors ' + JSON.stringify(errs) + ' · page ' + JSON.stringify(shown.slice(0, 500)) + ' · ' + String(missed.message).split('\n')[0]);
      });
      await page.screenshot({ path: path.join(SHOTS, 'compare-bas-' + vp.width + '.png') });
      const rows = await page.evaluate(tableRows, 'rov-table');
      const net = rows.filter((row) => /^GST to pay/.test(row))[0] || '';
      const why = await page.locator('[data-testid="rov-why"]').allTextContents();
      const wide = await page.evaluate(sideways);
      return { ok: /60\.00.*20\.00.*66/.test(net) && /Lodged/.test(rows[0] || '') && why.length === 1 && /agree with what was lodged/.test(why[0]) && wide <= 1 && fine(), saw: JSON.stringify({ asked: asked[asked.length - 1], net, head: rows[0], why, wide, error: errs[0] }) };
    });
    await w.step(vp.width + '-bank', 'Picked in the Report list: the bank account, four lines by hand over three quarters, at ' + vp.width, async () => {
      await pick(page, vp.width, 'cmp-report', 'bank');
      await page.waitForSelector('[data-testid="bko-table"]', { timeout: 15000 });
      await page.screenshot({ path: path.join(SHOTS, 'compare-bank-' + vp.width + '.png') });
      const rows = await page.evaluate(tableRows, 'bko-table');
      const money = rows.filter((row) => /^Money in/.test(row))[0] || '';
      const last = rows.filter((row) => /^Balance on the last day/.test(row))[0] || '';
      const title = await page.locator('#title').textContent();
      const wide = await page.evaluate(sideways);
      return { ok: /1,100\.00.*220\.00.*0\.00/.test(money) && /660\.00.*880\.00.*880\.00/.test(last) && title.trim() === 'Bank, money in and out' && wide <= 1 && fine(), saw: JSON.stringify({ asked: asked[asked.length - 1], money, last, title, wide, error: errs[0] }) };
    });
    await w.step(vp.width + '-ticks', 'A period unticked in "Show" is asked to be left out, and the box says the change is from the one shown before, at ' + vp.width, async () => {
      await pick(page, vp.width, 'cmp-hide', '2025-07-01');
      await page.waitForFunction(() => /2 of 3 shown/.test(document.querySelector('[data-testid="bko"]').textContent), null, { timeout: 15000 });
      const last = asked[asked.length - 1];
      return { ok: /hide=2025-07-01/.test(last) && fine(), saw: JSON.stringify({ asked: last, error: errs[0] }) };
    });
    await w.step(vp.width + '-reload', 'A reload comes back to the bank comparison under its own address with Bank marked; the menu\'s Bank opens the Bank page, at ' + vp.width, async () => {
      await page.reload();
      await page.waitForSelector('[data-testid="bko-table"]', { timeout: 30000 });
      const title = (await page.locator('#title').textContent()).trim();
      const marked = await page.evaluate(() => Array.from(document.querySelectorAll('#nav .nav-btn.active')).map((button) => button.dataset.view));
      const address = await page.evaluate(() => location.hash);
      return { ok: title === 'Bank, money in and out' && address === '#bankmoves' && marked.join() === 'bank' && fine(), saw: JSON.stringify({ title, address, marked, error: errs[0] }) };
    });
    await ctx.close();
  }
});
