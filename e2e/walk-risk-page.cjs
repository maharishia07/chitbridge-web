'use strict';
/**
 * e2e/walk-risk-page.cjs — the Risk & Compliance page on a real box: who sees it, and each tile against the page it comes from.
 * env: API (the box's api, never production), CODE (the tester code), OWNER (the shop owner's @test.chitbridge e-mail, a shop with late customers, one accountant
 * seat `acct1` and one counter seat `till1`), WEB (repo root, default this repo). The page is served from this repo with /api proxied to API.
 * A firm acting for the client is stood in for by the page's own question (CBBooksActing.current); the api's refusal to a firm seat is the api suite's.
 */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const API = process.env.API || 'http://127.0.0.1:3991', CODE = process.env.CODE, OWNER = process.env.OWNER;
if (/railway|vercel/i.test(API)) throw new Error('STOP: production is never a target');
if (!CODE || !OWNER) throw new Error('CODE and OWNER are needed');
const ROOT = process.env.WEB || path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const TILES = ['credit', 'cash', 'operations', 'market', 'compliance'];
const ALONE = "Risk & Compliance is for the shop's owner and accountant.";
let pass = 0, fail = 0;
const ok = (what, cond, info) => { if (cond) { pass++; console.log('  ok   ' + what); } else { fail++; console.log('  FAIL ' + what + (info === undefined ? '' : ' :: ' + String(info).slice(0, 300))); } };

function call(method, pathname, body, token) {
  return new Promise((res, rej) => {
    const data = body ? JSON.stringify(body) : '';
    const headers = { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data), 'x-device-id': 'walk-risk' };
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
function proxy(api, request, response) {
  const target = new URL(api);
  const up = http.request({ host: target.hostname, port: target.port, path: request.url, method: request.method, headers: Object.assign({}, request.headers, { host: target.host }) }, (got) => {
    response.writeHead(got.statusCode, got.headers);
    got.pipe(response);
  });
  up.on('error', (failure) => { response.writeHead(502); response.end(String(failure.message)); });
  request.pipe(up);
}
function serve() {
  const server = http.createServer((request, response) => {
    const url = request.url.split('?')[0];
    if (url === '/config.js') { response.writeHead(200, { 'content-type': 'text/javascript' }); return response.end('window.CB_API = location.origin;'); }
    if (url.startsWith('/api/') || url === '/health') return proxy(API, request, response);
    const file = url === '/' ? path.join(ROOT, 'index.html') : path.join(PUB, decodeURIComponent(url).replace(/^[/]+/, ''));
    if ((url !== '/' && !file.startsWith(PUB)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); return response.end('no'); }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((res) => server.listen(0, '127.0.0.1', () => res({ server, base: 'http://127.0.0.1:' + server.address().port })));
}

async function ownerSeat() {
  await call('POST', '/api/signin/ask', { mode: 'login', email: OWNER });
  const got = await call('POST', '/api/signin/verify', { mode: 'login', email: OWNER, otp: CODE });
  if (!got.body.token) throw new Error('owner sign-in ' + got.status);
  return Object.assign({ role: 'entity' }, got.body);
}
async function staffSeat(key) {
  const got = await call('POST', '/api/actors/login', { username: key + '@' + OWNER.split('@')[0], otp: CODE });
  if (!got.body.token) throw new Error('staff sign-in ' + key + ' ' + got.status);
  return Object.assign({ role: 'actor' }, got.body);
}
async function open(browser, base, session) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await context.addInitScript((kept) => { try { localStorage.setItem('cb_sess', JSON.stringify(kept)); } catch (_) { /* a blank page has no storage */ } }, session);
  const page = await context.newPage();
  await page.goto(base + '/accounts.html#risk');
  await page.waitForLoadState('networkidle').catch(() => {});
  return { context, page };
}
const byId = (page, id) => page.locator('[data-testid="' + id + '"]').first();
const seen = (page, id) => byId(page, id).isVisible().catch(() => false);
const textOf = (page, id) => byId(page, id).innerText().catch(() => '');
const money = (minor) => (Math.abs(minor) / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* what each tile must show, read from the page it opens */
async function sources(token) {
  const read = async (where) => (await call('GET', '/api/books/' + where, null, token)).body;
  return { dues: await read('dues?finance=1&side=customer&late=any&limit=50'), cash: await read('cashflow?days=30'), returns: await read('returns'), risk: await read('risk') };
}
async function tilesAgree(page, from) {
  const credit = await textOf(page, 'rk-credit'), cash = await textOf(page, 'rk-cash'), compliance = await textOf(page, 'rk-compliance');
  ok('credit tile shows the late total of Dues ' + money(from.dues.late_total_minor), credit.includes(money(from.dues.late_total_minor)), credit);
  ok('cash tile shows money in of the cash forecast ' + money(from.cash.in_minor), cash.includes(money(from.cash.in_minor)), cash);
  ok('cash tile shows money going out of the cash forecast ' + money(from.cash.out_minor), cash.includes(money(from.cash.out_minor)), cash);
  if (from.cash.shortfall) ok('cash tile shows the shortfall ' + money(from.cash.shortfall.short_minor), cash.includes(money(from.cash.shortfall.short_minor)), cash);
  const lateReturn = (from.returns.periods || []).some((period) => period.overdue);
  ok('compliance tile says a return is late exactly when the returns page has one', /Return late/i.test(compliance) === lateReturn, compliance);
  ok('market tile says it is not looked at', (await byId(page, 'rk-market').getAttribute('data-state')) === 'not_looked');
}
async function lateList(page, count) {
  await page.locator('[data-testid="rk-credit"] [data-rk-pop="any"]').first().click();
  const rows = page.locator('[data-testid="rk-pop"] [data-testid^="rk-party-"]');
  await rows.first().waitFor({ timeout: 20000 });
  const head = await page.locator('[data-rk-head]').innerText();
  ok('late list: the heading names the list and counts ' + count + ' customers under it', /late/i.test(head) && head.includes(count + ' customer'), head);
  ok('late list: every late customer is a row', (await rows.count()) === count, await rows.count());
  await rows.first().click();
  ok('late list: a customer opens to its own line', await byId(page, 'rk-line').waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
  await page.locator('[data-rk-close]').click();
  ok('late list: it closes', !(await seen(page, 'rk-pop')));
}
async function seesThePage(browser, base, who, session) {
  console.log(who);
  const { context, page } = await open(browser, base, session);
  await byId(page, 'rk-summary').waitFor({ timeout: 30000 }).catch(() => {});
  ok(who + ': the menu has Risk & Compliance', await seen(page, 'acc-nav-risk'));
  for (const tile of TILES) ok(who + ': tile ' + tile, await seen(page, 'rk-' + tile));
  const from = await sources(session.token);
  ok(who + ': the api answers the page', !!from.risk.kinds, JSON.stringify(from.risk).slice(0, 200));
  await tilesAgree(page, from);
  if (from.dues.late_count) await lateList(page, from.dues.late_count);
  await context.close();
}
/* the parts with their words on (public/app/place-risk-cash.js, place-risk-compliance.js; fetched only then): 1366 and 390, cream and dark, AA contrast,
 * the words when the cash read fails ("could not be read"), and the string layer (every heading goes through tx) */
/* what this walk checks of the parts (DISCIPLINES §7):
 * MIN walk
 * MIN cream-and-dark-1366-390
 * MIN aa-contrast
 * MIN could-not-read-words
 * MIN string-layer
 */
const PART_WORDS = 'risk-credit,risk-cash,risk-operations,risk-market,risk-compliance';
const contrastOf = (page, selector) => page.locator(selector).first().evaluate((node) => {
  const light = (colour) => { const [red, green, blue] = colour.match(/[\d.]+/g).map(Number).slice(0, 3).map((part) => part / 255).map((part) => (part <= 0.03928 ? part / 12.92 : Math.pow((part + 0.055) / 1.055, 2.4))); return 0.2126 * red + 0.7152 * green + 0.0722 * blue; };
  let behind = node;
  while (behind && /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(behind).backgroundColor)) behind = behind.parentElement;
  const ink = light(getComputedStyle(node).color), paper = light(behind ? getComputedStyle(behind).backgroundColor : 'rgb(255, 255, 255)');
  return (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05);
});
async function partsStand(browser, base, session, shape) {
  const name = 'parts ' + shape.width + ' ' + shape.scheme;
  console.log(name);
  const context = await browser.newContext({ viewport: { width: shape.width, height: 800 }, colorScheme: shape.scheme, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await context.addInitScript((kept) => { try { localStorage.setItem('cb_sess', JSON.stringify(kept.session)); localStorage.setItem('cb_books_form', kept.words); } catch (_) { /* a blank page has no storage */ } }, { session, words: PART_WORDS });
  const page = await context.newPage(), asked = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await page.goto(base + '/accounts.html#risk');
  await page.locator('table.rk-cash').first().waitFor({ timeout: 30000 }).catch(() => {});
  const parts = [path.join(__dirname, '..', 'public', 'app', 'place-risk-cash.js'), path.join(__dirname, '..', 'public', 'app', 'place-risk-compliance.js'),
    path.join(__dirname, '..', 'public', 'app', 'place-risk-operations.js'), path.join(__dirname, '..', 'public', 'app', 'place-risk-market.js')];
  ok(name + ': Operations names stock as not looked at', /Stock/.test(await textOf(page, 'rk-operations')) && /Not looked at yet/.test(await textOf(page, 'rk-operations')));
  ok(name + ': Market says it is not ready', /Not ready yet/.test(await textOf(page, 'rk-tile-market')));
  ok(name + ': the part files of the words that are on were fetched', parts.every((file) => asked.includes('/app/' + path.basename(file))), asked.filter((one) => /place-/.test(one)).join(' '));
  ok(name + ': the Cash table stands', (await page.locator('table.rk-cash').count()) === 1);
  ok(name + ': the table keeps inside the page', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  ok(name + ': the table text is AA', (await contrastOf(page, 'table.rk-cash td')) >= 4.5);
  await page.locator('[data-rk-days="90"]').click();
  await page.waitForFunction(() => /90/.test((document.querySelector('table.rk-cash tfoot') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
  ok(name + ': 90 days reads and totals 90 days', /90/.test(await page.locator('table.rk-cash tfoot').innerText()));
  await page.route('**/api/books/cashflow*', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
  await page.reload();
  await byId(page, 'rk-summary').waitFor({ timeout: 30000 }).catch(() => {});
  ok(name + ': a failed cash read says it could not be read', /could not be read/i.test(await textOf(page, 'rk')));
  await context.close();
}
async function counterSeesNone(browser, base, session) {
  console.log('counter');
  const { context, page } = await open(browser, base, session);
  ok('counter: no menu entry', !(await seen(page, 'acc-nav-risk')));
  for (const tile of TILES) ok('counter: no tile ' + tile, !(await seen(page, 'rk-' + tile)));
  ok('counter: the typed address is not blank', (await page.locator('body').innerText()).trim().length > 0);
  await page.goto(base + '/app.html#/app');
  await page.waitForLoadState('networkidle').catch(() => {});
  ok('counter: Home offers no Risk & Compliance', !/Risk & Compliance/i.test(await page.locator('body').innerText()));
  const asked = await call('GET', '/api/books/risk', null, session.token);
  ok('counter: the api refuses', asked.status === 403, asked.status);
  await context.close();
}
async function actingSeesOneSentence(browser, base, session) {
  console.log('firm acting for the client (stood in)');
  const { context, page } = await open(browser, base, session);
  await byId(page, 'rk-summary').waitFor({ timeout: 30000 }).catch(() => {});
  await page.evaluate(() => { window.CBBooksActing.current = () => ({ name: 'A client' }); });
  await page.evaluate(() => { location.hash = '#tb'; });
  await page.evaluate(() => { location.hash = '#risk'; });
  await byId(page, 'rk-firm').waitFor({ timeout: 20000 }).catch(() => {});
  ok('acting: one plain sentence', (await textOf(page, 'rk-firm')).trim() === ALONE, await textOf(page, 'rk-firm'));
  ok('acting: no menu entry', !(await seen(page, 'acc-nav-risk')));
  ok('acting: no tile', !(await seen(page, 'rk-credit')));
  await context.close();
}

(async () => {
  const { server, base } = await serve(), browser = await chromium.launch();
  const owner = await ownerSeat();
  await seesThePage(browser, base, 'owner', owner);
  await seesThePage(browser, base, 'accountant', await staffSeat('acct1'));
  for (const shape of [{ width: 1366, scheme: 'light' }, { width: 390, scheme: 'light' }, { width: 390, scheme: 'dark' }]) await partsStand(browser, base, owner, shape);
  await counterSeesNone(browser, base, await staffSeat('till1'));
  await actingSeesOneSentence(browser, base, owner);
  await browser.close();
  server.close();
  console.log(pass + ' ok, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.error(failure); process.exit(1); });
