'use strict';
/**
 * e2e/walk-bank-flow-rules-live.cjs — requirement 10 on the Bank page as shown tonight (switch head,bankflow), against a REAL api on a box, seen on the page (27 Dec 2026).
 * HAND  an Australian shop, GST registered, books from 1 Jul 2026. Books: bank 10,000.00 (opening, 30 Sep). October: GLOBEX WINDOW CLEAN 55.00. November: the same 55.00, and GLOBEX WINDOW CLEAN EXTRA 88.00.
 *       Rule made from the October line: words "window clean", money out, up to 60.00, GST on. After ticking and accepting ONLY November's 55.00: bank 9,945.00 · the cost 50.00 · GST 5.00.
 * env: API (the box's throwaway api, never production), CODE (the tester code), WEB (repo root). Makes its own shop (@test.chitbridge). The page is served from this repo with /api proxied to API.
 */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const API = process.env.API || '', CODE = process.env.CODE;
if (/railway|vercel/i.test(API)) throw new Error('STOP: production is never a target');
if (!API || !CODE) throw new Error('API and CODE are needed');
const ROOT = process.env.WEB || path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots'), DEVICE = 'walk-rules-flow';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
let pass = 0, fail = 0;
const ok = (what, cond, info) => { if (cond) pass++; else fail++; console.log((cond ? '  ok   ' : '  FAIL ') + what + (info === undefined ? '' : ' :: ' + String(info).slice(0, 500))); };
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const id = (testid) => '[data-testid="' + testid + '"]';

function call(method, pathname, body, token) {
  return new Promise((res, rej) => {
    const data = body ? JSON.stringify(body) : '';
    const headers = { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data), 'x-device-id': DEVICE };
    if (token) headers.authorization = 'Bearer ' + token;
    const sent = http.request(API + pathname, { method, headers }, (got) => {
      let text = '';
      got.on('data', (chunk) => (text += chunk));
      got.on('end', () => { let parsed = {}; try { parsed = JSON.parse(text); } catch (_) { parsed = { raw: text.slice(0, 200) }; } res({ status: got.statusCode, body: parsed }); });
    });
    sent.on('error', rej);
    sent.end(data);
  });
}
function serve() {
  const target = new URL(API);
  const server = http.createServer((request, response) => {
    const url = request.url.split('?')[0];
    if (url === '/config.js') { response.writeHead(200, { 'content-type': 'text/javascript' }); return response.end('window.CB_API = location.origin;'); }
    if (url.startsWith('/api/') || url === '/health') {
      const headers = Object.assign({}, request.headers, { host: target.host });
      delete headers.origin;
      const up = http.request({ host: target.hostname, port: target.port, path: request.url, method: request.method, headers }, (got) => { response.writeHead(got.statusCode, got.headers); got.pipe(response); });
      up.on('error', (failure) => { response.writeHead(502); response.end(String(failure.message)); });
      return request.pipe(up);
    }
    const file = url === '/' ? path.join(ROOT, 'index.html') : path.join(PUB, decodeURIComponent(url).replace(/^[/]+/, ''));
    if ((url !== '/' && !file.startsWith(PUB)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); return response.end('no'); }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((res) => server.listen(0, '127.0.0.1', () => res({ server, base: 'http://127.0.0.1:' + server.address().port })));
}

/** an Australian shop made through the api's own doors, signed in, books on from 1 July */
async function makeShop(registered = true) {
  const handle = 'rulesau' + Date.now().toString(36).slice(-6), email = handle + '@test.chitbridge', name = 'Walk Australia shop'; // clock-ok: the clock only makes the name unique
  const made = await call('POST', '/api/entities/register', { email, user_id: handle, display_name: name, context: { country: 'AU', currency_code: 'AUD', timezone: 'Australia/Sydney' } });
  await call('POST', '/api/signin/ask', { mode: 'login', email });
  const got = await call('POST', '/api/signin/verify', { mode: 'login', email, otp: CODE });
  if (!got.body.token) throw new Error('shop sign-in ' + got.status + ' (register ' + made.status + ')');
  const token = got.body.token;
  const setup = await call('PUT', '/api/governance/country-setup', { country: 'AU', currency: 'AUD', fy_start_month: 7, timezone: 'Australia/Sydney', tax: registered ? { registered: true, number: '12345679016', scheme: 'regular' } : { registered: false }, particulars: { period: 'quarterly', basis: 'accrual' }, source: { country: 'rig', currency: 'rig', fy_start_month: 'rig', tax: 'typed' } }, token);
  const on = await call('POST', '/api/books/enable', { walkin_grain: 'bill', start_date: '2026-07-01' }, token);
  if (setup.status >= 300 || on.status >= 300) throw new Error('setup ' + setup.status + ' · books on ' + on.status + ' ' + JSON.stringify(on.body).slice(0, 160));
  return Object.assign({ role: 'entity' }, got.body);
}

const statement = (rows) => ['Date,Description,Debit,Credit,Balance'].concat(rows).join('\n');
const OCT = statement(['05/10/2026,GLOBEX WINDOW CLEAN,55.00,,9945.00']);
const NOV = statement(['05/11/2026,GLOBEX WINDOW CLEAN,55.00,,9890.00', '12/11/2026,GLOBEX WINDOW CLEAN EXTRA,88.00,,9802.00']);
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, 'rules-flow-' + name + '.png'), fullPage: false });
const lines = async (page) => (await page.locator(id('bank-flow-line')).allInnerTexts()).map(flat);
const lineWith = (page, words) => page.locator(id('bank-flow-line')).filter({ hasText: words });

async function open(browser, base, session, viewport, posted) {
  const context = await browser.newContext({ viewport, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await context.route(/railway\.app/, (route) => route.abort());
  await context.addInitScript((given) => {
    try {
      localStorage.setItem('cb_sess', JSON.stringify(given.kept)); localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_device_id', given.device); localStorage.setItem('cb_books_form', 'head,bankflow');
    } catch (_) { /* a blank page has no storage */ }
  }, { kept: session, device: DEVICE });
  const page = await context.newPage();
  page.on('pageerror', (failure) => console.log('  page error: ' + failure.message.slice(0, 200)));
  page.on('response', (response) => { if (response.status() >= 400) console.log('  page: ' + response.status() + ' ' + response.url().replace(base, '').split('?')[0]); });
  page.on('request', (request) => { if (request.method() === 'POST' && /\/api\/books\/(events|entries)/.test(request.url())) posted.push(request.url()); });
  await page.goto(base + '/accounts.html#bank');
  await page.waitForSelector(id('bank-flow-home') + ', ' + id('bank-add-file') + ', ' + id('bank-stmts-toggle'), { state: 'attached', timeout: 40000 });
  await page.waitForTimeout(5000);
  return page;
}
async function home(page) {
  await page.evaluate(() => { location.hash = '#bank'; });
  await page.reload();
  await page.waitForSelector(id('bank-flow-home'), { timeout: 40000 });
  await page.waitForTimeout(5000);
}
async function add(page, body, name) {
  await page.evaluate(() => window.bankAddOpen());
  await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
  await page.setInputFiles(id('bank-add-file'), { name, mimeType: 'text/csv', buffer: Buffer.from(body) });
  for (let turn = 0; turn < 6 && !(await page.locator(id('bank-add-keep')).count()); turn++) {
    await page.waitForSelector(id('bank-add-keep') + ', ' + id('bank-add-pick-go') + ', ' + id('bank-currency-go'), { timeout: 30000 });
    if (await page.locator(id('bank-currency-go')).count()) await page.click(id('bank-currency-go'));
    else if (await page.locator(id('bank-add-pick-go')).count()) {
      const value = await page.locator(id('bka_pick') + ' option').evaluateAll((list) => (list.filter((one) => one.value && /business|cheque|1500|bank/i.test(one.textContent))[0] || list.filter((one) => one.value)[0] || {}).value || '');
      await page.selectOption(id('bka_pick'), value);
      await page.click(id('bank-add-pick-go'));
    }
    await page.waitForTimeout(800);
  }
  await page.click(id('bank-add-keep'));
  await page.waitForSelector(id('bank-add-guesses'), { timeout: 30000 });
  await page.click(id('bank-add-guesses'));
  await page.waitForTimeout(4000);
}
/** the list -> this account -> this month -> step "needs you" */
async function month(page, account, key) {
  await home(page);
  await page.locator(id('bank-flow-open-' + account)).click();
  await page.click(id('bank-flow-month-' + key));
  await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
  await page.click(id('bank-flow-step-needs'));
  await page.waitForSelector(id('bank-flow-line'), { timeout: 30000 });
  await page.waitForTimeout(4000);
}

/** a shop NOT registered for GST: its rule keeps a tax kind (the engine asks it of every expense), and the line it suggests is accepted and posted. By hand: bank 10,000.00 - 55.00 = 9,945.00 · the whole 55.00 is cost · no GST account moves */
async function notRegistered(browser, base, posted) {
  const session = await makeShop(false), token = session.token;
  const get = async (route) => (await call('GET', route, null, token)).body;
  const chart = (await get('/api/books/accounts')).accounts || [];
  const bank = chart.filter((one) => String(one.code) === '1500')[0] || {}, capital = chart.filter((one) => one.role === 'capital')[0] || chart.filter((one) => /^3/.test(String(one.code)) && !one.is_group)[0] || {};
  await call('POST', '/api/books/entries', { date: '2026-09-30', narration: 'Opening', lines: [{ account: '1500', dr: 10000 }, { account: capital.code, cr: 10000 }] }, token);
  const page = await open(browser, base, session, { width: 1366, height: 768 }, posted);
  await add(page, OCT, 'plain-oct.csv');
  await month(page, bank.account_id, '2026-10');
  await lineWith(page, 'WINDOW CLEAN').locator(id('bank-flow-answer')).click();
  await page.waitForSelector(id('bank-flow-rule'), { timeout: 20000 });
  await page.click(id('bank-flow-rule'));
  await page.waitForSelector(id('bkw-window'), { timeout: 10000 });
  await page.fill(id('bkw-value1'), 'window clean');
  await page.fill(id('bkw-value2'), '60.00');
  const offered = await page.locator(id('bkw-post') + ' option').allInnerTexts();
  const label = offered.filter((one) => /clean/i.test(one))[0] || offered.filter((one) => /repair|maintenance|office/i.test(one))[0];
  ok('not registered: the account list shows ledger numbers', /^\d{3,} · /.test(label || ''), label);
  await page.selectOption(id('bkw-post'), { label });
  ok('not registered: the rule window asks the tax kind', (await page.locator(id('bkw-tax')).count()) === 1);
  const kinds = await page.locator(id('bkw-tax') + ' option').evaluateAll((list) => list.map((one) => [one.value, one.textContent]));
  await page.selectOption(id('bkw-tax'), (kinds.filter((one) => /^taxable$/i.test(one[0]))[0] || kinds[1])[0]);
  await page.click(id('bkw-save'));
  await page.waitForSelector(id('bkw-window'), { state: 'detached', timeout: 15000 });
  await add(page, NOV, 'plain-nov.csv');
  await month(page, bank.account_id, '2026-11');
  const within = page.locator(id('bank-flow-line')).filter({ hasText: 'GLOBEX WINDOW CLEAN' }).filter({ hasNotText: 'EXTRA' });
  ok('not registered: next month\'s 55.00 line shows its account with "your rule"', (await within.locator(id('bank-flow-your-rule')).count()) === 1, flat(await within.innerText()));
  for (const box of await page.locator(id('bank-flow-tick')).all()) if (await box.isChecked()) await box.uncheck();
  await within.locator(id('bank-flow-tick')).check();
  await page.waitForTimeout(800);
  if (await page.locator(id('bank-flow-invoice')).count()) await page.locator(id('bank-flow-invoice')).check();
  await page.waitForTimeout(800);
  await shot(page, '13-not-registered-ticked');
  await page.click(id('bank-flow-accept'));
  await page.waitForTimeout(1500);
  const confirm = page.getByRole('button', { name: 'Confirm', exact: true });
  if (await confirm.count()) { await confirm.last().click(); await page.waitForTimeout(1500); }
  const yes = page.getByRole('button', { name: 'Yes, add them', exact: true });
  if (await yes.count()) await yes.last().click();
  await page.waitForTimeout(9000);
  await shot(page, '14-not-registered-accepted');
  const range = '?from=2026-07-01&to=2026-12-31';
  const closing = async (code) => { const got = await get('/api/books/ledger/' + encodeURIComponent(code) + range); return got.closing_minor != null ? got.closing_minor : JSON.stringify(got).slice(0, 160); };
  const after = (await get('/api/books/accounts')).accounts || [];
  const costName = String(label || '').split(' · ').pop();
  const bankNow = await closing('1500'), costNow = await closing((after.filter((one) => one.name === costName)[0] || {}).code);
  const taxes = [];
  for (const one of after.filter((each) => /GST/i.test(each.name) && !each.is_group)) taxes.push([one.name, await closing(one.code)]);
  ok('not registered, books by hand: bank 9,945.00 (the line is posted)', Math.abs(Number(bankNow)) === 994500, bankNow);
  ok('not registered, books by hand: ' + costName + ' 55.00, the whole amount', Math.abs(Number(costNow)) === 5500, costNow);
  ok('not registered, books by hand: no GST account moved', taxes.every((one) => Number(one[1]) === 0), JSON.stringify(taxes));
  await page.context().close();
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { server, base } = await serve(), browser = await chromium.launch(), posted = [];
  let page = null;
  try {
    const session = await makeShop(), token = session.token;
    const get = async (route) => (await call('GET', route, null, token)).body;
    const chart = (await get('/api/books/accounts')).accounts || [];
    const bank = chart.filter((one) => String(one.code) === '1500')[0] || {}, capital = chart.filter((one) => one.role === 'capital')[0] || chart.filter((one) => /^3/.test(String(one.code)) && !one.is_group)[0] || {};
    const opening = await call('POST', '/api/books/entries', { date: '2026-09-30', narration: 'Opening', lines: [{ account: '1500', dr: 10000 }, { account: capital.code, cr: 10000 }] }, token);
    ok('the shop: Australian, books from 1 Jul 2026, bank opens at 10,000.00', opening.status < 300 && !!bank.account_id, 'entry ' + opening.status);

    page = await open(browser, base, session, { width: 1366, height: 768 }, posted);
    await add(page, OCT, 'oct.csv');
    await month(page, bank.account_id, '2026-10');
    await shot(page, '1-october-laptop');
    ok('before any rule the October line has no "your rule"', (await page.locator(id('bank-flow-your-rule')).count()) === 0, (await lines(page)).join(' ; '));
    await lineWith(page, 'WINDOW CLEAN').locator(id('bank-flow-answer')).click();
    await page.waitForSelector(id('bank-flow-rule'), { timeout: 20000 });
    await page.locator(id('bank-flow-rule')).scrollIntoViewIfNeeded();
    await shot(page, '2-card-laptop');
    await page.click(id('bank-flow-rule'));
    await page.waitForSelector(id('bkw-window'), { timeout: 10000 });
    await page.fill(id('bkw-value1'), 'window clean');
    await page.fill(id('bkw-value2'), '60.00');
    const offered = await page.locator(id('bkw-post') + ' option').allInnerTexts();
    const label = offered.filter((one) => /clean/i.test(one))[0] || offered.filter((one) => /repair|maintenance|office/i.test(one))[0];
    await page.selectOption(id('bkw-post'), { label });
    const kinds = await page.locator(id('bkw-tax') + ' option').evaluateAll((list) => list.map((one) => [one.value, one.textContent]));
    const kind = (kinds.filter((one) => one[0] && /^taxable$|GST on/i.test(one[0] + ' ' + one[1]))[0] || kinds.filter((one) => /taxable/i.test(one[0]))[0] || kinds[1])[0];
    await page.selectOption(id('bkw-tax'), kind);
    await shot(page, '3-form-laptop');
    await page.click(id('bkw-save'));
    await page.waitForSelector(id('bkw-window'), { state: 'detached', timeout: 15000 });
    await page.waitForSelector(id('bank-flow-your-rule'), { timeout: 20000 }).catch(() => {});
    await shot(page, '4-october-ruled-laptop');
    const october = await lines(page);
    ok('after Save the October line shows its account with "your rule", same place', (await lineWith(page, 'WINDOW CLEAN').locator(id('bank-flow-your-rule')).count()) === 1, label + ' · ' + kind + ' · ' + october.join(' ; '));

    await add(page, NOV, 'nov.csv');
    await month(page, bank.account_id, '2026-11');
    await shot(page, '5-november-laptop');
    console.log('  items: ' + (await page.evaluate(() => JSON.stringify((bulkSheet().ctl.view().items || []).map((one) => [one.line && one.line.narration, one.rule, one.why, one.learned_id ? 'id' : '', one.source && typeof one.source])))).slice(0, 500));
    const within = page.locator(id('bank-flow-line')).filter({ hasText: 'GLOBEX WINDOW CLEAN' }).filter({ hasNotText: 'EXTRA' }), over = lineWith(page, 'EXTRA');
    ok('next month\'s 55.00 line shows its account with "your rule"', (await within.locator(id('bank-flow-your-rule')).count()) === 1, flat(await within.innerText()));
    ok('the 88.00 line, over the limit, does not', (await over.count()) === 1 && (await over.locator(id('bank-flow-your-rule')).count()) === 0, flat(await over.innerText()));
    ok('nothing was posted by the rule itself', posted.length === 0, posted.length);

    const small = await open(browser, base, session, { width: 390, height: 844 }, posted);
    try {
      await month(small, bank.account_id, '2026-11');
      await small.locator(id('bank-flow-line')).first().scrollIntoViewIfNeeded();
      await shot(small, '6-november-phone');
      await lineWith(small, 'EXTRA').locator(id('bank-flow-answer')).click();
      await small.waitForSelector(id('bank-flow-rule'), { timeout: 20000 });
      await small.locator(id('bank-flow-rule')).scrollIntoViewIfNeeded();
      await shot(small, '7-card-phone');
      await small.click(id('bank-flow-rule'));
      await small.waitForSelector(id('bkw-window'), { timeout: 10000 });
      await shot(small, '8-form-phone');
    } catch (failure) {
      ok('the phone width reaches the month, the card and the form', false, failure.message.slice(0, 400));
      await shot(small, '9-phone-stopped');
    }
    await small.context().close();

    for (const box of await page.locator(id('bank-flow-tick')).all()) if (await box.isChecked()) await box.uncheck();
    await within.locator(id('bank-flow-tick')).check();
    await page.waitForTimeout(800);
    if (await page.locator(id('bank-flow-invoice')).count()) await page.locator(id('bank-flow-invoice')).check();
    await page.waitForTimeout(800);
    await shot(page, '10-ticked-laptop');
    await page.click(id('bank-flow-accept'));
    await page.waitForTimeout(1500);
    /* October's line is left unanswered, so November opens 55.00 below the books: the page asks to confirm that first */
    const opening2 = page.getByRole('button', { name: 'Confirm', exact: true });
    if (await opening2.count()) { await opening2.last().click(); await page.waitForTimeout(1500); }
    const yes = page.getByRole('button', { name: 'Yes, add them', exact: true });
    if (await yes.count()) await yes.last().click();
    await page.waitForTimeout(9000);
    await shot(page, '11-accepted-laptop');
    /* the payee is also one the person has answered before (taught through the api's own door, to the rule's account, at 88.00), so the 88.00 is guessed to the same account: the line says it is over the rule's limit */
    const ruled = (await get('/api/books/bank/rules')).conditions || [], stamp = await page.evaluate(() => bkrPackStamp());
    const taught = await call('POST', '/api/books/bank/rules', { rules: [{ act: 'teach', side: 'out', key: 'GLOBEX WINDOW', answer: ruled[0] && ruled[0].answer, pack: stamp, max_minor: 8800 }] }, token);
    ok('the person\'s earlier answer for this payee is kept by the api', taught.status < 300, taught.status + ' ' + JSON.stringify(taught.body).slice(0, 200));
    page = await open(browser, base, session, { width: 1366, height: 768 }, posted);
    await add(page, NOV, 'nov-again.csv');
    await month(page, bank.account_id, '2026-11');
    const again = lineWith(page, 'EXTRA');
    await again.locator(id('bank-flow-over-limit')).waitFor({ timeout: 15000 }).catch(() => {});
    console.log('  items after: ' + (await page.evaluate(() => JSON.stringify((bulkSheet().ctl.view().items || []).map((one) => [one.line && one.line.narration, one.rule, one.why])))).slice(0, 500));
    await shot(page, '12-over-limit-laptop');
    ok('the 88.00 line, guessed to the same account anyway, says "over your rule’s limit"', (await again.locator(id('bank-flow-over-limit')).count()) === 1, flat(await again.innerText()));
    const range = '?from=2026-07-01&to=2026-12-31';
    const closing = async (code) => { const got = await get('/api/books/ledger/' + encodeURIComponent(code) + range); return got.closing_minor != null ? got.closing_minor : JSON.stringify(got).slice(0, 160); };
    const after = (await get('/api/books/accounts')).accounts || [];
    const costName = String(label || '').split(' · ').pop();
    const cost = after.filter((one) => one.name === costName)[0] || {};
    const bankNow = await closing('1500'), costNow = await closing(cost.code);
    const taxes = [];
    for (const one of after.filter((each) => /GST/i.test(each.name) && !each.is_group)) taxes.push([one.name, await closing(one.code)]);
    ok('books by hand: bank 9,945.00', Math.abs(Number(bankNow)) === 994500, bankNow);
    ok('books by hand: ' + costName + ' 50.00', Math.abs(Number(costNow)) === 5000, costNow);
    ok('books by hand: GST 5.00', taxes.some((one) => Math.abs(Number(one[1])) === 500), JSON.stringify(taxes));
    await notRegistered(browser, base, posted);
  } catch (failure) {
    ok('the walk ran to its end', false, failure.message);
    if (page) await shot(page, '99-stopped').catch(() => {});
  } finally {
    await browser.close();
    server.close();
    console.log('walk bank-flow-rules-live: ' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
})();
