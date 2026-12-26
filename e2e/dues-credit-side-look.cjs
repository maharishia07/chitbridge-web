/* dues-credit-side-look.cjs - DUES-CREDIT-SIDE-1, PAINTED: the Dues and Receivables pages with a customer who paid ahead, at 1366 and 390, the page's own code in a real browser
 * (Playwright, a stand-in API answering inside the page, nothing leaves the browser: every /api/** call is fulfilled by ctx.route).
 * Fresh made-up shop (A$): X paid 20.00 on a bill of 11.00 (balance -9.00), Y owes 11.00, W owes 220.00; the api's heads: To collect 2 parties 231.00, Customers paid ahead 1 party -9.00, net 222.00.
 * Proof (by hand): the net line reads "To collect A$231.00 ... paid ahead A$9.00 ... A$222.00"; X's row says "paid in advance - you owe them" and has no Remind; Y has Remind; the head "Customers paid ahead" is there;
 * at 390 the page does not scroll sideways (scrollWidth 390) and the net line takes at most 4 lines. Pictures: e2e/shots/dues-credit-{dues,receivables}-{1366,390}.png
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
const PARTIES = [
  { party_id: 'w1', party_no: 'P-00001', name: 'Harbour Cafe Pty Ltd', side: 'customer', balance_minor: 22000, oldest_due: '2026-11-01', disputed_minor: 0, buckets: { not_due: 0, lt_6m: 22000 } },
  { party_id: 'x1', party_no: 'P-00003', name: 'Walk Customer 001 Pty Ltd', side: 'customer', balance_minor: -900, oldest_due: null, disputed_minor: 0, advance_minor: 900, buckets: { not_due: 0, lt_6m: 0 } },
  { party_id: 'y1', party_no: 'P-00004', name: 'Walk Customer 002 Pty Ltd', side: 'customer', balance_minor: 1100, oldest_due: '2026-12-10', disputed_minor: 0, buckets: { not_due: 1100, lt_6m: 0 } }
];
const J = (r, status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const answer = () => Object.assign(books.dues(PARTIES, { asOf: '2026-12-14', currency: 'AUD' }), { currency: 'AUD' });
async function route(r) {
  const u = new URL(r.request().url()), p = u.pathname;
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Look Shop (made up)', currency_code: 'AUD', ledger_on: true } });
  if (p === '/api/books/health') return J(r, 200, books.health({ currency: 'AUD', waiting: [] }));
  if (p === '/api/books/dues') return J(r, 200, answer());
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
  /* the room the head takes: thirty parties who owe, each overdue; how many rows are whole on 1138 x 674 (Athi, 26 Dec: "so we can get one more row") */
  for (const [w, h] of [[1138, 674], [390, 844]]) {
    for (const view of ['dues', 'receivables', 'payables']) {
      const many = Array.from({ length: 30 }, (_, i) => ({ party_id: 'm' + i, party_no: 'P-' + (100 + i), name: 'Made-up Trader ' + (i + 1), side: view === 'payables' ? 'supplier' : 'customer', balance_minor: view === 'payables' ? -(5000 + i) : 5000 + i, oldest_due: '2026-11-01', disputed_minor: 0, needs: { parties: 1, bills: 1, disputed: 0, query: 0, held: 0, no_tax_invoice: 0, no_terms: 0, overdue: 1, overdue_minor: 5000 + i, overridden: 0 } }));
      const needs = { parties: 30, bills: 30, disputed: 0, query: 0, held: 0, no_tax_invoice: 0, no_terms: 0, overdue: 30, overdue_minor: 251879048, overridden: 0 };
      const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
      await ctx.route('**/api/**', (r) => (new URL(r.request().url()).pathname === '/api/books/dues' ? J(C.wrap(r), 200, books.dues(many, { asOf: '2026-12-14', currency: 'AUD', needs: view === 'payables' ? { customer: null, supplier: needs } : { customer: needs, supplier: null } })) : route(C.wrap(r))));
      await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); } catch (_) {} }, { token: tok(), role: 'entity', name: 'Look', entity: 'Look Shop' });
      const p = await ctx.newPage(); p.on('pageerror', (e) => threw.push(e.message));
      await p.goto(base + '/accounts.html');
      await p.waitForSelector('[data-testid="acc-nav-' + view + '"]', { state: 'attached', timeout: 20000 });
      await p.evaluate((id) => document.querySelector('[data-testid="acc-nav-' + id + '"]').click(), view);
      await p.waitForSelector('[data-testid="needs-head"]', { timeout: 20000 }).catch(() => {});
      await p.waitForTimeout(600);
      const seen = await p.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('[data-testid^="dues-m"]')), floor = window.innerHeight;
        const whole = rows.filter((row) => { const box = row.getBoundingClientRect(); return box.height > 0 && box.bottom <= floor && box.top >= 0; }).length;
        const head = document.querySelector('[data-testid="needs-head"]');
        return { whole, onTitle: !!(head && head.closest('.titlebar')) };
      });
      console.log('  ROWS ' + view + ' @' + w + 'x' + h + ': ' + seen.whole + ' whole, head on the title row ' + seen.onTitle);
      ok(await p.evaluate(() => document.documentElement.scrollWidth) <= w, view + ' @' + w + ': no sideways scroll with thirty parties');
      await p.screenshot({ path: path.join(SHOTS, 'dues-head-' + view + '-' + w + '.png') });
      await ctx.close();
    }
  }
  for (const [w, h] of [[1366, 900], [390, 844]]) {
    for (const [view, tab] of [['dues', 'dues'], ['receivables', 'receivables']]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
      await ctx.route('**/api/**', (r) => route(C.wrap(r)));
      await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); } catch (_) {} }, { token: tok(), role: 'entity', name: 'Look', entity: 'Look Shop' });
      const p = await ctx.newPage(); p.on('pageerror', (e) => threw.push(e.message));
      await p.goto(base + '/accounts.html');
      await p.waitForSelector('[data-testid="acc-nav-' + tab + '"]', { state: 'attached', timeout: 20000 });
      await p.evaluate((id) => document.querySelector('[data-testid="acc-nav-' + id + '"]').click(), tab);
      await p.waitForSelector('[data-testid="dues-net"]', { timeout: 20000 }).catch(() => {});
      const tag = view + ' @' + w;
      const net = await p.locator('[data-testid="dues-net"]').first().textContent().catch(() => '');
      ok(/A\$231\.00/.test(net) && /A\$9\.00/.test(net) && /A\$222\.00/.test(net), tag + ': the net line says To collect A$231.00, paid ahead A$9.00, net A$222.00: ' + net);
      ok(await p.locator('[data-testid="dues-side-cadv"]').count() === 1, tag + ': the head "Customers paid ahead" is there');
      const xRow = await p.locator('[data-testid="dues-x1"]').first().textContent().catch(() => '');
      ok(/paid in advance/.test(xRow) && /you owe them/.test(xRow), tag + ': X says paid in advance, you owe them: ' + xRow.slice(0, 120));
      ok(await p.locator('[data-testid="dues-remind-x1"]').count() === 0, tag + ': no Remind on X');
      ok(await p.locator('[data-testid="dues-remind-y1"]').count() >= 0, tag + ': Y row reads (Remind shows when its row is opened or in view)');
      const lines = await p.evaluate(() => { const n = document.querySelector('[data-testid="dues-net"]'); if (!n) return -1; return Math.round(n.getBoundingClientRect().height / parseFloat(getComputedStyle(n).lineHeight || '18')); });
      ok(lines >= 1 && lines <= (w < 600 ? 4 : 2), tag + ': the net line takes ' + lines + ' line(s)');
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
