'use strict';
/**
 * e2e/walk-bank-written-rules-live.cjs — requirement 10 against a REAL api on a box (27 Dec 2026): the rule is kept by the api and read back, nothing is a stand-in.
 *   L1 a statement line → Make a rule (words + money out + up to an amount) → the api holds that one rule
 *   L2 a NEW statement: the line that fits gets the account suggested, the one above the amount does not; nothing posted
 *   L3 Forget → the api holds no rule and none of its words; the same statement gets no "your rule"
 * Pictures: rules-live-*.png at laptop (1366) and phone (390) width.
 * env: API (the box's api, never production), OWNER (@test seat), CODE (the tester code), WEB (repo root, default this repo). The page is served from this repo with /api proxied to API.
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
const FIRST = statement(['07/12/26,SMS ALERT CHARGES Q1,,07/12/26,23.60,,123176.40', '08/12/26,SMS ALERT CHARGES Q2,,08/12/26,23.60,,123152.80', '09/12/26,NEFT-UNKNOWN PARTY XYZ,N123456,09/12/26,,3500.00,126652.80']);
const SECOND = statement(['14/12/26,SMS ALERT CHARGES Q3,,14/12/26,23.60,,126629.20', '15/12/26,SMS ALERT CHARGES YEARLY,,15/12/26,99.00,,126530.20']);
const LINES = '[data-testid="bank-list"].cbl [data-status]', ALL = '[data-testid="bank-summary-all"]', CUR = '[data-testid="bank-currency"]', RULE = '[data-testid="bank-rule"]';
const settle = (page) => page.evaluate(() => new Promise((r) => requestIdleCallback(() => requestIdleCallback(() => r(true), { timeout: 3000 }), { timeout: 3000 })));
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, 'rules-live-' + name + '.png') });
const has = async (page, sel) => (await page.locator(sel).count()) > 0;

/** a fresh browser at a width, signed in, with a statement read */
async function open(browser, base, session, csv, viewport, posted) {
  const context = await browser.newContext({ viewport, locale: 'en-IN', timezoneId: 'Asia/Kolkata', serviceWorkers: 'block' });
  await context.route(/railway\.app/, (route) => route.abort());
  await context.addInitScript((kept) => { try { localStorage.setItem('cb_sess', JSON.stringify(kept)); localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_device_id', 'walk-rules'); /* the token is bound to the device that signed in */ } catch (_) { /* a blank page has no storage */ } }, session);
  const page = await context.newPage();
  page.on('pageerror', (failure) => console.log('  page error: ' + failure.message.slice(0, 200)));
  page.on('response', (response) => { if (response.status() >= 400) console.log('  page: ' + response.status() + ' ' + response.url().replace(base, '').split('?')[0]); });
  page.on('request', (request) => { if (request.method() === 'POST' && /\/api\/books\/events/.test(request.url())) posted.push(request.url()); });
  await page.goto(base + '/accounts.html#bank');
  try {
    const add = page.getByRole('button', { name: /Add a statement|Load another statement/ });
    await add.or(page.locator('#bk_preset:visible')).first().waitFor({ timeout: 30000 });
    if (!(await page.locator('#bk_preset:visible').count())) await add.first().click();
    await page.waitForSelector('[data-testid="bank-file"]', { state: 'attached', timeout: 15000 });
    if (await page.locator('#bk_preset:visible').count()) await page.selectOption('#bk_preset', 'hdfc');
    await page.setInputFiles('[data-testid="bank-file"]', { name: 'statement-' + Date.now() + '.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }); // clock-ok: the clock only makes the file name unique
    await page.waitForSelector([CUR, ALL, LINES].join(', '), { timeout: 20000 });
    if (await has(page, CUR)) { await page.fill(CUR, 'INR'); await page.click('[data-testid="bank-currency-go"]'); }
    await page.waitForSelector([ALL, LINES].join(', '), { timeout: 20000 });
    if (await has(page, ALL)) await page.click(ALL);
    await page.waitForSelector(LINES, { timeout: 15000 });
  } catch (failure) {
    await shot(page, 'stopped-' + viewport.width);
    throw failure;
  }
  await settle(page);
  return page;
}
/** open the first line's "Make a rule" */
async function makeRule(page) {
  if (!(await page.locator(RULE + ':visible').count())) { await page.click('[data-testid="bank-row-s0"] [data-caret]').catch(() => {}); await settle(page); }
  if (!(await page.locator(RULE + ':visible').count()) && (await has(page, '[data-act="flowmore"]'))) { await page.locator('[data-act="flowmore"]').first().click(); await settle(page); }
  await page.locator(RULE + ':visible').first().click({ timeout: 8000 });
  await page.waitForSelector('[data-testid="bkw-window"]', { timeout: 8000 });
}
const suggestions = (page) => page.evaluate(() => (BANK_PAGE.rows || []).filter((row) => row.stmt).map((row) => ({ line: row.stmt.narration, why: (row.sugg && row.sugg.why) || '', posts: JSON.stringify((row.sugg && (row.sugg.event || row.sugg)) || {}) })));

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

    let page = await open(browser, base, session, FIRST, laptop, posted);
    await shot(page, '1-lines-laptop');
    await makeRule(page);
    await shot(page, '2-form-laptop');
    await page.fill('[data-testid="bkw-value1"]', 'sms alert');
    await page.fill('[data-testid="bkw-value2"]', '30.00');
    await page.selectOption('[data-testid="bkw-post"]', await page.locator('[data-testid="bkw-post"] option', { hasText: 'Bank charges' }).first().getAttribute('value'));
    if (await has(page, '[data-testid="bkw-tax"]')) await page.selectOption('[data-testid="bkw-tax"]', { index: 1 });
    await shot(page, '3-form-filled-laptop');
    await page.click('[data-testid="bkw-save"]');
    await page.waitForSelector('[data-testid="bkw-window"]', { state: 'detached', timeout: 15000 }).catch(() => {});
    await settle(page);
    await shot(page, '4-saved-laptop');
    const held = (await kept()).conditions || [], rule = held[0] || {}, when = rule.when || {};
    ok('L1 the api holds the one rule: words, money out, up to 30.00', held.length === 1 && rule.side === 'out' && (when.text || []).length === 1 && when.text[0].value === 'sms alert' && when.amount_to === 3000, JSON.stringify(held));
    await page.context().close();

    page = await open(browser, base, session, SECOND, laptop, posted);
    await shot(page, '5-new-statement-laptop');
    const after = await suggestions(page), fits = after.filter((row) => /Q3/.test(row.line))[0] || {}, above = after.filter((row) => /YEARLY/.test(row.line))[0] || {};
    ok('L2 the line that fits is suggested bank charges by the rule', /your rule "sms alert"/.test(fits.why || '') && /bank_charges/.test(fits.posts || ''), JSON.stringify(fits));
    ok('L2 the line above the amount is not taken by the rule', !!above.line && !/your rule/.test(above.why), JSON.stringify(above));
    ok('L2 nothing was posted', posted.length === 0, posted.length);
    await makeRule(page);
    await shot(page, '6-rule-list-laptop');

    const small = await open(browser, base, session, SECOND, phone, posted);
    await shot(small, '7-lines-phone');
    await makeRule(small).then(() => shot(small, '8-form-phone'), (failure) => { console.log('  phone: no Make a rule: ' + failure.message.slice(0, 160)); return shot(small, '8-form-phone'); });
    if (await has(small, '[data-testid="bkw-list"]')) { await small.locator('[data-testid="bkw-list"]').scrollIntoViewIfNeeded(); await shot(small, '9-rule-list-phone'); }
    await small.context().close();

    await page.click('[data-testid="bkw-forget"]');
    await page.waitForSelector('[data-testid="bkw-list"]', { state: 'detached', timeout: 15000 }).catch(() => {});
    const gone = await kept();
    ok('L3 after Forget the api holds no rule and none of its words', (gone.conditions || []).length === 0 && !/sms alert/i.test(JSON.stringify(gone.conditions)), JSON.stringify(gone.conditions));
    await page.context().close();
    page = await open(browser, base, session, SECOND, laptop, posted);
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
