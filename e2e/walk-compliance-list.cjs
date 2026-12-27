'use strict';
/**
 * e2e/walk-compliance-list.cjs — the walk of the Compliance list on a test box: a new @test.chitbridge shop with three papers, the list at 1366 and 1138, renewal and the earlier record,
 * a counter seat refused, the switch off against develop's page, a dark 390 pass, AA contrast, the words when the page cannot be read, and the string layer.
 * env: API (a box's own api, never production), WEB (this repo's root), DEVWEB (develop's copy, for the switch-off comparison), SHOTS (folder for pictures). stdin: today's tester codes as a JSON list.
 * OWNER     cb-compliance
 */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const C = require('./lib/contract.cjs');
const API = process.env.API, ROOT = process.env.WEB || path.join(__dirname, '..'), DEVWEB = process.env.DEVWEB || '', SHOTS = process.env.SHOTS || '';
if (!API || /railway|vercel/i.test(API)) throw new Error('STOP: API must name a test box; production is never a target');
const CODES = JSON.parse(fs.readFileSync(0, 'utf8'));
const DEVICE = 'walk-compliance-list', WORDS = 'risk-compliance,renew';
const PARTS = ['public/app/place-risk-compliance.js', 'public/app/cap-readiness-renew.js'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
let pass = 0, fail = 0;
const ok = (what, cond, info) => { if (cond) { pass++; console.log('  ok   ' + what); } else { fail++; console.log('  FAIL ' + what + (info === undefined ? '' : ' :: ' + String(info).replace(/\s+/g, ' ').slice(0, 400))); } };
const day = (offset) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + offset * 864e5)); // clock-ok: the day is read in Sydney, the walk's shop country, not the server's clock day

async function call(method, where, body, token) {
  await new Promise((r) => setTimeout(r, 400));
  const headers = { 'content-type': 'application/json', 'x-device-id': DEVICE };
  if (method !== 'GET') headers['idempotency-key'] = require('crypto').randomUUID();
  if (token) headers.authorization = 'Bearer ' + token;
  const got = await fetch(API + where, { method, headers, body: body === undefined || body === null ? undefined : JSON.stringify(body) });
  const text = await got.text();
  let parsed; try { parsed = JSON.parse(text); } catch (_) { parsed = { raw: text.slice(0, 200) }; }
  return { status: got.status, body: parsed };
}
async function firstCode(where, body) {
  for (const otp of CODES) { const got = await call('POST', where, Object.assign({ otp }, body)); if (got.body.token) return got.body; }
  throw new Error('sign-in refused at ' + where);
}
async function newShop() {
  const handle = 'cl' + Date.now().toString(36).slice(-8), email = handle + '@test.chitbridge'; /* clock-ok: only to make the shop's handle unused, never a date */
  const made = await call('POST', '/api/entities/register', { email, user_id: handle, display_name: 'Wattle Lane Demo Traders', context: { country: 'AU', currency_code: 'AUD', timezone: 'Australia/Sydney' } });
  if (made.status >= 300) throw new Error('register ' + made.status + ' ' + JSON.stringify(made.body).slice(0, 200));
  await call('POST', '/api/signin/ask', { mode: 'login', email });
  const session = Object.assign({ role: 'entity' }, await firstCode('/api/signin/verify', { mode: 'login', email }));
  const setup = await call('PUT', '/api/governance/country-setup', { country: 'AU', currency: 'AUD', fy_start_month: 7, timezone: 'Australia/Sydney', tax: { registered: true, number: '53004931591', scheme: 'regular' }, particulars: { period: 'quarterly', basis: 'accrual' }, source: { country: 'walk', currency: 'walk', fy_start_month: 'walk', tax: 'walk' } }, session.token);
  console.log('  shop ' + handle + ' · country setup ' + setup.status);
  const books = await call('POST', '/api/books/enable', { walkin_grain: 'bill' }, session.token);
  console.log('  books ' + books.status);
  return { handle, email, session };
}
async function counterSeat(shop) {
  const made = await call('POST', '/api/actors', { display_name: 'Counter Robin (demo)', actor_key: 'till1', actor_role: 'Counter', access_level: 'editor', whole_entity: true, email: shop.email.replace('@', '.till@') }, shop.session.token);
  console.log('  counter seat ' + made.status + (made.status >= 300 ? ' ' + JSON.stringify(made.body).slice(0, 200) : ''));
  return Object.assign({ role: 'actor' }, await firstCode('/api/actors/login', { username: 'till1@' + shop.handle }));
}
/* three papers from the shop's own readiness list: ends in 30 days, ended 10 days ago, no last day */
async function threePapers(token) {
  const ready = (await call('GET', '/api/governance/readiness?vertical=paint&destination=EU&origin=IN', null, token)).body;
  const own = (await call('GET', '/api/governance/readiness', null, token)).body;
  const seen = new Set(), list = [].concat(own.clearances || [], ready.clearances || []).filter((one) => { const key = one.standard + '|' + one.doc; if (seen.has(key)) return false; seen.add(key); return true; });
  if (list.length < 3) throw new Error('fewer than three papers to gather: ' + list.length);
  const dates = [day(30), day(-10), null], made = [];
  for (let i = 0; i < 3; i++) {
    const one = list[i];
    const got = await call('POST', '/api/governance/compliance', { standard_key: one.standard, doc_key: one.doc, evidence_ref: 'DEMO-' + (1001 + i), valid_until: dates[i], status: 'gathered' }, token);
    ok('paper ' + (i + 1) + ' recorded (' + (dates[i] || 'no last day') + ')', got.status === 200, got.status + ' ' + JSON.stringify(got.body));
    made.push(one);
  }
  return made;
}

function proxy(request, response) {
  const target = new URL(API), headers = Object.assign({}, request.headers, { host: target.host });
  delete headers.origin;
  delete headers.referer;
  const up = http.request({ host: target.hostname, port: target.port, path: request.url, method: request.method, headers }, (got) => { response.writeHead(got.statusCode, got.headers); got.pipe(response); });
  up.on('error', (failure) => { response.writeHead(502); response.end(String(failure.message)); });
  request.pipe(up);
}
function serve(root) {
  const pub = path.join(root, 'public');
  const server = http.createServer((request, response) => {
    const url = request.url.split('?')[0];
    if (url === '/config.js') { response.writeHead(200, { 'content-type': 'text/javascript' }); return response.end('window.CB_API = location.origin;'); }
    if (url.startsWith('/api/') || url === '/health') return proxy(request, response);
    const file = path.join(pub, decodeURIComponent(url === '/' ? '/app.html' : url).replace(/^[/]+/, ''));
    if (!file.startsWith(pub) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); return response.end('no'); }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((res) => server.listen(0, '127.0.0.1', () => res({ server, base: 'http://127.0.0.1:' + server.address().port })));
}
async function open(browser, base, session, { width = 1366, scheme = 'light', words = WORDS, at = '/accounts.html#risk' } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await context.route(/railway\.app/, () => { throw new Error('STOP: a request to production'); });
  await context.addInitScript((kept) => {
    try {
      localStorage.setItem('cb_api_base', kept.base); localStorage.setItem('cb_device_id', kept.device); localStorage.setItem('cb_sess', JSON.stringify(kept.session));
      if (kept.words) localStorage.setItem('cb_books_form', kept.words);
    } catch (_) { /* a blank page has no storage */ }
  }, { base, device: DEVICE, session, words });
  const page = await context.newPage(), asked = [], broke = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  page.on('pageerror', (failure) => { broke.push(failure.message); console.log('  seen page error ' + String(failure.stack || failure.message).split('\n').join(' | ').slice(0, 900)); });
  page.on('response', async (got) => { if (got.status() >= 400 && /\/api\//.test(got.url())) console.log('  seen ' + got.status() + ' ' + new URL(got.url()).pathname); });
  await page.goto(base + at);
  await page.waitForLoadState('networkidle').catch(() => {});
  return { context, page, asked, broke };
}
const byId = (page, id) => page.locator('[data-testid="' + id + '"]').first();
const textOf = (page, id) => byId(page, id).innerText().catch(() => '');
const shot = async (page, name) => { if (SHOTS) { await byId(page, 'rk-register').scrollIntoViewIfNeeded().catch(() => {}); await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); } };
const contrast = (page, selector) => page.locator(selector).first().evaluate((node) => {
  const light = (colour) => { const [red, green, blue] = colour.match(/[\d.]+/g).map(Number).slice(0, 3).map((part) => part / 255).map((part) => (part <= 0.03928 ? part / 12.92 : Math.pow((part + 0.055) / 1.055, 2.4))); return 0.2126 * red + 0.7152 * green + 0.0722 * blue; };
  let behind = node;
  while (behind && /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(behind).backgroundColor)) behind = behind.parentElement;
  const ink = light(getComputedStyle(node).color), paper = light(behind ? getComputedStyle(behind).backgroundColor : 'rgb(255, 255, 255)');
  return (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05);
});

async function listStands(browser, base, session, width, scheme) {
  const name = 'list ' + width + ' ' + scheme;
  console.log(name);
  const { context, page, asked, broke } = await open(browser, base, session, { width, scheme });
  await byId(page, 'rk-register').waitFor({ timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const words = await textOf(page, 'rk-compliance');
  ok(name + ': the part file was fetched', asked.includes('/' + PARTS[0].replace('public/', '')), asked.filter((one) => /place-/.test(one)).join(' '));
  ok(name + ': the three counts stand', /In order/.test(await textOf(page, 'rk-counts')), await textOf(page, 'rk-counts'));
  ok(name + ': the paper ending in 30 days says Renew soon', /Renew soon/.test(words), words);
  ok(name + ': the ended paper says Expired', /Expired/.test(words), words);
  ok(name + ': the paper without a last day says so', /No end date given/.test(words), words);
  console.log('  other papers: ' + await textOf(page, 'rk-other') + ' · counts: ' + (await textOf(page, 'rk-counts')).replace(/\n/g, ' '));
  ok(name + ': months are three letters', !/Sept |June |July /.test(words), words);
  console.log('  columns: ' + JSON.stringify(await page.evaluate(() => { const box = document.querySelector('[data-testid="rk-register"]'); const row = box.querySelector('[data-testid="rk-reg-own_papers"]'); return { box: box.clientWidth, scroll: box.scrollWidth, template: row && (row.style.gridTemplateColumns || getComputedStyle(row).gridTemplateColumns), head: box.innerText.slice(0, 90).replace(/\n/g, '|'), links: box.querySelectorAll('a[data-cbsid="BKS031-B14"]').length, row: row && row.innerHTML.slice(0, 500) }; })));
  ok(name + ': the next step is on the page',(await page.locator('[data-testid="rk-register"] a[data-cbsid="BKS031-B14"]').first().isVisible().catch(() => false)));
  ok(name + ': a paper with no end date offers to add it', (await page.locator('[data-testid="rk-register"] a[data-cbsid="BKS031-B14"]', { hasText: 'Add the date' }).count()) === 1);
  const head = (await byId(page, 'rk-register').innerText()).slice(0, 120).replace(/\s+/g, ' ');
  if (width > 600) ok(name + ': when it is due stands in the row', / DUE /i.test(head), head);
  ok(name + ': nothing runs past the page',await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  ok(name + ': the red state words are AA', (await contrast(page, '[data-testid="rk-compliance"] .rk-neg').catch(() => 0)) >= 4.5, await contrast(page, '[data-testid="rk-compliance"] .rk-neg').catch((e) => e.message));
  ok(name + ': no script error', !broke.length, broke.join(' | '));
  await shot(page, 'list-' + width + '-' + scheme);
  await context.close();
}
async function renewAndEarlier(browser, base, session) {
  console.log('renew, then the earlier one');
  const { context, page, broke } = await open(browser, base, session);
  await byId(page, 'rk-register').waitFor({ timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const before = await textOf(page, 'rk-compliance');
  const link = page.locator('[data-testid="rk-compliance"] a[data-cbsid="BKS031-B14"]', { hasText: 'Renew' }).first();
  ok('renew: a Renew link stands', (await link.count()) === 1);
  const [box] = await Promise.all([context.waitForEvent('page'), link.click()]);
  box.on('console', (line) => console.log('  seen console ' + line.text().slice(0, 160)));
  box.on('pageerror', (failure) => console.log('  seen page error ' + String(failure.stack || failure.message).split('\n').join(' | ').slice(0, 900)));
  box.on('framenavigated', (frame) => { if (frame === box.mainFrame()) console.log('  seen at ' + frame.url().replace(base, '')); });
  box.on('response', (got) => { if (got.status() >= 400) console.log('  seen ' + got.status() + ' ' + new URL(got.url()).pathname); });
  await box.waitForSelector('#gd_valid', { timeout: 30000 }).catch(() => {});
  if (!(await box.locator('#gd_valid').count())) console.log('  seen instead ' + (await box.locator('body').innerText()).replace(/\n/g, ' ').slice(0, 200));
  ok('renew: the upload box of that paper opens', (await box.locator('#gd_valid').count()) === 1);
  if (SHOTS) await box.screenshot({ path: path.join(SHOTS, 'renew-box.png') });
  await box.fill('#gd_valid', day(395));
  await box.click('#gd_btn');
  await box.waitForTimeout(3000);
  await box.close();
  await page.reload();
  await byId(page, 'rk-register').waitFor({ timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const words = await textOf(page, 'rk-compliance');
  ok('earlier: the row says what it said before', /earlier: valid until/.test(words), words);
  const back = page.locator('[data-rk-putback]').first();
  ok('earlier: "Put the earlier one back" stands', (await back.count()) === 1);
  await shot(page, 'renewed-1366');
  if (await back.count()) {
    await back.click();
    await back.click();
    await page.waitForTimeout(3000);
    const after = await textOf(page, 'rk-compliance');
    /* the renewal it replaced is now the earlier one; its button widens the last column, so the proof column gives way at this width */
    const plain = (text) => text.replace(/\s+/g, ' ').replace(/ · earlier: valid until \d\d \w{3} \d\d/, '').replace(' Put the earlier one back', '').replace(' PROOF', '').replace(/ DEMO-\d+/g, '');
    ok('earlier: put back, each row says what it said before the renewal', plain(after) === plain(before) && after !== before, plain(after) + ' || before: ' + plain(before));
    await shot(page, 'put-back-1366');
  }
  ok('renew and put back: no page error', !broke.length, broke.join(' | '));
  /* two persons at once, on the server's own database: both name the earlier record they saw */
  const seen = (await call('GET', '/api/governance/readiness', null, session.token)).body.clearances.find((one) => one.earlier);
  const press = () => call('POST', '/api/governance/compliance/restore', { standard_key: seen.standard, doc_key: seen.doc, replaced_at: seen.earlier.replaced_at }, session.token);
  const both = (await Promise.all([press(), press()])).map((one) => one.status).sort();
  ok('put back at once from two places: one change, one refused', both.join() === '200,409', both.join());
  const again = await press();
  ok('the same call again changes nothing', again.status === 409 && again.body.code === 'EARLIER_CHANGED', again.status + ' ' + JSON.stringify(again.body));
  await context.close();
}
/** the server's time for the page's read without the list (as develop asks it) and with it, by turns on the same server */
async function timed(token) {
  const spent = { '/api/books/risk': [], '/api/books/risk?list=compliance': [] };
  for (let turn = 0; turn < 12; turn++) {
    for (const where of Object.keys(spent)) {
      const from = performance.now();
      const got = await call('GET', where, null, token);
      if (turn) spent[where].push(Math.round(performance.now() - from)); /* the first turn warms */
      ok('timed: ' + where + ' answers', got.status === 200 && ('register' in got.body.kinds.find((one) => one.key === 'compliance')) === where.includes('list'), got.status);
    }
  }
  for (const [where, times] of Object.entries(spent)) {
    times.sort((one, two) => one - two);
    console.log('TIME ' + where + ' middle ' + times[5] + ' ms, from ' + times[0] + ' to ' + times[10]);
  }
}
async function counterRefused(browser, base, seat) {
  console.log('counter seat');
  const answer = await call('GET', '/api/books/risk', null, seat.token);
  ok('counter seat: the server refuses the page', answer.status === 403, answer.status + ' ' + JSON.stringify(answer.body));
  const { context, page } = await open(browser, base, seat);
  await page.waitForTimeout(2500);
  ok('counter seat: no list, no paper number', !(await page.locator('[data-testid="rk-register"]').count()) && !/DEMO-100/.test(await page.locator('body').innerText()));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'counter-seat.png') });
  await context.close();
}
async function switchOff(browser, base, devBase, session) {
  console.log('switch off, against develop');
  const texts = [];
  for (const [who, from] of [['branch', base], ['develop', devBase]]) {
    const { context, page, asked } = await open(browser, from, session, { words: '' });
    await byId(page, 'rk-summary').waitFor({ timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    texts.push(await textOf(page, 'rk'));
    ok('switch off (' + who + '): the part file is not fetched', !asked.includes('/app/place-risk-compliance.js'));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'off-' + who + '.png') });
    await context.close();
  }
  ok('switch off: the page says what develop\'s page says', texts[0].length > 50 && texts[0] === texts[1], 'branch: ' + texts[0].slice(0, 200) + ' || develop: ' + texts[1].slice(0, 200));
}
async function notRead(browser, base, session) {
  console.log('the page cannot be read');
  const { context, page } = await open(browser, base, session);
  await page.route('**/api/books/risk*',(route) => C.wrap(route).fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
  await page.reload();
  await page.waitForTimeout(3000);
  ok('a failed read is said in words: could not be read', /could not be read/i.test(await textOf(page, 'rk')), await textOf(page, 'rk'));
  await context.close();
}
async function stringLayer(browser, base, session) {
  console.log('string layer');
  const { context, page } = await open(browser, base, session);
  await byId(page, 'rk-register').waitFor({ timeout: 30000 }).catch(() => {});
  await page.evaluate(() => { const plain = window.tx; window.tx = (words) => '¤' + plain(words); location.hash = '#tb'; });
  await page.waitForTimeout(1000);
  await page.evaluate(() => { location.hash = '#risk'; });
  await byId(page, 'rk-register').waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(2000);
  const words = await textOf(page, 'rk-compliance');
  ok('string layer: the list\'s words go through tx', /¤Due/i.test(words) && /¤State/i.test(words) && /¤Expired/i.test(words), words);
  await context.close();
}

(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const shop = await newShop();
  await threePapers(shop.session.token);
  const till = await counterSeat(shop);
  await timed(shop.session.token);
  const mine = await serve(ROOT), theirs = DEVWEB ? await serve(DEVWEB) : null, browser = await chromium.launch();
  if (theirs) await switchOff(browser, mine.base, theirs.base, shop.session);
  for (const [width, scheme] of [[1366, 'light'], [1138, 'light'], [390, 'dark']]) await listStands(browser, mine.base, shop.session, width, scheme);
  await counterRefused(browser, mine.base, till);
  await notRead(browser, mine.base, shop.session);
  await stringLayer(browser, mine.base, shop.session);
  await renewAndEarlier(browser, mine.base, shop.session);
  await browser.close();
  mine.server.close();
  if (theirs) theirs.server.close();
  const [conforms, said] = C.finish();
  ok(said, conforms);
  console.log(pass + ' ok, ' + fail + ' failed');
  process.exit(fail ? 1 : 0); /* a kept-alive connection held server.close and the run ended on the time limit */
})().catch((failure) => { console.log('FAIL ' + (failure.stack || failure).toString().split('\n').slice(0, 6).join(' | ')); process.exit(1); });
