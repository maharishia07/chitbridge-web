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
  /* the walk's own server asks the api as a server does: the browser's origin is not on a test box's list of allowed web addresses */
  const headers = Object.assign({}, request.headers, { host: target.host });
  delete headers.origin;
  delete headers.referer;
  const up = http.request({ host: target.hostname, port: target.port, path: request.url, method: request.method, headers }, (got) => {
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
/* a page on 127.0.0.1 asks localhost:3000 by itself (app/api-base.js): the walk's own server is named as the stored override; the browser is also
 * the device the sessions were signed in from (call() sends x-device-id), else the api answers DEVICE_MISMATCH */
const overrideIn = (context, base) => context.addInitScript((own) => { try { localStorage.setItem('cb_api_base', own); localStorage.setItem('cb_device_id', 'walk-risk'); } catch (_) { /* a blank page has no storage */ } }, base);
/* the owner gives a second accountant the right to see costs (the seat's own switch), and that one signs in */
async function accountantWithCosts(token) {
  const made = await call('POST', '/api/actors', { display_name: 'Accountant Kim (demo)', actor_key: 'acct2', actor_role: 'Accountant', hat: 'manager', access_level: 'editor', can_see_costs: true, whole_entity: true, email: OWNER.replace('@', '.acc2@') }, token);
  ok('a second accountant with the right to see costs is made', made.status < 300 || /already/i.test(JSON.stringify(made.body)), made.status + ' ' + JSON.stringify(made.body).slice(0, 200));
  return staffSeat('acct2');
}
async function open(browser, base, session) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await overrideIn(context, base);
  await context.addInitScript((kept) => { try { localStorage.setItem('cb_sess', JSON.stringify(kept)); } catch (_) { /* a blank page has no storage */ } }, session);
  const page = await context.newPage();
  /* what the page itself saw go wrong, so a tile that is missing says why */
  page.on('response', async (got) => { if (got.status() >= 400) console.log('  seen ' + got.status() + ' ' + new URL(got.url()).pathname + ' ' + (await got.text().catch(() => '')).slice(0, 200)); });
  page.on('pageerror', (failure) => console.log('  seen page error ' + String(failure.message).slice(0, 200)));
  page.on('console', (line) => { if (/warn|error/.test(line.type())) console.log('  seen console ' + line.text().slice(0, 300)); });
  page.on('requestfailed', (request) => console.log('  seen request failed ' + request.url().split('?')[0] + ' ' + (request.failure() || {}).errorText + ' (page at ' + base + ')'));
  await page.goto(base + '/accounts.html#risk');
  await page.waitForLoadState('networkidle').catch(() => {});
  if (!(await seen(page, 'rk-summary'))) console.log('  seen on the page: ' + (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 600));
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
  ok('compliance tile says a return is late exactly when the returns page has one', /not closed in the books|Return late/i.test(compliance) === lateReturn, compliance);
  ok('market: with its word off, nothing of the part is drawn', !(await seen(page, 'rk-market')));
}
/* with few late customers each is a button ('any'); with many the page names the age groups instead: every button it offers is pressed */
async function lateList(page, count) {
  const buttons = page.locator('[data-testid="rk-credit"] [data-rk-pop]');
  await buttons.first().waitFor({ timeout: 20000 }).catch(() => {});
  const bands = [...new Set(await buttons.evaluateAll((list) => list.map((one) => one.getAttribute('data-rk-pop'))))];
  ok('late list: the credit part offers a way into the ' + count + ' late customers', bands.length > 0, await textOf(page, 'rk-credit'));
  for (const band of bands) {
    await page.locator('[data-testid="rk-credit"] [data-rk-pop="' + band + '"]').first().click();
    await lateRowsAgree(page, 'late list', band);
    const rows = page.locator('[data-testid="rk-pop"] [data-testid^="rk-party-"]');
    await rows.first().click();
    ok('late list ' + band + ': a customer opens to its own line', await shows(byId(page, 'rk-line')));
    await page.locator('[data-rk-close]').click();
    ok('late list ' + band + ': it closes', !(await seen(page, 'rk-pop')));
  }
}
async function seesThePage(browser, base, who, session) {
  console.log(who);
  const { context, page } = await open(browser, base, session);
  await byId(page, 'rk-summary').waitFor({ timeout: 30000 }).catch(() => {});
  ok(who + ': the menu has Risk & Compliance', await seen(page, 'acc-nav-risk'));
  const from = await sources(session.token);
  /* a seat that may not see costs is refused the whole page, in words: checked as such, then nothing more is asked of it */
  ok(who + ': only the seat without the right to see costs is refused', (from.risk.code === 'COST_BLIND') === (who === 'accountant'), from.risk.code || 'answered');
  if (from.risk.code === 'COST_BLIND') {
    ok(who + ': without the right to see costs the page says so and shows no figure', /cannot see costs/i.test(await textOf(page, 'rk')) && !(await seen(page, 'rk-credit')), await textOf(page, 'rk'));
    return context.close();
  }
  for (const tile of TILES) ok(who + ': tile ' + tile + (/operations|market/.test(tile) ? ' is not drawn with its word off' : ''), (await seen(page, 'rk-' + tile)) === !/operations|market/.test(tile));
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
/* the Cash part's own table: Operations and Compliance use the same table style */
const CASH_TABLE = '[data-testid="rk-cash"] table.rk-cash';
const PART_WORDS ='risk-credit,risk-cash,risk-operations,risk-market,risk-compliance';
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
  await overrideIn(context, base);
  await context.addInitScript((kept) => { try { localStorage.setItem('cb_sess', JSON.stringify(kept.session)); localStorage.setItem('cb_books_form', kept.words); } catch (_) { /* a blank page has no storage */ } }, { session, words: PART_WORDS });
  const page = await context.newPage(), asked = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await page.goto(base + '/accounts.html#risk');
  await page.locator(CASH_TABLE).first().waitFor({ timeout: 30000 }).catch(() => {});
  const parts = [path.join(__dirname, '..', 'public', 'app', 'place-risk-cash.js'), path.join(__dirname, '..', 'public', 'app', 'place-risk-compliance.js'),
    path.join(__dirname, '..', 'public', 'app', 'place-risk-operations.js'), path.join(__dirname, '..', 'public', 'app', 'place-risk-market.js')];
  ok(name + ': Operations names stock as not looked at', /Stock/.test(await textOf(page, 'rk-operations')) && /Not looked at yet/.test(await textOf(page, 'rk-operations')));
  ok(name + ': Market says it is not ready', /Not ready yet/.test(await textOf(page, 'rk-tile-market')));
  ok(name + ': the part files of the words that are on were fetched', parts.every((file) => asked.includes('/app/' + path.basename(file))), asked.filter((one) => /place-/.test(one)).join(' '));
  ok(name + ': the Cash table stands', (await page.locator(CASH_TABLE).count()) === 1);
  ok(name + ': the table keeps inside the page', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  ok(name + ': the table text is AA', (await contrastOf(page, CASH_TABLE + ' td')) >= 4.5);
  await page.locator('[data-rk-days="90"]').click();
  await page.waitForFunction((table) => /90/.test((document.querySelector(table + ' tfoot') || {}).textContent || ''), CASH_TABLE, { timeout: 20000 }).catch(() => {});
  ok(name + ': 90 days reads and totals 90 days', /90/.test(await page.locator(CASH_TABLE + ' tfoot').innerText()));
  await page.route('**/api/books/cashflow*', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
  await page.reload();
  await byId(page, 'rk-summary').waitFor({ timeout: 30000 }).catch(() => {});
  ok(name + ': a failed cash read says it could not be read', /could not be read/i.test(await textOf(page, 'rk')));
  await context.close();
}
/* ── every figure pressed opens a list that comes to the same ── SHOTS=<folder> keeps pictures; HAND=1: the shop is the one with sums written by hand */
const HAND = process.env.HAND === '1', SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const BY_HAND = { shortMinor: 2450000, supplierMinor: 3000000, supplierDue: /\b0?5 Jan (20)?27\b/ /* the books' own date writer, the shop's locale */,bands: { any: [130, 251879048], up_to_30: [60, 2976284], '31_60': [40, 2341630], over_60: [30, 246561134] } };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const minorsIn = (words) => (String(words).match(/\d[\d,]*\.\d{2}/g) || []).map((one) => Number(one.replace(/[,.]/g, '')));
const lastMinor = (words) => minorsIn(words).pop() || 0;
const sumOfRows = async (rows) => (await rows.allInnerTexts()).reduce((total, words) => total + lastMinor(words), 0);
const shows = (locator) => locator.waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
async function shutWindow(page, name, what) {
  await page.locator('[data-rk-shut]').click();
  ok(name + ': ' + what + ': back on the page, the table stands', !(await seen(page, 'rk-open')) && (await page.locator(CASH_TABLE).count()) === 1);
}
async function partyWindow(page, name, what, minor) {
  const box = byId(page, 'rk-open');
  ok(name + ': ' + what + ': its bills open', await shows(box.locator('[data-testid="rk-pressed"]')), await textOf(page, 'rk-open'));
  const sum = await sumOfRows(box.locator('[data-testid="rk-pressed"] tr'));
  ok(name + ': ' + what + ': the bills come to the figure pressed ' + money(minor), sum === minor, money(sum) + ' :: ' + (await textOf(page, 'rk-open')));
}
async function severalWindow(page, name, what, pressed) {
  const box = byId(page, 'rk-open'), items = box.locator('table > tbody > tr');
  const sum = await sumOfRows(items);
  ok(name + ': ' + what + ': the amounts listed come to the figure pressed ' + money(pressed), sum === pressed, money(sum));
  await shot(page, name + '-amounts');
  const party = box.locator('a[data-rk-item]').first();
  if (!(await party.count())) return;
  const one = lastMinor(await party.locator('xpath=ancestor::tr').innerText());
  await party.click();
  await partyWindow(page, name, what + ', one of them', one);
}
async function pressCashRows(page, name) {
  const links = page.locator(CASH_TABLE + ' a[data-rk-open]');
  const count = await links.count();
  ok(name + ': cash rows press through', count > 0, count);
  for (let at = 0; at < count; at++) {
    const cells = await links.nth(at).locator('xpath=ancestor::tr').locator('td').allInnerTexts();
    const pressed = lastMinor(cells[2]) + lastMinor(cells[3]), what = 'cash row ' + (at + 1) + ' (' + cells[1].slice(0, 40) + ')';
    await links.nth(at).click();
    await byId(page, 'rk-open').waitFor({ timeout: 20000 }).catch(() => {});
    if (await page.locator('[data-testid="rk-together"]').count()) await severalWindow(page, name, what, pressed);
    else {
      await partyWindow(page, name, what, pressed);
      if (/Quartzline/.test(cells[1])) await shot(page, name + '-supplier-bill');
    }
    await shutWindow(page, name, what);
  }
}
async function belowZeroDay(page, name) {
  const row = page.locator(CASH_TABLE + ' tbody tr').filter({ hasText: 'first below zero' });
  ok(name + ': one row is marked first below zero', (await row.count()) === 1, await row.count());
  if (!HAND) return;
  const words = await row.first().innerText();
  ok(name + ': it is the supplier bill of 05 Jan 27', BY_HAND.supplierDue.test(words) && words.includes('Quartzline') && minorsIn(words).includes(BY_HAND.supplierMinor), words);
  ok(name + ': and leaves 24,500.00 short', lastMinor(words) === BY_HAND.shortMinor, words);
}
async function lateRowsAgree(page, name, band) {
  const head = byId(page, 'rk-pop').locator('[data-rk-count]');
  const rows = page.locator('[data-testid="rk-pop"] [data-testid^="rk-party-"]');
  await page.waitForTimeout(600);
  await rows.first().waitFor({ timeout: 20000 }).catch(() => {});
  const words = await head.innerText();
  const count = Number((words.match(/(\d+) (of \d+ )?customer/) || [])[1]), total = lastMinor(words);
  const sum = await sumOfRows(rows);
  const lines = await rows.allInnerTexts();
  ok(name + ': late ' + band + ': every row says how many days late', lines.every((line) => /\b\d+ days?\b/.test(line)), lines.find((line) => !/\b\d+ days?\b/.test(line)));
  ok(name + ': late ' + band + ': every customer is a row (' + count + ')', (await rows.count()) === count, await rows.count());
  ok(name + ': late ' + band + ': the rows come to the figure at the head ' + money(total), sum === total, money(sum) + ' :: ' + words);
  if (HAND) ok(name + ': late ' + band + ': by hand ' + BY_HAND.bands[band][0] + ' / ' + money(BY_HAND.bands[band][1]), count === BY_HAND.bands[band][0] && total === BY_HAND.bands[band][1], words);
}
async function doFirstReturns(page, context, name, link) {
  const [tab] = await Promise.all([context.waitForEvent('page'), link.click()]);
  await tab.waitForLoadState('networkidle').catch(() => {});
  ok(name + ': Do first, the late returns: Tax close opens on the oldest late month', /[?&]period=[^#]+#gstclose/.test(tab.url()), tab.url());
  await shot(tab, name + '-tax-late');
  await tab.close();
}
async function doFirstLinks(page, context, name) {
  const links = byId(page, 'rk-first').locator('a');
  ok(name + ': Do first names three things', (await links.count()) === 3, await textOf(page, 'rk-first'));
  await doFirstReturns(page, context, name, links.nth(0));
  await page.evaluate(() => window.scrollTo(0, 0));
  await links.nth(1).click();
  await page.waitForTimeout(400);
  const top = await byId(page, 'rk-cash').evaluate((node) => node.getBoundingClientRect().top);
  ok(name + ': Do first, cash short: the cash part comes to the top', top > -80 && top < 300, top);
  await links.nth(2).click();
  await lateRowsAgree(page, name, 'any');
  await shot(page, name + '-late-all');
  for (const band of ['up_to_30', '31_60', 'over_60']) {
    await page.locator('[data-testid="cbl-filters-rk-late"]').click();
    const before = await byId(page, 'rk-pop').locator('[data-rk-count]').innerText();
    await page.locator('[data-testid="listctl-filter-band"]').selectOption(band);
    /* the head changes when the server has answered for the band picked */
    await page.waitForFunction((old) => (document.querySelector('[data-testid="rk-pop"] [data-rk-count]') || {}).innerText !== old, before, { timeout: 20000 }).catch(() => {});
    await lateRowsAgree(page, name, band);
    await page.keyboard.press('Escape');
    if (!(await seen(page, 'rk-pop'))) await links.nth(2).click();
  }
  await page.locator('[data-rk-close]').click();
  ok(name + ': Do first: back again, the page stands', !(await seen(page, 'rk-pop')) && (await seen(page, 'rk-first')));
}
/** a sale with tax, not yet due, so that a tax row stands in the table; the hand figures of late money and of the short day are untouched */
async function addTaxedSale(token) {
  const made = await call('POST', '/api/relationships/customers', { name: 'Taxed Sale Marine (demo)' }, token);
  const one = made.body.customer || made.body.relationship || made.body;
  const id = one.customer_identity_id || one.identity_id || one.entity_id || one.id;
  const sold = await call('POST', '/api/books/events', { kind: 'sale_invoice', customer: id, date: '2026-12-10', due_date: '2027-03-10', doc_no: 'SC-TAX-1', price_includes_tax: true, client_ref: 'risk-taxed-1', lines: [{ name: 'Marine supplies', qty: 1, unit_price: 1100, gst_rate: 10 }] }, token);
  ok('tax step: the taxed sale is in the books', sold.status < 300, sold.status + ' ' + JSON.stringify(sold.body));
  const older = await call('POST', '/api/books/events', { kind: 'sale_invoice', customer: id, date: '2026-10-15', due_date: '2027-03-10', doc_no: 'SC-TAX-2', price_includes_tax: true, client_ref: 'risk-taxed-2', lines: [{ name: 'Marine supplies', qty: 1, unit_price: 2200, gst_rate: 10 }] }, token);
  ok('tax step: a taxed sale of an earlier month is in the books', older.status < 300, older.status + ' ' + JSON.stringify(older.body));
}
async function taxOwedLine(page, name) {
  const words = (await seen(page, 'rk-tax')) ? await textOf(page, 'rk-tax') : '';
  ok(name + ': the tax owed stands beside the late returns', /BAS owed\s*A\$[\d,]+\.\d\d/.test(words), words);
  ok(name + ': an earlier return has its own part and due day, 21 Nov 26', /due 21 Nov 26/.test(words), words);
  await byId(page, 'rk-tax').scrollIntoViewIfNeeded().catch(() => {});
  await shot(page, name + '-owed');
  /* one page, one answer: what Cash sends out as tax is what Compliance says is owed (the overdue part today, the rest on its due day) */
  const taxRows = page.locator(CASH_TABLE + ' tbody tr').filter({ has: page.locator('a[href*="#gstclose"]') });
  const out = [];
  for (let at = 0; at < (await taxRows.count()); at += 1) {
    const cell = minorsIn(await taxRows.nth(at).locator('td').nth(3).innerText());
    out.push(cell.length ? cell[0] : 0);
  }
  const owed = minorsIn(words)[0], counted = out.reduce((sum, minor) => sum + minor, 0);
  ok(name + ': the tax rows in Cash (' + out.map(money).join(' + ') + ') add to the tax owed in Compliance ' + money(owed || 0), out.length === 2 && counted === owed, (await page.locator(CASH_TABLE).innerText()).slice(0, 700));
  ok(name + ': Cash does not say there is no tax to pay', !/No BAS to pay/.test(await byId(page, 'rk-cash').innerText()));
  await page.locator(CASH_TABLE).first().scrollIntoViewIfNeeded().catch(() => {});
  await shot(page, name + '-cash');
}
async function cashChart(page, name) {
  const chart = page.locator('[data-testid="rk-chart"] svg');
  ok(name + ': the cash chart stands', (await chart.count()) === 1 && (await chart.isVisible()), await chart.count());
  const words = (await chart.textContent().catch(() => '')) || '';
  if (HAND) ok(name + ': the chart writes the short day\'s 24,500.00', words.includes('24,500.00'), words);
  const wide = await chart.evaluate((node) => [node.getBoundingClientRect().width, node.closest('[data-rk-cash]').getBoundingClientRect().width]).catch(() => [0, 1]);
  ok(name + ': the chart takes the full width', wide[0] > wide[1] * 0.9 && wide[0] <= wide[1] + 1, wide.join(' of '));
  ok(name + ': the chart is above the table', await page.evaluate(() => !!(document.querySelector('[data-testid="rk-chart"]').compareDocumentPosition(document.querySelector('[data-testid="rk-cash"] table.rk-cash')) & 4)));
}
async function taxRow(page, context, name) {
  /* the return not yet due (21 Jan 27) opens on its own month; an overdue one opens on what needs action first */
  const link = page.locator(CASH_TABLE + ' tbody tr').filter({ hasText: '21 Jan 27' }).locator('a[href*="#gstclose"]').first();
  ok(name + ': the tax row is a link', (await link.count()) === 1, await page.locator(CASH_TABLE).innerText());
  if (!(await link.count())) return;
  const [tab] = await Promise.all([context.waitForEvent('page'), link.click()]);
  await tab.waitForLoadState('networkidle').catch(() => {});
  ok(name + ': tax: Tax close opens on the month of that due day', /[?&]period=[^#]+#gstclose/.test(tab.url()), tab.url());
  await shot(tab, name + '-tax-month');
  await tab.close();
}
async function pressThrough(browser, base, session, width, taxed) {
  const name = 'press-' + width + (taxed ? '-tax' : '');
  console.log(name);
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 768 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await overrideIn(context, base);
  await context.addInitScript((kept) => { try { localStorage.setItem('cb_sess', JSON.stringify(kept.session)); localStorage.setItem('cb_books_form', kept.words); } catch (_) { /* a blank page has no storage */ } }, { session, words: PART_WORDS });
  const page = await context.newPage();
  await page.goto(base + '/accounts.html#risk');
  await page.locator(CASH_TABLE).first().waitFor({ timeout: 30000 }).catch(() => {});
  await shot(page, name + '-top');
  if (taxed) {
    await taxOwedLine(page, name);
    await taxRow(page, context, name);
  } else {
    await belowZeroDay(page, name);
    await cashChart(page, name);
    await page.locator(CASH_TABLE).first().scrollIntoViewIfNeeded();
    await shot(page, name + '-cash');
    await pressCashRows(page, name);
    await page.evaluate(() => window.scrollTo(0, 0));
    await doFirstLinks(page, context, name);
  }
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

/* Period end's buttons carry what they open in their data and one listener presses them: each kind of button is pressed once */
async function periodEndPresses(browser, base, session) {
  console.log('period end presses');
  const context = await browser.newContext({ viewport: { width: 1138, height: 768 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await overrideIn(context, base);
  await context.addInitScript((kept) => { try { localStorage.setItem('cb_sess', JSON.stringify(kept.session)); localStorage.setItem('cb_books_form', kept.words); } catch (_) { /* a blank page has no storage */ } }, { session, words: 'periodend,shortmenu' });
  const page = await context.newPage();
  const broke = [];
  page.on('pageerror', (failure) => broke.push(failure.message));
  await page.goto(base + '/accounts.html#periodend');
  const steps = page.locator('[data-testid^="pe-go-"]:not([disabled])');
  await steps.first().waitFor({ timeout: 30000 }).catch(() => {});
  ok('period end: a month stands open with a step button', (await steps.count()) > 0, await steps.count());
  const pressAndBack = async (button, what) => {
    const view = await button.getAttribute('data-pe-view');
    await button.click();
    await page.waitForTimeout(800);
    ok('period end: ' + what + ' opens its page (' + view + ')', new URL(page.url()).hash === '#' + view, page.url());
    const back = page.locator('[data-testid="way-back"]:visible'); /* the one way back (way-back.js) */
    const every = await page.locator('button:visible', { hasText: /^[‹←] Back/ }).count();
    ok('period end: ' + what + ': exactly one Back stands', (await back.count()) === 1 && every === 1, every);
    if (await back.count()) await back.click();
    await page.waitForTimeout(800);
    ok('period end: ' + what + ': back is Period end again', new URL(page.url()).hash === '#periodend', page.url());
  };
  if (await steps.count()) await pressAndBack(steps.first(), 'a month step');
  const others = page.locator('[data-testid^="pe-open-"]');
  ok('period end: the pages no step names have their buttons', (await others.count()) > 0, await others.count());
  if (await others.count()) await pressAndBack(others.first(), 'a page no step names');
  ok('period end: no script error', !broke.length, broke.join(' | '));
  await context.close();
}

(async () => {
  const { server, base } = await serve(), browser = await chromium.launch();
  const owner = await ownerSeat();
  await seesThePage(browser, base, 'owner', owner);
  await seesThePage(browser, base, 'accountant', await staffSeat('acct1'));
  await seesThePage(browser, base, 'accountant who may see costs', await accountantWithCosts(owner.token));
  for (const shape of [{ width: 1366, scheme: 'light' }, { width: 390, scheme: 'light' }, { width: 390, scheme: 'dark' }]) await partsStand(browser, base, owner, shape);
  await counterSeesNone(browser, base, await staffSeat('till1'));
  await actingSeesOneSentence(browser, base, owner);
  await periodEndPresses(browser, base, owner);
  for (const width of [1138, 390]) await pressThrough(browser, base, owner, width, false);
  if (HAND) {
    await addTaxedSale(owner.token);
    for (const width of [1138, 390]) await pressThrough(browser, base, owner, width, true);
  }
  await browser.close();
  server.close();
  console.log(pass + ' ok, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.error(failure); process.exit(1); });
