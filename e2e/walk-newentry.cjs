#!/usr/bin/env node
/**
 * e2e/walk-newentry.cjs — NEW ENTRY, WALKED with the word "newentry" on: all the questions of a kind on one screen, the server's lines under them, one Save.
 *
 * OWNS      1366×768 and 390×844, cream and dark: pick a kind, answer, see the lines, Save; the typed 1,234.50 leaves as 123450 minor units; a preview the server cannot read says so
 *           in words and Save stays shut; the page's own sentence comes through the string layer tx(); AA contrast (4.5:1) on the new parts; no sideways scroll; no page error.
 * MIN walk
 * MIN cream-and-dark-1366-390
 * MIN aa-contrast
 * MIN could-not-read-words (a preview the server cannot read shows the server's sentence)
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · the PR's CI walk
 * OWNER     cb-accounting
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * ID        BKS001
 * Which api: a STAND-IN answering in the page (e2e/lib/books-api.cjs; a route with no builder here answers with the contract's own example).
 *   node e2e/walk-newentry.cjs
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const { measure } = require('./lib/theme-measure.cjs');
const J = C.json;
const SHOTS = path.join(__dirname, 'shots');
const UNREAD = 'The books could not be read just now.';
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };
const EVENTS = books.eventsAnswer({ events: [{ kind: 'expense', words: 'I paid an expense', band: 'out', fields: [
  { key: 'class', kind: 'pick', pick: 'expense_class', options: [{ v: 'rent', l: 'Rent' }], required: true }, { key: 'amount', kind: 'amount', required: true }, { key: 'date', kind: 'date' }] }] });
const LINES = { balanced: true, voucher: { series: 'PV', type: 'Payment' }, refusals: [], warnings: [], lines: [
  { code: '6010', ledger: 'Rent', dr_minor: 123450, cr_minor: 0, type: 'nominal', rule: 'Dr expenses and losses' }, { code: '1410', ledger: 'Bank', dr_minor: 0, cr_minor: 123450, type: 'real', rule: 'Cr what goes out' }] };

function answer(r, state) {
  const q = r.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD' } });
  if (p === '/api/books/health') return J(r, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/may') return J(r, 200, books.may({ owner: true }));
  if (p === '/api/books/events' && m === 'GET') return J(r, 200, EVENTS);
  if (p === '/api/books/preview') { state.asked.push(q.postDataJSON()); return state.unread ? J(r, 500, books.refusal(UNREAD)) : J(r, 200, LINES); }
  if (p === '/api/books/events' && m === 'POST') state.saved.push(q.postDataJSON());
  if (p === '/api/books/accounts') return J(r, 200, { accounts: [] });
  const fallback = example(m + ' ' + p);
  if (fallback) return J(r, 200, fallback);
  state.unserved.add(m + ' ' + p);
  return J(r, 404, { error: 'not found' });
}

/** open the sheet on the expense kind */
async function toQuestions(page, w) {
  await page.goto('about:blank');
  await page.goto(w.base + '/accounts.html#daybook');
  await page.waitForFunction(() => typeof window.enOpen === 'function' && !!window.enPick && window.enPick.routed === true, null, { timeout: 30000 }); /* both parts are there: the entry sheet, and the one invoice form that takes its own kinds (app/books-doc.js routeEntry) */
  await page.evaluate(() => { window.enOpen(); });
  /* nothing chosen opens the journal's two lines; the kind is chosen from the dropdown on the title line */
  await page.locator('[data-testid="enx-kind"]').click();
  await page.locator('[data-testid="enx-kind-expense"]').click();
  await page.waitForSelector('[data-testid="enx"]', { timeout: 10000 });
}
async function fill(page) {
  await page.selectOption('[data-testid="en-f-class"]', 'rent');
  await page.locator('#en-f-amount').fill('1,234.50');
  await page.locator('#en-f-amount').blur();
}
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

W.run('newentry', async (w) => {
  for (const vp of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    for (const theme of ['cream', 'dark']) {
      const tag = vp.width + '-' + theme;
      const state = { asked: [], saved: [], unserved: new Set(), unread: false };
      const ctx = await w.browser.newContext({ viewport: vp, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
      await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
      await ctx.route('**/api/**', (r) => answer(r, state));
      await ctx.addInitScript(([s, t]) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'newentry'); localStorage.setItem('cb_theme', t); } catch (_) {} }, [JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')), theme]);
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
      const shot = (n) => page.screenshot({ path: path.join(SHOTS, 'newentry-' + tag + '-' + n + '.png') }).catch(() => {});

      await w.step(tag + '-ask', 'all the questions of an expense on one screen; nothing is asked of the server before the answers; the waiting sentence comes through tx(); contrast AA', async () => {
        await toQuestions(page, w);
        const fields = (await page.locator('[data-testid="en-f-class"]').count()) + (await page.locator('#en-f-amount').count()) + (await page.locator('[data-testid="en-f-date"]').count());
        const wait = await page.locator('[data-testid="enx-wait"]').innerText();
        const marked = await page.evaluate(() => { const plain = window.tx; window.tx = (s) => '«' + plain(s) + '»'; window.enPaint(); const said = document.querySelector('[data-testid="enx-wait"]').textContent; window.tx = plain; window.enPaint(); return said; });
        const low = (await page.evaluate(measure)).filter((e) => /enx|en-/.test(e.html) && !e.grad && e.ratio < e.need).map((e) => e.text + ' ' + e.ratio);
        await shot('1-ask');
        return { ok: fields === 3 && /Answer the questions/.test(wait) && /^«.*»$/.test(marked) && state.asked.length === 0 && !low.length && (await sideways(page)) <= 1 && !errs.length,
          saw: 'fields ' + fields + ' · waits "' + wait + '" · through tx "' + marked.slice(0, 40) + '" · previews ' + state.asked.length + ' · low contrast ' + (low.join(' | ') || 'none') + (errs.length ? ' · error ' + errs[0].slice(0, 120) : '') };
      });

      await w.step(tag + '-save', 'answered: the server\'s two lines under the questions, and Save sends 1,234.50 as 123450 minor units once', async () => {
        await fill(page);
        await page.waitForSelector('[data-testid="en-pline-6010"]', { timeout: 10000 });
        const low = (await page.evaluate(measure)).filter((e) => /enx|en-/.test(e.html) && !e.grad && e.ratio < e.need).map((e) => e.text + ' ' + e.ratio);
        const wide = await sideways(page);
        await shot('2-lines');
        await page.locator('[data-testid="en-save"]').click({ timeout: 8000 });
        await page.waitForSelector('[data-testid="en-saved"], [data-testid="en-held"]', { timeout: 10000 });
        const sent = state.saved[0] || {};
        return { ok: state.saved.length === 1 && sent.amount_minor === 123450 && sent.event === 'expense' && sent.class === 'rent' && !low.length && wide <= 1 && !errs.length,
          saw: 'saves ' + state.saved.length + ' · sent ' + JSON.stringify(sent).slice(0, 160) + ' · sideways ' + wide + ' · low contrast ' + (low.join(' | ') || 'none') + (errs.length ? ' · error ' + errs[0].slice(0, 120) : '') };
      });

      await w.step(tag + '-unread', 'the server cannot read the books: its sentence is on the screen and Save cannot be pressed', async () => {
        state.unread = true; state.saved.length = 0;
        await toQuestions(page, w);
        await fill(page);
        await page.waitForFunction((want) => document.body.innerText.includes(want), UNREAD, { timeout: 10000 }).catch(() => {});
        const said = await page.evaluate((want) => document.body.innerText.includes(want), UNREAD);
        const open = await page.locator('[data-testid="en-save"]:not([disabled])').count();
        await shot('3-unread');
        return { ok: said && open === 0 && state.saved.length === 0 && !errs.length, saw: 'sentence shown ' + said + ' · Save open ' + open + (errs.length ? ' · error ' + errs[0].slice(0, 120) : '') };
      });

      if (state.unserved.size) console.log('not served (' + tag + '): ' + [...state.unserved].join(' , '));
      await ctx.close();
    }
  }
});
