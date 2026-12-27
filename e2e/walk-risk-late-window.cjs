'use strict';
/**
 * e2e/walk-risk-late-window.cjs — the late-customers window of Risk & Compliance in a real browser: one press gives one window (right after load, after ten
 * seconds, pressed twice), and List | Calendar works in it. The pages are served from this repo and every /api answer is made up here: no api, no seat, no code.
 * env: WEB (repo root, default this repo), SHOTS (a folder for pictures).
 */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.env.WEB || path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = process.env.SHOTS || path.join(ROOT, 'e2e', 'shots-risk-window'); /* a box run brings the pictures home */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
let pass = 0, fail = 0;
const ok = (what, cond, info) => { if (cond) { pass++; console.log('  ok   ' + what); } else { fail++; console.log('  FAIL ' + what + (info === undefined ? '' : ' :: ' + String(info).slice(0, 400))); } };
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const rows = [
  { party_id: 'ash', name: 'Ash Stores (demo)', days_late: 44, oldest_due: '2026-11-12', needs: { overdue_minor: 1010000 }, age_minor: 1010000, follow_up: {} },
  { party_id: 'birch', name: 'Birch Traders (demo)', days_late: 40, oldest_due: '2026-11-16', needs: { overdue_minor: 570000 }, age_minor: 570000, follow_up: {} }
];
const bill = (party, due, minor) => ({ party_id: party, name: party, due: due, amount_minor: minor, late: true, age: '31_60' });
const totals = { '2026-11-12': 1010000, '2026-11-16': 570000, '2026-11': 1580000 };
const answers = {
  '/api/books/risk': { as_of: '2026-12-26', currency: 'AUD', summary: { next_date: null, next: null, short: null, below_zero_now: false, not_counted: [], complete: true, accepted: null },
    kinds: ['credit', 'cash', 'operations', 'market', 'compliance'].map((key) => ({ key: key, label: key[0].toUpperCase() + key.slice(1), state: key === 'market' ? 'not_looked' : 'looked', checks: [], items: [],
      groups: key === 'credit' ? [{ rule: '31_60', words: 'Oldest bill 31 to 60 days late', count: 2, amount_minor: 1580000 }] : [], amount_minor: key === 'credit' ? 1580000 : 0, late_count: key === 'credit' ? 2 : 0, several_ages: key === 'credit' ? 1 : undefined })) },
  '/api/books/dues': { parties: rows, currency: 'AUD', side_net: { customer: { owed_minor: 1580000, paid_ahead_minor: 0, net_minor: 1580000 } }, aged_totals: { customer: { not_due: 0, d0_30: 0, d31_60: 1580000, d61_90: 0, d90_plus: 0 } }, more: false, late_count: 2, late_total_minor: 1580000, age_total_minor: 1580000,
    calendar: { bills: [bill('ash', '2026-11-12', 1010000), bill('birch', '2026-11-16', 570000)], sums: { late: totals, over_60: {}, '31_60': totals, up_to_30: {} } } },
  '/api/books/cashflow': { currency: 'AUD', days: 30, opening_minor: 0, in_minor: 0, out_minor: 0, closing_minor: 0, series: [] }
};

function serve() {
  const server = http.createServer((request, response) => {
    const url = request.url.split('?')[0];
    if (url === '/config.js') { response.writeHead(200, { 'content-type': 'text/javascript' }); return response.end('window.CB_API = location.origin;'); }
    if (url.startsWith('/api/') || url === '/health') { response.writeHead(200, { 'content-type': 'application/json' }); return response.end(JSON.stringify(answers[url] || {})); }
    const file = url === '/' ? path.join(ROOT, 'index.html') : path.join(PUB, decodeURIComponent(url).replace(/^[/]+/, ''));
    if ((url !== '/' && !file.startsWith(PUB)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); return response.end('no'); }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((res) => server.listen(0, '127.0.0.1', () => res({ server, base: 'http://127.0.0.1:' + server.address().port })));
}
const BUTTON = '[data-testid="rk-credit"] [data-rk-pop="31_60"]';
/* a made-up token of the shape the page reads (app/one-person.js): no server ever checks it here */
const claims = { identity_id: 'walk-shop', identity_type: 'entity', exp: 4102444800 };
const TOKEN = ['{"alg":"none"}', JSON.stringify(claims), 'walk'].map((part) => Buffer.from(part).toString('base64url')).join('.');
const windows = (page) => page.evaluate(() => ({ open: document.querySelectorAll('dialog.rk-pop[open]').length, all: document.querySelectorAll('dialog.rk-pop').length }));
async function load(browser, base, width, words, height) {
  const context = await browser.newContext({ viewport: { width: width || 1366, height: height || 768 },locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await context.addInitScript((kept) => {
    try {
      localStorage.setItem('cb_api_base', kept.own);
      localStorage.setItem('cb_sess', JSON.stringify({ token: kept.token, role: 'entity', name: 'Walk Shop (demo)', entity: 'Walk Shop (demo)', currency: 'AUD', country: 'AU' }));
      localStorage.setItem('cb_books_form', kept.words);
    } catch (_) { /* a blank page has no storage */ }
  }, { own: base, token: TOKEN, words: words || 'risk-calendar' });
  const page = await context.newPage(), seen = [];
  page.on('pageerror', (failure) => seen.push('page error ' + failure.message));
  page.on('console', (line) => { if (line.type() === 'error') seen.push('console ' + line.text().slice(0, 200)); });
  await page.goto(base + '/accounts.html#risk');
  const stands = await page.locator(BUTTON).first().waitFor({ timeout: 30000 }).then(() => true).catch(() => false);
  if (!stands) console.log('  seen: ' + seen.join(' | ').slice(0, 800) + ' :: ' + (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 800));
  return { context, page, seen, stands };
}
/* a real mouse: the pointer goes to the button's middle and presses; a person cannot press through a window that stands over it */
async function mousePress(page, times) {
  const box = await page.locator(BUTTON).first().boundingBox();
  const at = [box.x + box.width / 2, box.y + box.height / 2];
  if (times === 2) return page.mouse.dblclick(at[0], at[1]);
  return page.mouse.click(at[0], at[1]);
}
async function oneWindow(browser, base, what, wait, act) {
  const { context, page, seen, stands } = await load(browser, base);
  ok(what + ': the button stands', stands);
  if (stands) {
    if (wait) await page.waitForTimeout(wait);
    await act(page);
    await page.waitForTimeout(2500);
    const found = await windows(page);
    ok(what + ': exactly one window', found.open === 1 && found.all === 1, JSON.stringify(found) + ' ' + seen.join(' | '));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, what.replace(/[^a-z0-9]+/gi, '-') + '.png') });
  }
  await context.close();
}
async function opensAgain(browser, base) {
  const { context, page, stands } = await load(browser, base);
  if (!stands) { ok('opens again: the button stands', false); return context.close(); }
  await mousePress(page, 1);
  await page.locator('dialog.rk-pop[open] [data-rk-close]').click();
  await page.waitForTimeout(500);
  ok('after closing, no window is left', (await windows(page)).all === 0, JSON.stringify(await windows(page)));
  await mousePress(page, 1);
  await page.waitForTimeout(1500);
  const found = await windows(page);
  ok('after closing it opens again, exactly one', found.open === 1 && found.all === 1, JSON.stringify(found));
  await context.close();
}
async function calendarWorks(browser, base) {
  const { context, page, seen, stands } = await load(browser, base);
  if (!stands) { ok('calendar: the button stands', false); return context.close(); }
  await mousePress(page, 1);
  const window_ = page.locator('dialog.rk-pop[open]');
  const choice = window_.locator('[data-rk-as="calendar"]');
  ok('calendar: the window offers List | Calendar, List first', await choice.waitFor({ timeout: 15000 }).then(() => true).catch(() => false) && (await window_.locator('[data-rk-as="list"]').getAttribute('aria-pressed')) === 'true', seen.join(' | ') + ' :: ' + (await window_.innerText().catch(() => '')));
  if (await choice.count()) {
    await choice.click();
    const grid = window_.locator('[data-cbcal="risk-window"]');
    ok('calendar: the grid is drawn', await grid.waitFor({ timeout: 15000 }).then(() => true).catch(() => false), await window_.innerText().catch(() => ''));
    const listed = window_.locator('[data-testid^="rk-party-"]');
    ok('calendar: the list still holds both', (await listed.count()) === 2, await listed.count());
    await grid.locator('[data-cbcal-day="2026-11-12"]').click().catch(() => {});
    await page.waitForTimeout(500);
    ok('calendar: a day narrows the list to its customer', (await listed.count()) === 1 && /Ash/.test(await listed.first().innerText().catch(() => '')), await listed.count());
    await grid.locator('[data-cbcal-day="2026-11-12"]').click().catch(() => {});
    await page.waitForTimeout(500);
    ok('calendar: the same day again puts everybody back', (await listed.count()) === 2, await listed.count());
    ok('calendar: the month says the server\'s total, 15,800.00', /15,800\.00/.test(await grid.innerText().catch(() => '')), await grid.innerText().catch(() => ''));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'calendar.png') });
  }
  const who = await window_.locator('[data-rk-who]').innerText().catch(() => '');
  ok('the line says whose it is and the day', who === 'Walk Shop (demo) · late on 26 Dec 2026 · AUD', who);
  await context.close();
}
/* the page with its parts on and the window, at the two screens Athi reads them at: one screen, one part at a time */
async function pictures(browser, base, width, height) {
  const { context, page, stands } = await load(browser, base, width, 'risk-calendar,risk-credit,risk-cash,risk-compliance', height);
  ok('at ' + width + ': the page stands', stands);
  if (!stands) return context.close();
  await page.waitForTimeout(2000);
  ok('at ' + width + ': it says how many have bills in more than one age', /1 customer has bills in more than one age/.test(await page.locator('body').innerText()));
  for (const part of ['cash', 'compliance', 'credit']) {
    await page.locator('[data-testid="cb-figure-item-' + part + '"]').click();
    await page.waitForTimeout(1000);
    ok('at ' + width + ': ' + part + ' alone is shown', (await page.locator('.rk-card').count()) === 1 && (await page.locator('[data-testid="rk-' + part + '"]').isVisible()));
    ok('at ' + width + ': ' + part + ' keeps to one screen', await page.evaluate(() => { const box = document.querySelector('.content'); return box.scrollHeight <= box.clientHeight + 1; }));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, part + '-' + width + '.png') });
  }
  await mousePress(page, 1);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(SHOTS, 'window-list-' + width + '.png') });
  await page.locator('dialog.rk-pop[open] [data-rk-as="calendar"]').click().catch(() => {});
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(SHOTS, 'window-calendar-' + width + '.png') });
  await context.close();
}

(async () => {
  const { server, base } = await serve(), browser = await chromium.launch();
  await oneWindow(browser, base, 'one press right after load', 0, (page) => mousePress(page, 1));
  await oneWindow(browser, base, 'one press after ten seconds', 10000, (page) => mousePress(page, 1));
  await oneWindow(browser, base, 'a double press right after load', 0, (page) => mousePress(page, 2));
  await oneWindow(browser, base, 'a double press after ten seconds', 10000, (page) => mousePress(page, 2));
  await oneWindow(browser, base, 'one scripted click() right after load', 0, (page) => page.locator(BUTTON).first().evaluate((node) => node.click()));
  await oneWindow(browser, base, 'two scripted click()s', 0, (page) => page.locator(BUTTON).first().evaluate((node) => { node.click(); node.click(); }));
  await opensAgain(browser, base);
  await calendarWorks(browser, base);
  await pictures(browser, base, 1138, 722);
  await pictures(browser, base, 1423, 903);
  await browser.close();
  server.close();
  console.log(pass + ' ok, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.error(failure); process.exit(1); });
