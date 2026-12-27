#!/usr/bin/env node
/**
 * e2e/walk-ledger-window-one.cjs — the smallest ledger by hand: 1300 Customers with ONE credit entry of 500.00 on 9 October 2026, at 1366 and 390, with pictures.
 *
 * OWNS      the side switch with its counts and the month arrows on the window's top line; the one figure in the list, the count and the calendar
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-finance
 * CARD      14-accounting/books
 * Which api: a STAND-IN answering in the page; /config.js is answered by this walk; any request to a production host is aborted and fails the run.
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;
const SHOTS = path.join(__dirname, 'shots');
const WIDTHS = [{ width: 1366, height: 768 }, { width: 390, height: 844 }];
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };

/* HAND FIGURES: one receipt of 500.00, so Debit holds 0 entries, Credit 1; the count and the total say 500.00; only 9 October is in the list */
const LINES = [{ date: '2026-10-09', what: 'Money received', ref: 'RV/1', dr_minor: 0, cr_minor: 50000, party_name: 'Acme Cafe' }];
const ROW = { code: '1300', name: 'Customers', role: 'x', amount_minor: 50000, prior_minor: 0, change_bp: 0, share_bp: 10000, prior_share_bp: null };
const PL = {
  currency: 'AUD', from: '2026-07-01', to: '2026-11-30', income: [], expense: [], total_income_minor: 0, total_expense_minor: 50000, profit_minor: -50000, profit_share_bp: 0, total_income_share_bp: 0, total_expense_share_bp: 10000,
  period: { preset: 'ytd', step: 0, can_next: false, from: '2026-07-01', to: '2026-11-30' }, presets: [{ id: 'ytd', label: 'This year to date' }], compare: null,
  by_line: { income: [], expense: [{ line: 'other', label: 'Other expenses', side: 'expense', amount_minor: 50000, prior_minor: 0, change_bp: 0, share_bp: 10000, accounts: [ROW] }] }
};

function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD' } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/pl') return J(route, 200, PL);
  if (/^\/api\/books\/ledger\//.test(p)) return J(route, 200, books.ledger('1300', 'Customers', LINES, { currency: 'AUD', closing_minor: -50000 }));
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

const stands = (page) => page.evaluate(() => {
  const node = document.getElementById('lw_sheet'), words = (sel) => [...node.querySelectorAll(sel)].map((one) => one.textContent.replace(/\s+/g, ' ').trim());
  const head = node.querySelector('.lw-bar').getBoundingClientRect();
  return { sides: words('[data-testid="ledger-window-side"]'), month: words('[data-testid="ledger-window-month"]')[0] || '', count: words('[data-testid="ledger-window-count"]')[0] || '', rows: words('[data-testid="ledger-window-row"]'),
    onTop: [...node.querySelectorAll('.lw-turn')].every((one) => { const box = one.getBoundingClientRect(); return box.top >= head.top - 1 && box.bottom <= head.bottom + 1 && box.width > 0; }),
    lit: [...node.querySelectorAll('[data-cbcal-day][aria-selected="true"]')].map((one) => one.dataset.cbcalDay), sideways: document.documentElement.scrollWidth - window.innerWidth };
});

W.run('ledger-window-one', async (w) => {
  for (const vp of WIDTHS) {
    const ctx = await w.browser.newContext({ viewport: vp, locale: 'en', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const production = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route('**/api/**', answer);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'ledgerwin,ledgergroup'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
    const verdict = (ok, saw) => { if (production.length) throw new Error('a request went to a production host'); return { ok: ok && !errs.length, saw: JSON.stringify(saw) + (errs.length ? ' error ' + errs[0].slice(0, 120) : '') }; };
    const step = (id, words, run) => w.step(vp.width + '-' + id, words + ' at ' + vp.width, async () => { const out = await run(); await page.waitForTimeout(500); await page.screenshot({ path: path.join(SHOTS, 'ledger-window-one-' + vp.width + '-' + id + '.png') }); return out; });

    await step('1-opened', 'opens on Credit: Debit 0, Credit 1, one line of 500.00, the sides on the top line', async () => {
      await page.goto(w.base + '/accounts.html#pl');
      await page.waitForSelector('[data-testid="pl-table"]', { timeout: 30000 });
      await page.locator('[data-testid="pl-table"] button.bk-dl', { hasText: 'Customers' }).first().click({ timeout: 8000 });
      await page.waitForSelector('[data-testid="ledger-window-row"]', { timeout: 15000 });
      await page.waitForTimeout(600);
      const seen = await stands(page);
      return verdict(seen.sides.join('|') === 'Debit · 0|Credit · 1' && seen.rows.length === 1 && /500\.00/.test(seen.rows[0]) && /500\.00/.test(seen.count) && seen.onTop && seen.sideways <= 1, seen);
    });
    await step('1b-chosen-side', 'the chosen side is marked: filled unlike the other, and said to a screen reader', async () => {
      const looks = await page.evaluate(() => [...document.querySelectorAll('#lw_sheet [data-testid="ledger-window-side"]')].map((one) => ({ words: one.textContent, pressed: one.getAttribute('aria-pressed'), fill: getComputedStyle(one).backgroundColor, weight: getComputedStyle(one).fontWeight })));
      return verdict(looks.length === 2 && looks[0].pressed === 'false' && looks[1].pressed === 'true' && looks[0].fill !== looks[1].fill && looks[1].fill !== 'rgba(0, 0, 0, 0)' && +looks[1].weight > +looks[0].weight, looks);
    });
    await step('2-line-chosen','the line chosen lights 9 October in the calendar', async () => {
      await page.locator('#lw_sheet .lw-row[data-day="2026-10-09"]').click({ timeout: 8000 });
      await page.waitForTimeout(600);
      const seen = await stands(page);
      return verdict(seen.lit.join() === '2026-10-09', seen);
    });
    await step('3-month-back', 'the month arrow goes to October and Credit still counts that one entry', async () => {
      const before = (await stands(page)).month;
      for (let press = 0; press < 12 && !/Oct 2026/.test((await stands(page)).month); press++) { await page.locator('[data-testid="ledger-window-month-before"]').click({ timeout: 8000 }); await page.waitForTimeout(300); }
      const seen = await stands(page);
      return verdict(/Oct 2026/.test(seen.month) && seen.sides.join('|') === 'Debit · 0|Credit · 1' && seen.rows.length === 1 && /500\.00/.test(seen.count), Object.assign({ before }, seen));
    });
    await step('4-other-side', 'Debit holds nothing: no line, no figure left over from Credit', async () => {
      await page.locator('[data-testid="ledger-window-side"]', { hasText: 'Debit' }).click({ timeout: 8000 });
      await page.waitForTimeout(600);
      const seen = await stands(page);
      return verdict(seen.rows.length === 0 && !/500\.00/.test(seen.count) && seen.sideways <= 1, seen);
    });
    await ctx.close();
  }
});
