/* dues-credit-side-look.cjs - DUES-CREDIT-SIDE-1, PAINTED: the one-line Dues page (switch word "duesrow", on by default) with a customer who paid ahead, at 1366 and 390, the page's own code in a real browser
 * (Playwright, a stand-in API answering inside the page, nothing leaves the browser: every /api/** call is fulfilled by ctx.route).
 * Fresh made-up shop (A$): X paid 20.00 on a bill of 11.00 (balance -9.00), Y owes 11.00 not yet due, W owes 220.00 and is late. Proof (by hand): the foot of the list reads A$231.00 (W + Y, X never taken off);
 * one line under it says a customer paid A$9.00 ahead and it is not taken off; Show names X with that amount and Adjust, never Remind; X is not in the list of who owes; W's opened line has Remind.
 * The menu keeps one entry, Dues: the addresses of Receivables and Payables still open their side. At 390 the page does not scroll sideways. Pictures: e2e/shots/dues-credit-{dues,receivables}-{1366,390}.png
 * Run: node e2e/dues-credit-side-look.cjs
 */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const books = require('./lib/books-api.cjs');
const C = require('./lib/contract.cjs'); /* every answer this stand-in serves is held to the api's own shape (e2e/fixtures/web-api.contract.json) */
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const ages = (o) => Object.assign({ not_due: 0, d0_30: 0, d31_60: 0, over60: 0 }, o);
const PARTIES = [
  { party_id: 'w1', party_no: 'P-00001', name: 'Harbour Cafe Pty Ltd', side: 'customer', balance_minor: 22000, oldest_due: '2026-11-01', disputed_minor: 0, buckets: { not_due: 0, lt_6m: 22000 }, age_minor: ages({ d31_60: 22000 }), days_late: 43 },
  { party_id: 'x1', party_no: 'P-00003', name: 'Walk Customer 001 Pty Ltd', side: 'customer', balance_minor: -900, oldest_due: null, disputed_minor: 0, advance_minor: 900, buckets: { not_due: 0, lt_6m: 0 } },
  { party_id: 'y1', party_no: 'P-00004', name: 'Walk Customer 002 Pty Ltd', side: 'customer', balance_minor: 1100, oldest_due: '2026-12-20', disputed_minor: 0, buckets: { not_due: 1100, lt_6m: 0 }, age_minor: ages({ not_due: 1100 }), days_late: null }
];
const figure = (rows, key) => ({ count: rows.filter((one) => one.age_minor && one.age_minor[key]).length, minor: rows.reduce((sum, one) => sum + ((one.age_minor || {})[key] || 0), 0) });
const bands = (rows) => ({ not_due: figure(rows, 'not_due'), d0_30: figure(rows, 'd0_30'), d31_60: figure(rows, 'd31_60'), over60: figure(rows, 'over60') });
const none = { count: 0, minor: 0 };
const payList = (rows) => ({ money_minor: 0, cheques_counted: true, rows, next: null, held: [], tiles: { late: { count: rows.length, minor: rows.reduce((sum, one) => sum + one.amount_minor, 0) }, week: none, month: none, later: none } });
const J = (r, status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const answer = (rows, bills) => Object.assign(books.dues(rows, { asOf: '2026-12-14', currency: 'AUD' }), { currency: 'AUD', band_totals: bands(rows), pay_list: payList(bills) });
async function route(r, held) {
  const u = new URL(r.request().url()), p = u.pathname;
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Look Shop (made up)', currency_code: 'AUD', ledger_on: true } });
  if (p === '/api/books/health') return J(r, 200, books.health({ currency: 'AUD', waiting: [] }));
  if (p === '/api/books/dues') return J(r, 200, answer(held.parties, held.bills));
  if (p === '/api/books/party/w1/bills') return J(r, 200, { bills: [{ ref: 'w1', bill_no: 'INV-1', date: '2026-10-01', due_date: '2026-11-01', days_overdue: 43, band: 'd31_60', owed_minor: 22000, chit_id: 'ch-w1' }], total: 1 });
  if (p === '/api/books/accounts') return J(r, 200, { accounts: [] });
  if (p === '/api/books/todo') return J(r, 200, []);
  if (p.startsWith('/api/books')) return J(r, 404, { error: 'not served by this look harness', message: 'not served by this look harness' }); /* an error: the contract holds only answers that claim to be the api's (status below 400) */
  return J(r, 200, r.request().method() === 'GET' ? {} : { ok: true });
}
const tok = () => { const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return b({ alg: 'none' }) + '.' + b({ identity_id: 'ent-L', identity_type: 'entity', exp: 4102444800 }) + '.x'; };
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '');
    const f = (!rel || rel === 'index.html') ? path.join(ROOT, 'index.html') : path.join(PUB, rel);
    if (((!f.startsWith(PUB)) && f !== path.join(ROOT, 'index.html')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch(), threw = [];
  async function open(w, h, view, held) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route('**/api/**', (r) => route(C.wrap(r), held));
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); } catch (_) {} }, { token: tok(), role: 'entity', name: 'Look', entity: 'Look Shop' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => threw.push(e.message));
    await p.goto(base + '/accounts.html#' + view);
    await p.waitForSelector('[data-testid="duesrow-page"]', { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(600);
    return { ctx, p };
  }
  /* the room the head takes: thirty parties who owe, each overdue; how many rows are whole on 1138 x 674 (Athi, 26 Dec: "so we can get one more row") */
  for (const [w, h] of [[1138, 674], [390, 844]]) {
    for (const view of ['dues', 'receivables', 'payables']) {
      const pay = view === 'payables';
      const many = Array.from({ length: 30 }, (_, i) => ({ party_id: 'm' + i, party_no: 'P-' + (100 + i), name: 'Made-up Trader ' + (i + 1), side: pay ? 'supplier' : 'customer', balance_minor: pay ? -(5000 + i) : 5000 + i, oldest_due: '2026-11-01', disputed_minor: 0, age_minor: pay ? undefined : ages({ d31_60: 5000 + i }), days_late: pay ? null : 43 }));
      const bills = pay ? many.map((one, i) => ({ kind: 'bill', ref: 'q' + i, party_id: one.party_id, name: one.name, bill_no: 'MW-' + i, due_date: '2026-11-01', amount_minor: 5000 + i, after_minor: 0, tile: 'late' })) : [];
      const { ctx, p } = await open(w, h, view, { parties: many, bills });
      const seen = await p.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('[data-testid^="dues-m"]')), floor = window.innerHeight;
        const whole = rows.filter((row) => { const box = row.getBoundingClientRect(); return box.height > 0 && box.bottom <= floor && box.top >= 0; }).length;
        const side = document.querySelector('[data-testid="duesrow-side"]');
        const chosen = document.querySelector('[data-testid^="duesrow-side-"][aria-checked="true"]'); /* "Whose" is the one dropdown of the top row: its ticked choice is the side */
        return { rows: rows.length, whole, onTitle: !!(side && side.closest('.titlebar')), side: chosen ? chosen.getAttribute('data-value') : '' };
      });
      console.log('  ROWS ' + view + ' @' + w + 'x' + h + ': ' + seen.whole + ' whole, head on the title row ' + seen.onTitle);
      ok(seen.rows > 0 && seen.side === (pay ? 'pay' : 'rcv'), view + ' @' + w + ': the address opens its side of Dues with the lines (' + seen.side + ', ' + seen.rows + ')');
      /* Dues is the one entry for both sides; only a page opened by its old address keeps its own button, as every open view does (navIdsShown) */
      const entries = [];
      for (const id of ['receivables', 'payables']) if (await p.locator('[data-testid="acc-nav-' + id + '"]').count()) entries.push(id);
      ok(await p.locator('[data-testid="acc-nav-dues"]').count() === 1 && entries.join() === (view === 'dues' ? '' : view), view + ' @' + w + ': the menu has Dues and no entry for a side that is not the open view (' + entries.join() + ')');
      ok(await p.evaluate(() => document.documentElement.scrollWidth) <= w, view + ' @' + w + ': no sideways scroll with thirty parties');
      await p.screenshot({ path: path.join(SHOTS, 'dues-head-' + view + '-' + w + '.png') });
      await ctx.close();
    }
  }
  for (const [w, h] of [[1366, 900], [390, 844]]) {
    for (const view of ['dues', 'receivables']) {
      const { ctx, p } = await open(w, h, view, { parties: PARTIES, bills: [] });
      const tag = view + ' @' + w;
      const said = (id) => p.locator('[data-testid="' + id + '"]').first().textContent({ timeout: 5000 }).catch(() => '');
      const total = await said('duesrow-total');
      ok(/A\$231\.00/.test(total), tag + ': who owes adds to A$231.00, the money paid ahead not taken off: ' + total);
      const line = await said('duesrow-ahead');
      ok(/Paid ahead by a customer: A\$9\.00, not taken off here/.test(line), tag + ': the line says a customer paid A$9.00 ahead: ' + line.slice(0, 100));
      ok(await p.locator('[data-testid="dues-x1"]').count() === 0, tag + ': X, who paid ahead, is not listed among who owes');
      await p.locator('[data-testid="duesrow-ahead"] [data-ahead]').click();
      const list = p.locator('.duesrow .dr-foot ul');
      const shown = await list.textContent({ timeout: 5000 }).catch(() => '');
      ok(/Walk Customer 001/.test(shown) && /A\$9\.00/.test(shown) && /Adjust/.test(shown), tag + ': Show names X with A$9.00 and Adjust: ' + shown.slice(0, 100));
      ok(await list.locator('[data-remind]').count() === 0 && await p.locator('[data-testid="dues-remind-x1"]').count() === 0, tag + ': no Remind on X');
      await p.locator('[data-testid="dues-w1"]').first().click();
      await p.waitForSelector('[data-testid="dues-remind-w1"]', { timeout: 5000 }).catch(() => {});
      ok(await p.locator('[data-testid="dues-remind-w1"]').count() === 1, tag + ': the opened line of a late customer has Remind');
      ok(await p.evaluate(() => document.documentElement.scrollWidth) <= w, tag + ': no sideways scroll (scrollWidth ' + (await p.evaluate(() => document.documentElement.scrollWidth)) + ')');
      await p.screenshot({ path: path.join(SHOTS, 'dues-credit-' + view + '-' + w + '.png') });
      await ctx.close();
    }
  }
  ok(...C.finish());
  ok(threw.length === 0, 'no page error: ' + threw.slice(0, 2).join(' | '));
  await b.close(); srv.close();
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  XX crashed ' + e.stack); process.exit(1); });
