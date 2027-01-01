/* add-bank-account-look.cjs - ADD A BANK ACCOUNT on the Bank page, PAINTED: CB Accounts in a real browser with the switch word `addbank` on, a stand-in api answering inside the page (nothing leaves the browser).
 * Proof: the button stands on the Bank page; a name is asked for; one press twice adds one account; only the name and the bank group are sent (no number); the details stay on this device;
 * the new card stands at once; a twin is asked about, not refused; the two next steps open the opening balances page or Add a statement; Move money opens the same window and takes the account;
 * a seat the server does not grant (its may map), and an older server that has no map for the screen, see no button and no error; with the switch off nothing changes.
 * Pictures: e2e/shots/add-bank-*.png
 * Run: node e2e/add-bank-account-look.cjs
 */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const books = require('./lib/books-api.cjs');
const C = require('./lib/contract.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const J = (r, status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const ledger = (code, name, more) => Object.assign({ account_id: 'acc-' + code, code, name, tally_group: 'Bank Accounts', nature: 'asset', active: true, is_group: false, role: null, parent_code: null }, more);
const LEDGERS = [ledger('1400', 'Bank accounts', { is_group: true }), ledger('1500', 'Business bank account', { role: 'bank', parent_code: '1400' }), ledger('1600', 'Cash', { role: 'cash', parent_code: '1400' })];
const posts = [];
let may = 'owner'; /* what GET /api/books/may?screen=bank answers: owner · other (not granted) · older (a server with no map for this screen) */
async function route(r) {
  const u = new URL(r.request().url()), p = u.pathname, m = r.request().method();
  if (p === '/api/books/may') return may === 'older' ? J(r, 404, { error: 'unknown screen', message: 'unknown screen' }) : J(r, 200, { may: { 'POST /accounts': { ok: may === 'owner', why: may === 'owner' ? '' : 'Only the owner can add a bank account.', show: may === 'owner' } } });
  if (p === '/api/entities/me')return J(r, 200, { entity: { display_name: 'Look Shop (made up)', currency_code: 'AUD', ledger_on: true } });
  if (p === '/api/books/health') return J(r, 200, books.health({ currency: 'AUD', waiting: [], country: { books: true, code: null, why: null, required: false, country: { code: 'AU', name: 'Australia' }, pack: 'AU', version: '1.0.0' } }));
  if (p === '/api/books/accounts' && m === 'GET') return J(r, 200, { accounts: LEDGERS });
  if (p === '/api/books/events' && m === 'GET') return J(r, 200, books.eventsAnswer({ events: [{ kind: 'contra', words: 'Move money', icon: 'swap', band: 'money', preview: true, fields: [{ key: 'from', kind: 'pick', pick: 'mode' }, { key: 'to', kind: 'pick', pick: 'mode' }, { key: 'amount', kind: 'amount', required: true }, { key: 'date', kind: 'date' }, { key: 'narration', kind: 'text' }] }], picks: { mode: ['cash', 'bank', 'upi', 'card'] } }));
  if (p === '/api/books/accounts' && m === 'POST') {
    const body = r.request().postDataJSON(), code = String(1500 + 10 * (posts.length + 1));
    posts.push(body);
    await new Promise((done) => setTimeout(done, 500)); /* slow on purpose: the second press falls inside it */
    LEDGERS.push(ledger(code, body.name, { parent_code: body.parent_code }));
    return J(r, 200, { ok: true, account: { code, name: body.name, account_id: 'acc-' + code } });
  }
  if (p === '/api/books/bank/statement-files' && m === 'GET') {
    const months = ['2026-10', '2026-11', '2026-12'], accounts = LEDGERS.filter((one) => !one.is_group && one.role !== 'cash').map((one) => ({ account_id: one.account_id, code: one.code, name: one.name, label: null }));
    const cells = [];
    accounts.forEach((one) => months.forEach((month) => cells.push({ account_id: one.account_id, month, missing: true, file_ids: [], overlaps: false, newest_id: null, newest_name: null, newest_to: null })));
    return J(r, 200, { currency: 'AUD', today: '2026-12-26', may: { write: true, post: { ok: true } }, months, accounts, cells, files: [], total: 0, next: null, older: 1 });
  }
  if (p.startsWith('/api/books')) return J(r, 404, { error: 'not served by this look harness', message: 'not served by this look harness' });
  return J(r, 200, m === 'GET' ? {} : { ok: true });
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
  const base = 'http://127.0.0.1:' + srv.address().port + '/accounts.html';
  const b = await chromium.launch(), threw = [];
  const open = async (words) => {
    const ctx = await b.newContext({ viewport: { width: 1138, height: 674 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route('**/api/**', (r, request) => route(C.wrap(r), request));
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s.sess)); localStorage.setItem('cb_books_form', s.words); } catch (_) {} }, { sess: { token: tok(), role: 'entity', name: 'Look', entity: 'Look Shop' }, words });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => threw.push(e.message));
    page.setDefaultTimeout(90000); /* a 1 GB server loads this page's scripts slowly */
    await page.goto(base + '#bank', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid^="bank-hub-card-"]', { timeout: 120000 });
    await page.waitForTimeout(800);
    return { ctx, page };
  };
  const { ctx, page } = await open('addbank');
  const at = (id) => page.locator('[data-testid="' + id + '"]');
  ok(await at('bank-home-new').isVisible() && (await at('bank-home-new').textContent()).trim() === 'Add a bank account', 'the Bank page has the button beside the cards');
  await page.screenshot({ path: path.join(SHOTS, 'add-bank-page-1138.png') });
  await at('bank-home-new').click();
  await at('bank-new').waitFor({ timeout: 10000 });
  ok(/Bank details are kept on this device only\./.test(await at('bank-new').textContent()), 'the form says where the details are kept');
  ok(await at('bk_nname').isVisible() && await at('bk_nlast4').isVisible() && !(await at('bk_nbank').isVisible()), 'name and last four first; bank and branch code under More');
  await at('bank-new-save').click();
  ok(/Type a name/.test(await at('bank-new-say').textContent()) && posts.length === 0, 'no name: said, nothing sent');
  await at('bk_nname').fill('Savings account');
  await at('bk_nlast4').fill('12');
  await at('bank-new-save').click();
  ok(/four digits/.test(await at('bank-new-say').textContent()) && posts.length === 0, 'two digits: refused in words, nothing sent');
  await at('bk_nlast4').fill('4321');
  await page.locator('[data-testid="bank-new-more"] summary').click();
  await at('bk_nbranch').fill('062000');
  await page.screenshot({ path: path.join(SHOTS, 'add-bank-form-1138.png') });
  await at('bank-new-save').click();
  await page.evaluate(() => { bankNewSave(); });
  await at('bank-new-next').waitFor({ timeout: 10000 }).catch(async (e) => {
    console.log('  sent ' + JSON.stringify(posts) + ' · page errors ' + JSON.stringify(threw) + ' · on screen: ' + (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(-400));
    await page.screenshot({ path: path.join(SHOTS, 'add-bank-stopped-1138.png') });
    throw e;
  });
  ok(posts.length === 1,'pressed twice: one account (' + posts.length + ' sent)');
  ok(JSON.stringify(posts[0]) === JSON.stringify({ name: 'Savings account', parent_code: '1400' }), 'only the name and the bank group are sent: ' + JSON.stringify(posts[0]));
  const kept = await page.evaluate(() => Object.keys(localStorage).filter((k) => /acctdetails:1510$/.test(k)).map((k) => localStorage.getItem(k)));
  ok(kept.length === 1 && /4321/.test(kept[0]) && /062000/.test(kept[0]), 'the details are kept on this device for the new account: ' + JSON.stringify(kept));
  await at('bank-hub-card-acc-1510').waitFor({ state: 'attached', timeout: 10000 });
  ok((await at('bank-hub-card-acc-1510').textContent()).includes('Savings account'), 'the new card stands there without a reload');
  await page.screenshot({ path: path.join(SHOTS, 'add-bank-next-1138.png') });
  await at('bank-new-opening').click();
  await page.waitForTimeout(1500);
  ok(/#opening/.test(page.url()) || await page.locator('[data-testid^="ob-"]').count() > 0, 'the starting balance opens the opening balances page: ' + page.url());
  await page.goto(base + '#bank');
  await at('bank-home-new').waitFor({ timeout: 20000 });
  await at('bank-home-new').click();
  await at('bk_nname').fill('savings account');
  await at('bank-new-save').click();
  ok(/You have Savings account already\. Is this another one\?/.test(await at('bank-new-say').textContent()) && posts.length === 1, 'the same name: asked, nothing sent');
  await page.screenshot({ path: path.join(SHOTS, 'add-bank-twin-1138.png') });
  await at('bank-new-save').click();
  await at('bank-new-next').waitFor({ timeout: 10000 });
  ok(posts.length === 2, 'and added when the person says it is another one');
  /* the same last four digits under another name: asked too */
  await page.evaluate(() => { closeModal(); });
  await at('bank-home-new').click();
  await at('bk_nname').fill('Holiday money');
  await at('bk_nlast4').fill('4321');
  await at('bank-new-save').click();
  ok(/You have Savings account already\. Is this another one\?/.test(await at('bank-new-say').textContent()) && posts.length === 2, 'the same last four digits: asked, nothing sent');
  await page.evaluate(() => { closeModal(); });
  /* typed the opening balance, then a statement that starts before it: the figure is never offered again and the earlier lines are left off */
  const both = await page.evaluate(() => {
    Object.assign(BANK_PAGE, { acct: '1510', curKey: 'k1', openingSavedKey: 'k1', openingSaved: { day: '2026-07-01', figure: 'A$500.00', date: '1 Jul' }, stmtCur: 'AUD' });
    const file = { opening_minor: 10000, closing_minor: 13000, lines: [{ date: '2026-06-20', credit_minor: 2000, debit_minor: 0 }, { date: '2026-07-05', credit_minor: 1000, debit_minor: 0 }] };
    BANK_PAGE.parsed = file;
    const read = bankOpeningAfterParse(file);
    return { offer: bankOpeningOffer(read.opening_minor, 0).offer, left: read.left_in_opening, lines: read.lines.map((line) => line.date), opening: read.opening_minor };
  });
  ok(both.offer === null && both.left === 1 && both.lines.join() === '2026-07-05' && both.opening === 12000, 'typed opening then an earlier statement: not offered twice, the earlier line is left off: ' + JSON.stringify(both));
  await at('bank-home-new').click();
  await at('bk_nname').fill('Holiday money');
  await at('bank-new-save').click();
  await at('bank-new-next').waitFor({ timeout: 10000 });
  await at('bank-new-statement').click();
  await page.waitForTimeout(1200);
  ok(/#bank\/add/.test(page.url()) || await at('bank-add-file-step').count() > 0, 'Add a statement opens the statement step: ' + page.url());
  /* Move money: the same window, and the account lands in the field */
  await page.goto(base + '#bank');
  await at('bank-home-new').waitFor({ timeout: 20000 });
  await page.evaluate(() => { enOpen({ kind: 'contra' }); });
  await at('en-addown-open').first().waitFor({ timeout: 15000 }).catch(async (e) => {
    console.log('  entry sheet: ' + await page.evaluate(() => { const d = document.getElementById('entrysheet'); return d ? d.innerText.replace(/\s+/g, ' ').slice(0, 300) + ' · ' + Array.from(d.querySelectorAll('[data-testid]')).map((n) => n.getAttribute('data-testid')).slice(0, 25).join(' ') : 'none'; }) + ' · page errors ' + JSON.stringify(threw));
    await page.screenshot({ path: path.join(SHOTS, 'add-bank-stopped-1138.png') });
    throw e;
  });
  ok((await at('en-addown-open').first().textContent()).includes('Add a bank account'), 'Move money says the same words');
  const field = await at('en-addown-open').first().getAttribute('data-k');
  await at('en-addown-open').first().click();
  await at('bk_nname').fill('Term deposit');
  await page.screenshot({ path: path.join(SHOTS, 'add-bank-movemoney-1138.png') });
  await at('bank-new-save').click();
  await page.waitForFunction((k) => typeof ENTRY_SHEET !== 'undefined' && ENTRY_SHEET.v && ENTRY_SHEET.v[k] === '1540', field, { timeout: 10000 });
  ok(await page.evaluate(() => Array.from(document.querySelectorAll('#entrysheet option')).some((o) => o.textContent.trim() === 'Term deposit')), 'the new account is in Move money\'s list and chosen');
  ok(await at('bank-new-next').count() === 0, 'from Move money the entry stays on screen: no second window');
  await ctx.close();
  /* another seat, and an older server: no button, nothing said, no page error */
  for (const [who, words] of [['other', 'a seat the server does not grant is given no button'], ['older', 'a server with no answer for this screen: no button and no error']]) {
    may = who;
    const seat = await open('addbank');
    ok(await seat.page.locator('[data-testid="bank-home-new"], [data-testid="bank-flow-new-account"]').count() === 0, words);
    await seat.ctx.close();
  }
  may = 'owner';
  const off = await open('none');
  ok(await off.page.locator('[data-testid="bank-home-new"]').count() === 0, 'switch off: the Bank page is as it was');
  await off.ctx.close();
  ok(threw.length === 0, 'no page error: ' + threw.slice(0, 2).join(' | '));
  await b.close(); srv.close();
  ok(...C.finish());
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
