'use strict';
/**
 * e2e/walk-bank-written-rules-live.cjs — requirement 10 against a REAL api on a box (27 Dec 2026): the rule is kept by the api and read back, nothing is a stand-in.
 *   L1 a statement line → Answer → Make a rule (words + money out + up to an amount) → the api holds that one rule
 *   L2 a NEW statement: the line that fits gets the account suggested, the one above the amount does not; nothing posted
 *   L3 Forget → the api holds no rule and none of its words; the same statement gets no "your rule"
 * Walked on the Bank page a person gets (the Bank flow): the statement is added on Add a statement, the lines are on the month's step "Answer the lines".
 * The two statements are two MONTHS (November, then December): step 2 shows one month.
 * Pictures: rules-live-*.png at laptop (1366) and phone (390) width.
 * The statements and figures are Indian (INR, 23.60 = 20 and GST): OWNER is an Indian shop's seat, its books open from 1 Nov 2026 or earlier.
 * env: API (the box's api, never production), OWNER (@test seat),CODE (the tester code), WEB (repo root, default this repo). The page is served from this repo with /api proxied to API.
 */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const API = process.env.API || '', CODE = process.env.CODE, OWNER = process.env.OWNER;
if (/railway|vercel/i.test(API)) throw new Error('STOP: production is never a target');
if (!API || !CODE || !OWNER) throw new Error('API, CODE and OWNER are needed');
const ROOT = process.env.WEB || path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
let pass = 0, fail = 0;
const ok = (what, cond, info) => { if (cond) pass++; else fail++; console.log((cond ? '  ok   ' : '  FAIL ') + what + (info === undefined ? '' : ' :: ' + String(info).slice(0, 500))); };

function call(method, pathname, body, token) {
  return new Promise((res, rej) => {
    const data = body ? JSON.stringify(body) : '';
    const headers = { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data), 'x-device-id': 'walk-rules' };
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

const statement = (rows) => ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance'].concat(rows).join('\n');
const FIRST = statement(['07/11/26,SMS ALERT CHARGES Q1,,07/11/26,23.60,,123176.40', '08/11/26,SMS ALERT CHARGES Q2,,08/11/26,23.60,,123152.80', '09/11/26,NEFT-UNKNOWN PARTY XYZ,N123456,09/11/26,,3500.00,126652.80']);
const SECOND = statement(['14/12/26,SMS ALERT CHARGES Q3,,14/12/26,23.60,,126629.20', '15/12/26,SMS ALERT CHARGES YEARLY,,15/12/26,99.00,,126530.20']);
const id = (testid) => '[data-testid="' + testid + '"]';
const RULE = id('bank-flow-rule'), LINE = id('bank-flow-line');
const settle = (page) => page.evaluate(() => new Promise((r) => requestIdleCallback(() => requestIdleCallback(() => r(true), { timeout: 3000 }), { timeout: 3000 })));
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, 'rules-live-' + name + '.png') });
const has = async (page, sel) => (await page.locator(sel).count()) > 0;
const lineWith = (page, words) => page.locator(LINE).filter({ hasText: words });

/** a fresh browser at a width, signed in, on the Bank page as it opens */
async function open(browser, base, session, viewport, posted) {
  const context = await browser.newContext({ viewport, locale: 'en-IN', timezoneId: 'Asia/Kolkata', serviceWorkers: 'block' });
  await context.route(/railway\.app/, (route) => route.abort());
  await context.addInitScript((kept) => { try { localStorage.setItem('cb_sess', JSON.stringify(kept)); localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_device_id', 'walk-rules'); /* the token is bound to the device that signed in */ } catch (_) { /* a blank page has no storage */ } }, session);
  const page = await context.newPage();
  page.on('pageerror', (failure) => console.log('  page error: ' + failure.message.slice(0, 200)));
  page.on('response', (response) => { if (response.status() >= 400) console.log('  page: ' + response.status() + ' ' + response.url().replace(base, '').split('?')[0]); });
  page.on('request', (request) => { if (request.method() === 'POST' && /\/api\/books\/(events|entries|payments)/.test(request.url())) posted.push(request.url()); });
  await page.goto(base + '/accounts.html#bank');
  await page.waitForSelector(id('bank-flow-home') + ', ' + id('bank-add-file'), { state: 'attached', timeout: 40000 });
  await page.waitForTimeout(4000);
  return page;
}
/** Add a statement: the file chosen, the questions it asks answered, kept */
async function add(page, body, name) {
  await page.evaluate(() => window.bankAddOpen());
  await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
  await page.setInputFiles(id('bank-add-file'), { name, mimeType: 'text/csv', buffer: Buffer.from(body) });
  for (let turn = 0; turn < 6 && !(await page.locator(id('bank-add-keep')).count()); turn++) {
    await page.waitForSelector(['bank-add-keep', 'bank-add-pick-go', 'bank-add-confirm', 'bank-currency-go'].map(id).join(', '), { timeout: 30000 });
    if (await has(page, id('bank-currency-go'))) { await page.fill(id('bank-currency'), 'INR'); await page.click(id('bank-currency-go')); }
    else if (await has(page, id('bank-add-confirm'))) await page.click(id('bank-add-confirm')); /* the file names a number the only account does not have yet: "Is this it?" */
    else if (await has(page, id('bank-add-pick-go'))) {
      const value = await page.locator(id('bka_pick') + ' option').evaluateAll((list) => (list.filter((one) => one.value && /1500|bank/i.test(one.textContent))[0] || list.filter((one) => one.value)[0] || {}).value || '');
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
/** the list -> this account -> this month -> the step "Answer the lines" */
async function month(page, account, key) {
  try {
    await page.evaluate(() => { location.hash = '#bank'; });
    await page.reload();
    await page.waitForSelector(id('bank-flow-home'), { timeout: 40000 });
    await page.waitForTimeout(3000);
    await page.click(id('bank-flow-open-' + account));
    await page.click(id('bank-flow-month-' + key));
    await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
    if (await has(page, id('bank-flow-step-needs'))) await page.click(id('bank-flow-step-needs'));
    await page.waitForSelector(LINE, { timeout: 30000 });
    await page.waitForTimeout(3000);
  } catch (failure) {
    await shot(page, 'stopped-' + page.viewportSize().width);
    throw failure;
  }
  await settle(page);
}
/** open a line's card and press "Make a rule" (a line a rule answered has Change, the others Answer) */
async function makeRule(page, words) {
  await lineWith(page, words).locator(id('bank-flow-answer') + ', ' + id('bank-flow-change')).first().click({ timeout: 8000 });
  await page.waitForSelector(RULE, { timeout: 20000 });
  await page.locator(RULE).first().click({ timeout: 8000 });
  await page.waitForSelector(id('bkw-window'), { timeout: 8000 });
}
const suggestions = (page) => page.evaluate(() => (bulkSheet().ctl.view().items || []).filter((item) => item.line).map((item) => ({ line: item.line.narration, why: item.why || '', posts: JSON.stringify(item.event || {}), tax: item.tax || null })));

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { server, base } = await serve(), browser = await chromium.launch(), posted = [];
  const laptop = { width: 1366, height: 900 }, phone = { width: 390, height: 844 };
  try {
    await call('POST', '/api/signin/ask', { mode: 'login', email: OWNER });
    const got = await call('POST', '/api/signin/verify', { mode: 'login', email: OWNER, otp: CODE });
    if (!got.body.token) throw new Error('owner sign-in ' + got.status);
    const session = Object.assign({ role: 'entity' }, got.body);
    const kept = async () => (await call('GET', '/api/books/bank/rules', null, session.token)).body;
    const before = await kept();
    ok('the api keeps written rules for this book', before.conditions_kept === true && (before.conditions || []).length === 0, JSON.stringify(before).slice(0, 200));
    const bank = (((await call('GET', '/api/books/accounts', null, session.token)).body.accounts) || []).filter((one) => String(one.code) === '1500')[0] || {};

    let page = await open(browser, base, session, laptop, posted);
    await add(page, FIRST, 'rules-first-' + Date.now() + '.csv'); // clock-ok: the clock only makes the file name unique
    await month(page, bank.account_id, '2026-11');
    await shot(page, '1-lines-laptop');
    await makeRule(page, 'CHARGES Q1');
    await shot(page, '2-form-laptop');
    await page.fill(id('bkw-value1'), 'sms alert');
    await page.fill(id('bkw-value2'), '30.00');
    await page.selectOption(id('bkw-post'), await page.locator(id('bkw-post') + ' option', { hasText: 'Bank charges' }).first().getAttribute('value'));
    if (await has(page, id('bkw-tax'))) await page.selectOption(id('bkw-tax'), { index: 1 });
    await shot(page, '3-form-filled-laptop');
    await page.click(id('bkw-save'));
    await page.waitForSelector(id('bkw-window'), { state: 'detached', timeout: 15000 }).catch(() => {});
    await settle(page);
    await shot(page, '4-saved-laptop');
    const held = (await kept()).conditions || [], rule = held[0] || {}, when = rule.when || {};
    ok('L1 the api holds the one rule: words, money out, up to 30.00', held.length === 1 && rule.side === 'out' && (when.text || []).length === 1 && when.text[0].value === 'sms alert' && when.amount_to === 3000, JSON.stringify(held));
    await page.context().close();

    page = await open(browser, base, session, laptop, posted);
    await add(page, SECOND, 'rules-second-' + Date.now() + '.csv'); // clock-ok: the clock only makes the file name unique
    await month(page, bank.account_id, '2026-12');
    await shot(page, '5-new-statement-laptop');
    const after = await suggestions(page), fits = after.filter((row) => /Q3/.test(row.line))[0] || {}, above = after.filter((row) => /YEARLY/.test(row.line))[0] || {};
    ok('L2 the line that fits is suggested bank charges by the rule', /^Your rule "sms alert" fits/.test(fits.why || '') && /bank_charges/.test(fits.posts || ''), JSON.stringify(fits));
    /* the engine takes the kind out of the entry on purpose and hands it on in the proposal's tax row (engine/bank-entry.js billTaxOf_) */
    ok('L2 the rule\'s tax kind stands on the proposal, with no tax amount', !!fits.tax && fits.tax.kind === (rule.answer || {}).tax_kind && fits.tax.tax_minor === 0, JSON.stringify({ rule: (rule.answer || {}).tax_kind, proposal: fits.tax }));
    ok('L2 the line above the amount is not taken by the rule and says why', !!above.line && !/^Your rule /.test(above.why) && /over your rule.s limit/.test(above.why), JSON.stringify(above));
    ok('L2 the page says "your rule" under the line that fits', (await lineWith(page, 'CHARGES Q3').locator(id('bank-flow-your-rule')).count()) === 1);
    ok('L2 nothing was posted', posted.length === 0, posted.length);
    await makeRule(page, 'YEARLY');
    await shot(page, '6-rule-list-laptop');

    const small = await open(browser, base, session, phone, posted);
    await month(small, bank.account_id, '2026-12');
    await shot(small, '7-lines-phone');
    await makeRule(small, 'YEARLY').then(() => shot(small, '8-form-phone'), (failure) => { console.log('  phone: no Make a rule: ' + failure.message.slice(0, 160)); return shot(small, '8-form-phone'); });
    if (await has(small, id('bkw-list'))) { await small.locator(id('bkw-list')).scrollIntoViewIfNeeded(); await shot(small, '9-rule-list-phone'); }
    await small.context().close();

    await page.click(id('bkw-forget'));
    await page.waitForSelector(id('bkw-list'), { state: 'detached', timeout: 15000 }).catch(() => {});
    const gone = await kept();
    ok('L3 after Forget the api holds no rule and none of its words', (gone.conditions || []).length === 0 && !/sms alert/i.test(JSON.stringify(gone.conditions)), JSON.stringify(gone.conditions));
    await page.context().close();
    page = await open(browser, base, session, laptop, posted);
    await month(page, bank.account_id, '2026-12');
    const last = await suggestions(page);
    ok('L3 the same statement gets no "your rule" after Forget', last.length === 2 && !last.some((row) => /your rule/.test(row.why)), JSON.stringify(last.map((row) => row.why)));
    await shot(page, '10-after-forget-laptop');
  } catch (failure) {
    ok('the walk ran to its end', false, failure.message);
  } finally {
    await browser.close();
    server.close();
    console.log('walk bank-written-rules-live: ' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
})();
