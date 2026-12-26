/* periodend-look.cjs - PERIOD END on one page, PAINTED: the page's own files in CB Accounts in a real browser, a stand-in api answering inside the page (nothing leaves the browser).
 * The read's shape is the one agreed with cb-accounting on 26 Dec 2026 (GET /api/books/period-end). Made-up shop: three months done, October waiting with four steps.
 * Proof: six months listed, October opened on its four steps in the server's order; the step that is now has the one main button, the lock step is greyed with the server's sentence;
 * a press opens the page we have today; a failed read says so and offers to try again; no sideways scroll at 390. Pictures: e2e/shots/periodend-{1138,390}.png
 * The switch word is not here: the script is added to the page and the function called, so this stands before the common base does.
 * Run: node e2e/periodend-look.cjs
 */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const books = require('./lib/books-api.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const J = (r, status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const month = (key, label, entries, state, next, more) => Object.assign({ month: key, label, from: key + '-01', to: key + '-28', state, entries,
  bank: { state: 'no_statement', words: 'no statement' }, clear_up: { count: 0, words: '' }, tax: { state: 'closed', due: null, words: 'closed', submitted: null },
  lock: { state: 'locked', at: null, by: null, may: false, why: '', closed_without_statement: null, statement_added_after: null }, next, steps: [], note: null }, more || {});
const step = (key, state, title, detail, label, view, blocked) => ({ key, state, title, detail, action: { label, view, params: { month: '2026-10' } }, blocked_why: blocked || null });
const open = { state: 'open', at: null, by: null, may: false, why: '', closed_without_statement: null, statement_added_after: null };
const REPLY = { currency: 'AUD', fiscal_year: '2026-27', years: [{ key: '2026-27', label: 'Year 2026-27' }], summary: '3 months done, 2 are waiting, Dec 26 still runs', months: [
  month('2026-07', 'Jul 26', 15, 'done', 'Done'), month('2026-08', 'Aug 26', 16, 'done', 'Done'),
  month('2026-09', 'Sep 26', 0, 'done', 'Done', { note: { words: 'Closed without a bank statement, 26 Dec 26', by: 'Look', at: '2026-12-26' } }),
  month('2026-10', 'Oct 26', 37, 'waiting', '4 steps', { lock: open, tax: { state: 'late', due: '2026-11-21', words: 'late, was due 21 Nov 26', submitted: null }, clear_up: { count: 37, words: '37 sales without tax kind' }, steps: [
    step('clear_up', 'now', 'Say which tax applies to 37 sales', 'They stand at 0% and name no tax kind', 'Answer', 'daybook'),
    step('bank', 'later', 'Add the bank statement for Oct 26', 'So that the bank balance in the books is checked', 'Add', 'bank'),
    step('tax', 'later', 'Check and close the BAS for Oct 26', 'It was due 21 Nov 26', 'Open BAS', 'gstclose'),
    step('lock', 'later', 'Lock Oct 26', 'No bank statement was added for this month', 'Lock', 'lock', 'After steps 1 to 3')] }),
  month('2026-11', 'Nov 26', 77, 'later', 'after Oct 26', { lock: open }), month('2026-12', 'Dec 26', 33, 'running', 'still runs', { lock: open })] };
let broken = false;
async function route(r) {
  const u = new URL(r.request().url()), p = u.pathname;
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Look Shop (made up)', currency_code: 'AUD', ledger_on: true } });
  if (p === '/api/books/health') return J(r, 200, books.health({ currency: 'AUD', waiting: [] }));
  if (p === '/api/books/period-end') return broken ? J(r, 500, { error: 'the books did not answer', message: 'the books did not answer' }) : J(r, 200, REPLY);
  if (p.startsWith('/api/books')) return J(r, 404, { error: 'not served by this look harness', message: 'not served by this look harness' });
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
  for (const [w, h] of [[1138, 674], [390, 844]]) {
    broken = false;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route('**/api/**', route);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); } catch (_) {} }, { token: tok(), role: 'entity', name: 'Look', entity: 'Look Shop' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => threw.push(e.message));
    await p.goto(base + '/accounts.html');
    await p.waitForSelector('[data-testid="acc-nav-dues"]', { state: 'attached', timeout: 20000 });
    await p.addScriptTag({ url: base + '/app/page-periodend.js' });
    await p.addStyleTag({ url: base + '/app/page-periodend.css' });
    await p.evaluate(() => periodEndPage(document.getElementById('bk_body')));
    await p.waitForSelector('[data-testid="pe-step-2026-10-lock"]', { timeout: 20000 }).catch(() => {});
    const tag = '@' + w;
    ok(await p.locator('[data-testid^="pe-month-2026-"]').count() === 6, tag + ': six months listed');
    const keys = await p.locator('[data-testid^="pe-step-2026-10-"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid').slice(17)));
    ok(keys.join() === 'clear_up,bank,tax,lock', tag + ': October is open on its four steps in order: ' + keys.join());
    ok(await p.locator('.pe-steps .btn.primary').count() === 1, tag + ': one main button');
    const lock = p.locator('[data-testid="pe-go-2026-10-lock"]');
    ok(await lock.isDisabled() && (await lock.getAttribute('title')) === 'After steps 1 to 3', tag + ': the lock step is greyed with the server\'s sentence');
    ok(await p.evaluate(() => document.documentElement.scrollWidth) <= w, tag + ': no sideways scroll');
    await p.screenshot({ path: path.join(SHOTS, 'periodend-' + w + '.png') });
    ok(/Choose Oct 26 there/.test(await p.locator('[data-testid="pe-step-2026-10-clear_up"]').textContent()), tag + ': a page that takes no month: the step says which one to choose there');
    ok(/Check that Oct 26 is in the period shown there/.test(await p.locator('[data-testid="pe-step-2026-10-tax"]').textContent()), tag + ': the tax step says to check the period for October');
    const asked = []; p.on('request', (q) => asked.push(q.url()));
    await p.locator('[data-testid="pe-go-2026-10-clear_up"]').click();
    ok(await p.evaluate(() => BK.tab) === 'daybook', tag + ': the step opens the page we have today');
    /* October: the tax return is asked for the period holding the chosen month, once; a later visit from the menu asks as before */
    await p.evaluate(() => periodEndOpen('gstclose', '2026-10'));
    await p.waitForTimeout(1500);
    ok(asked.some((url) => /[?&]on=2026-10-28/.test(url)), tag + ': the BAS is asked for October: ' + asked.filter((url) => /return/.test(url)).join(' '));
    asked.length = 0;
    await p.evaluate(() => bkTab('gstclose', true));
    await p.waitForTimeout(1500);
    ok(!asked.some((url) => /[?&]on=2026-10/.test(url)), tag + ': a later visit from the menu does not keep October');
    broken = true;
    await p.evaluate(() => periodEndPage(document.getElementById('bk_body')));
    ok(await p.locator('[data-testid="err-retry"]').count() === 1, tag + ': a failed read says so and offers to try again');
    await ctx.close();
  }
  ok(threw.length === 0, 'no page error: ' + threw.slice(0, 2).join(' | '));
  await b.close(); srv.close();
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  XX crashed ' + e.stack); process.exit(1); });
