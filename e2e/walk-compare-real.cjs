#!/usr/bin/env node
/**
 * e2e/walk-compare-real.cjs — requirement 17 on a REAL api and database: the tax return and the bank's money compared, for a made-up AU business with entries in two years, at 1366 and 390, with pictures.
 *
 * OWNS      the hand figures below, written before any run, and the walk that reads them off the screen
 * CALLED BY toolset/sit-box-run.sh e2e --live (an api already started on the box; env API and SESS from its walk.env); skips itself without them
 * OWNER     cb-reports
 * CARD      14-accounting/books
 *
 * THE BOOKS (A$, all through the bank account; books begin 1 July 2025):
 *   10 Aug 2025 sale 1,000.00 + GST 100.00 · 20 Aug 2025 purchase 400.00 + GST 40.00 · 10 Nov 2025 sale 200.00 + GST 20.00
 *   10 Aug 2026 sale 1,500.00 + GST 150.00 · 20 Aug 2026 purchase 600.00 + GST 60.00 · 10 Nov 2026 sale 300.00 + GST 30.00
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const API = process.env.API, SESS = process.env.SESS;
if (!API || !SESS) {
  console.log('walk-compare-real: skipped, no live api named');
  process.exit(78);
}
if (/railway|vercel/i.test(API)) throw new Error('STOP: production is never a target');
const SHOTS = path.join(__dirname, 'shots');

/* HAND FIGURES, written before the run. Each line: the values of the columns shown, oldest first, then the change cells beside every column after the first */
const HAND = {
  /* quarters ending Jul-Sep 2026: Oct-Dec 25, Jan-Mar 26, Apr-Jun 26, Jul-Sep 26 */
  basQuarters: { G1: { values: ['220.00', '0.00', '0.00', '1,650.00'] }, '1A': { values: ['20.00', '0.00', '0.00', '150.00'] }, '1B': { values: ['0.00', '0.00', '0.00', '60.00'] }, 'GST to pay': { values: ['20.00', '0.00', '0.00', '90.00'], changes: ['-100.0%', /0\.00|0\.0%/, '+A$90.00'] } },
  /* year on year: Jul-Sep 25, Jul-Sep 26 */
  basYears: { G1: { values: ['1,100.00', '1,650.00'], changes: ['+50.0%'] }, '1A': { values: ['100.00', '150.00'], changes: ['+50.0%'] }, '1B': { values: ['40.00', '60.00'], changes: ['+50.0%'] }, 'GST to pay': { values: ['60.00', '90.00'], changes: ['+50.0%'] } },
  /* Jan-Mar 26 unticked: Oct-Dec 25, Apr-Jun 26, Jul-Sep 26 */
  basUnticked: { 'GST to pay': { values: ['20.00', '0.00', '90.00'], changes: ['-100.0%', '+A$90.00'] } },
  /* Jan-Mar 26, Apr-Jun 26, Jul-Sep 26, Oct-Dec 26 (still running: no change) */
  bankQuarters: { 'Balance on the first day': { values: ['880.00', '880.00', '880.00', '1,870.00'] }, 'Money in': { values: ['0.00', '0.00', '1,650.00', '330.00'] }, 'Money out': { values: ['0.00', '0.00', '660.00', '0.00'] }, 'Balance on the last day': { values: ['880.00', '880.00', '1,870.00', '2,200.00'], changes: [/0\.00|0\.0%/, '+112.5%', '–'] } },
  /* Apr-Jun 26 unticked: Jan-Mar 26, Jul-Sep 26, Oct-Dec 26 */
  bankUnticked: { 'Money in': { values: ['0.00', '1,650.00', '330.00'] }, 'Balance on the last day': { values: ['880.00', '1,870.00', '2,200.00'], changes: ['+112.5%', '–'] } }
};

/** runs in the page: each row of the named table as its cells */
const tableRows = (testid) => Array.from(document.querySelectorAll('[data-testid="' + testid + '"] tr')).map((row) => Array.from(row.cells).map((cell) => cell.textContent.trim()));

/** every hand line against the screen → the lines that differ */
function against(rows, hand) {
  return Object.keys(hand).map((words) => {
    const row = rows.filter((cells) => cells[0] === words || cells[0].indexOf(words + ' ') === 0)[0];
    if (!row) return words + ': no such line';
    const values = [row[1]].concat(row.slice(2).filter((_, at) => at % 2 === 0)), changes = row.slice(2).filter((_, at) => at % 2 === 1);
    const same = (seen, want) => (want instanceof RegExp ? want.test(seen) : seen.replace(/^A\$/, '') === want.replace(/^A\$/, ''));
    const want = hand[words];
    const ok = values.length === want.values.length && values.every((seen, at) => same(seen, want.values[at])) && (!want.changes || (changes.length === want.changes.length && changes.every((seen, at) => same(seen, want.changes[at]))));
    return ok ? '' : words + ': ' + JSON.stringify(row.slice(1));
  }).filter(Boolean);
}

/** pick one entry of a menu of the chooser; on a phone the choices stand behind one button */
async function pick(page, width, menu, value) {
  if (width < 620) {
    const list = page.locator('select[data-testid="' + menu + '"]');
    if (!(await list.isVisible())) await page.locator('[data-testid="cmp-sheet"]').click({ timeout: 10000 });
    await list.selectOption(value);
    return;
  }
  await page.locator('[data-testid="' + menu + '"]').click({ timeout: 10000 });
  await page.locator('[data-testid="' + menu + '-' + value + '"]').click({ timeout: 10000 });
}

W.run('compare-real', async (w) => {
  for (const vp of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    const ctx = await w.browser.newContext({ viewport: vp, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const asked = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route(/\/(api\/|health)/, async (r) => {
      const u = new URL(r.request().url());
      if (/events\/stream/.test(u.pathname)) return r.abort();
      const headers = Object.assign({}, r.request().headers());
      delete headers.origin;
      delete headers.referer;
      headers['x-device-id'] = 'walk-compare-device'; /* the session was made for this device (SEC-113) */
      const got = await r.fetch({ url: API + u.pathname + u.search, headers });
      if (got.status() >= 500) asked.push(got.status() + ' ' + u.pathname + u.search);
      if (/books\/(returns|trial-balance)/.test(u.pathname)) asked.push(u.pathname.replace('/api/books/', '') + u.search);
      return r.fulfill({ response: got });
    });
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s); localStorage.setItem('cb_books_form', 'compare'); } catch (_) {} }, SESS);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String((e && e.message) || e)));

    /** one step: do it, wait for the table to hold the hand figures, say what differs; a page error is a failure */
    const step = (name, words, table, hand, act) => w.step(vp.width + '-' + name, words + ', at ' + vp.width, async () => {
      let differ = ['not reached'], said = '';
      try {
        await act();
        for (let n = 0; n < 40 && differ.length; n += 1) {
          await page.waitForTimeout(500);
          differ = against(await page.evaluate(tableRows, table), hand);
        }
      } catch (missed) {
        said = String(missed.message).split('\n')[0];
      }
      await page.screenshot({ path: path.join(SHOTS, 'real-' + name + '-' + vp.width + '.png'), fullPage: true });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      return { ok: !differ.length && !said && !errs.length && wide <= 1, saw: JSON.stringify({ differ, said, errs, wide, asked: asked.slice(-2) }) };
    });

    await step('bas-quarters', 'The BAS over four quarters ending Jul-Sep 2026', 'rov-table', HAND.basQuarters, async () => {
      await page.goto(w.base + '/accounts.html#gstclose');
      await page.waitForSelector('[data-testid="cmp-row"]', { timeout: 40000 });
      await pick(page, vp.width, 'cmp-by', 'quarter');
      await pick(page, vp.width, 'cmp-ending', '2026-Q1');
    });
    await step('bas-years', 'The BAS year on year: Jul-Sep 2026 beside Jul-Sep 2025', 'rov-table', HAND.basYears, () => pick(page, vp.width, 'cmp-by', 'yoy'));
    await step('bas-unticked', 'The BAS by quarters with Jan-Mar 2026 unticked', 'rov-table', HAND.basUnticked, async () => {
      await pick(page, vp.width, 'cmp-by', 'quarter');
      await page.waitForTimeout(2000);
      await pick(page, vp.width, 'cmp-hide', '2026-01-01');
    });
    await step('bank-quarters', 'Picked in the Report list: the bank by quarters ending today', 'bko-table', HAND.bankQuarters, () => pick(page, vp.width, 'cmp-report', 'bank'));
    await step('bank-unticked', 'The bank with Apr-Jun 2026 unticked', 'bko-table', HAND.bankUnticked, () => pick(page, vp.width, 'cmp-hide', '2026-04-01'));
    await w.step(vp.width + '-reload', 'A reload comes back to the bank comparison with Bank marked; the menu\'s Bank opens the Bank page, at ' + vp.width, async () => {
      await page.reload();
      await page.waitForSelector('[data-testid="bko-table"]', { timeout: 40000 }).catch(() => {});
      const title = (await page.locator('#title').textContent()).trim();
      const marked = await page.evaluate(() => Array.from(document.querySelectorAll('#nav .nav-btn.active')).map((button) => button.dataset.view));
      const address = await page.evaluate(() => location.hash);
      await page.screenshot({ path: path.join(SHOTS, 'real-reload-' + vp.width + '.png') });
      await page.evaluate(() => document.querySelector('#nav .nav-btn[data-view="bank"]').click());
      await page.waitForTimeout(2500);
      const after = await page.evaluate(() => ({ hash: location.hash, compare: !!document.querySelector('[data-testid="bko"]') }));
      return { ok: title === 'Bank, money in and out' && address === '#bankmoves' && marked.join() === 'bank' && after.hash === '#bank' && !after.compare && !errs.length, saw: JSON.stringify({ title, address, marked, after, errs }) };
    });
    await ctx.close();
  }
});
