/* trouble-walk.cjs - a walk of the trouble maker (public/app/trouble-maker.js, let in by public/app/trouble-door.js) in a real browser, 1366 and 390. The pages' own code;
 * a stand-in API answers inside the browser, nothing leaves it. Made-up shop in A$.
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/walks-and-the-e2e-harness
 * Each width: opened from the Bank page · No network: the band says so, How we are doing says the read failed (no amount), a line sent then reaches no server; Stop: as before, the line goes once ·
 * slow: the band says so, the figures wait and then come · a reload keeps a run that is on, a reload after Stop or after its 15 minutes shows none, another tab has none ·
 * not reachable: a server that says no (an ordinary shop) and a host that is no test server. Run on a server: node e2e/trouble-walk.cjs
 */
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const books = require('./lib/books-api.cjs');
const C = require('./lib/contract.cjs');
const { ratio } = require('./lib/contrast.cjs');
const PUB = path.join(__dirname, '..', 'public'), SHOTS = path.join(__dirname, 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const OTHER_HOST = 'shop.example.com';
let pass = 0, fail = 0;
const ok = (held, words) => { if (held) { pass++; console.log('  ok  ' + words); } else { fail++; console.log('  XX  ' + words); } };

const month = (from, to, income, expense, running) => ({ from, to, running: !!running, income_minor: income, expense_minor: expense, profit_minor: income - expense });
const OVERVIEW = {
  currency: 'AUD', as_at: '2026-12-26', books_through: '2026-12-20', period: { word: 'ytd', from: '2026-07-01', to: '2026-12-26' },
  compare: { how: 'year', from: '2025-07-01', to: '2025-12-26' }, may_read_risk: true, cost_hidden: false,
  side_groups: { rcv: { count: 3, total_minor: 1260000 }, cadv: { count: 0, total_minor: 0 }, adv: { count: 0, total_minor: 0 }, pay: { count: 2, total_minor: -480000 } },
  side_net: { customer: { owed_minor: 1260000, paid_ahead_minor: 0, net_minor: 1260000 }, supplier: { owed_minor: 480000, paid_ahead_minor: 0, net_minor: 480000 } },
  income: { minor: 8420000, prior_minor: 7900000, change_bp: 658 }, expenses: { minor: 3150000, prior_minor: 3000000, change_bp: 500 }, profit: { minor: 5270000, prior_minor: 4900000, change_bp: 755 }, sales: { minor: 8600000, prior: { minor: 8000000 }, change_bp: 750 },
  aged_totals: {
    customer: { not_due: 1260000, d0_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0, worst: null, no_terms_minor: 0, terms: 'ok', balance_minor: 1260000, not_itemised_minor: 0, books_minor: 1260000 },
    supplier: { not_due: 480000, d0_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0, worst: null, no_terms_minor: 0, terms: 'ok', balance_minor: -480000, not_itemised_minor: 0, books_minor: -480000 } },
  to_collect: { minor: 1260000, parties: 3, owed_minor: 1260000, paid_ahead_minor: 0 }, to_pay: { minor: 480000, parties: 2, owed_minor: 480000, paid_ahead_minor: 0, held_minor: 0, held_bills: 0 }, bars: [{ from: '2026-12-01', to: '2026-12-26', sold_minor: 900000, running: true, last_year_minor: null }],
  weekdays: [{ iso: 1, day: '2026-12-21', sold_minor: 180000, last_year_day: '2025-12-22', last_year_minor: null }],
  profit_by_month: [month('2026-07-01', '2026-07-31', 1400000, 500000), month('2026-12-01', '2026-12-26', 920000, 400000, true)],
  gross: null, profit_share_bp: null,
  cash: { days: 30, opening_minor: 2345000, overdraft_minor: 0, overdraft_words: null, in_transit: [], in_transit_minor: 0, headline_includes: [], headline_minor: 2345000,
    gst: { payable_minor: 310000, owed_total_minor: 310000, due_date: '2027-01-21', counted: true, estimated: false, why: null, form: 'BAS', short: 'BAS' },
    closing_minor: 2035000, series: [], lowest: { date: '2027-01-21', balance_minor: 2035000 }, shortfall: null, words: null }
};
const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** what the stand-in saw: lines sent to the books, and asks at the trouble maker's door */
function answer(route, seen, doorOpen) {
  const name = new URL(route.request().url()).pathname, method = route.request().method();
  if (name === '/api/test/trouble') { seen.door++; return doorOpen ? json(route, 200, { ok: true }) : json(route, 403, { error: 'FORBIDDEN', message: 'not a test shop' }); }
  if (name === '/api/books/events' && method === 'POST') {
    seen.sent.push(route.request().postDataJSON());
    const held = C.entriesFor('POST', name)[0];
    return json(route, held ? held.status : 200, held ? held.example : { ok: true });
  }
  if (name === '/api/entities/me') return json(route, 200, { entity: { display_name: 'Look Shop (made up)', currency_code: 'AUD', ledger_on: true } });
  if (name === '/api/books/health') return json(route, 200, books.health({ currency: 'AUD', waiting: [] }));
  if (name === '/api/books/overview') return json(route, 200, OVERVIEW);
  if (name === '/api/books/accounts') return json(route, 200, { accounts: [], can_rename: false });
  if (name.startsWith('/api/books')) return json(route, 404, { error: 'not served by this walk', message: 'not served by this walk' });
  return json(route, 200, method === 'GET' ? {} : { ok: true });
}

const token = () => { const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); return part({ alg: 'none' }) + '.' + part({ identity_id: 'ent-L', identity_type: 'entity', exp: 4102444800 }) + '.x'; };

/** a page of a signed-in shop on the Bank page; doorOpen is the server's own answer to "may trouble be tried here" */
async function open(browser, base, size, thrown, doorOpen) {
  const context = await browser.newContext({ viewport: size, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  const seen = { door: 0, sent: [] };
  await context.route(/^https?:\/\/(?!127\.0\.0\.1|shop\.example\.com)/, (route) => route.abort());
  await context.route('**/api/**', (r) => answer(C.wrap(r), seen, doorOpen));
  await context.addInitScript((given) => {
    localStorage.setItem('cb_sess', JSON.stringify(given.session));
    localStorage.setItem('cb_books_form', 'doing');
  }, { session: { token: token(), role: 'entity', name: 'Look', entity: 'Look Shop' } });
  const page = await context.newPage();
  page.on('pageerror', (failure) => thrown.push(failure.message));
  await page.goto(base + '/accounts.html#bank');
  await page.waitForSelector('[data-testid="acc-nav-overview"]', { state: 'attached', timeout: 20000 });
  return { context, page, seen };
}
const show = (page) => page.evaluate(() => document.querySelector('[data-testid="acc-nav-overview"]').click());
const appears = (page, selector, ms) => page.waitForSelector(selector, { timeout: ms || 20000 }).then(() => true, () => false);
const figures = (page) => page.locator('[data-testid^="cb-figure-item-"]').count();
const banner = (page) => page.locator('[data-testid="trouble-banner"]');
const bandSays = async (page, words) => (await banner(page).isVisible()) && (await banner(page).innerText()).includes(words);

/** a reload that does not finish says why before it fails: what was still being fetched, and whether the page itself still answers */
async function reload(page) {
  const open = new Set(), add = (request) => open.add(request), done = (request) => open.delete(request);
  page.on('request', add); page.on('requestfinished', done); page.on('requestfailed', done);
  try { await page.reload(); } catch (failure) {
    const state = await Promise.race([page.evaluate(() => document.readyState), new Promise((late) => setTimeout(() => late('no answer in 5 s: the page is busy'), 5000))]).catch((e) => e.message);
    console.log('  XX  reload did not finish at width ' + page.viewportSize().width + ' · page: ' + state + ' · still fetching: ' + ([...open].map((r) => r.url()).join(' ') || 'nothing'));
    throw failure;
  } finally { page.off('request', add); page.off('requestfinished', done); page.off('requestfailed', done); }
}

/* AA contrast: the words of the trouble maker's button, box and band against the first painted ground behind them; lib/contrast does the maths */
async function faint(page, selector) {
  const seen = await page.evaluate((root) => {
    const hex = (text) => { const found = (text.replace('srgb', '').match(/[\d.]+/g) || []).map(Number); const rgb = text.startsWith('color(') ? found.slice(0, 3).map((v) => v * 255) : found.slice(0, 3); return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); };
    const ground = (node) => { for (let at = node; at; at = at.parentElement) { const c = getComputedStyle(at).backgroundColor; const parts = c.match(/[\d.]+/g) || []; if (c !== 'transparent' && (c.startsWith('color(') || parts.length < 4 || Number(parts[3]) > 0.5)) return hex(c); } return '#ffffff'; };
    return Array.from(document.querySelectorAll(root)).flatMap((box) => [box].concat(Array.from(box.querySelectorAll('*'))))
      .filter((node) => !node.closest('[disabled],option,svg') && node.getClientRects().length && Array.from(node.childNodes).some((n) => n.nodeType === 3 && /[A-Za-z0-9]/.test(n.textContent)))
      .map((node) => ({ words: node.textContent.trim().slice(0, 30), ink: hex(getComputedStyle(node).color), ground: ground(node) }));
  }, selector);
  return { read: seen.length, low: seen.filter((one) => !(ratio(one.ink, one.ground) >= 4.5)).map((one) => one.words + ' ' + one.ink + ' on ' + one.ground) };
}
async function readable(page, selector, tag, what) {
  const seen = await faint(page, selector);
  ok(seen.read > 0 && seen.low.length === 0, tag + ': AA contrast of ' + what + ' (' + seen.read + ' read' + (seen.low.length ? '; LOW ' + seen.low.slice(0, 3).join('; ') : '') + ')');
}

/** a press on the button, one tick, Start */
async function arm(page, trouble) {
  await readable(page, '[data-testid="try-trouble"]', '@' + page.viewportSize().width + ' ' + trouble, 'the button');
  await page.click('[data-testid="try-trouble"]');
  await readable(page, '[data-pop="POP236"]', '@' + page.viewportSize().width + ' ' + trouble, 'the box of choices');
  await page.check('[data-testid="trouble-' + trouble + '"]');
  await page.click('[data-testid="trouble-start"]');
}
/** one line sent to the books by the page's own caller → 'sent' or the words it failed with */
const sendLine = (page) => page.evaluate(() => api('booksEventPost', { body: { event: 'expense', class: 'bank_charges', date: '2026-12-26', amount_minor: 1200, paid_from: 'bank', client_ref: 'trouble-walk-1' } }).then(() => 'sent', (failure) => String(failure && failure.message)));

async function noNetwork(browser, base, size, thrown) {
  const tag = '@' + size.width + ' no network';
  const { context, page, seen } = await open(browser, base, size, thrown, true);
  const offered = await appears(page, '[data-testid="try-trouble"]');
  ok(offered, tag + ': the button is offered on the Bank page of a test shop');
  if (!offered) return context.close();
  await arm(page, 'off');
  ok(await bandSays(page, 'No network'), tag + ': the band says what is pretended');
  await readable(page, '[data-testid="trouble-banner"]', tag, 'the band');
  await show(page);
  ok(await appears(page, '[data-testid="do-error"]') && await figures(page) === 0 && !/0\.00/.test(await page.locator('#do_main').innerText()), tag + ': the page under it says the read failed, never an amount');
  const lost = await sendLine(page);
  ok(lost !== 'sent' && seen.sent.length === 0, tag + ': a line sent now is said to have failed and reaches no server (' + lost + ')');
  await page.screenshot({ path: path.join(SHOTS, 'trouble-' + size.width + '-off.png') });
  await page.click('[data-testid="trouble-stop"]');
  ok(!(await banner(page).isVisible()), tag + ': Stop takes the band away');
  await page.click('[data-testid="do-error"] [data-testid="err-retry"]');
  ok(await appears(page, '[data-testid="cb-figure-item-income"]') && /84,200/.test(await page.locator('[data-testid="cb-figure-item-income"]').innerText()), tag + ': the page is as before, with the same figure');
  const again = await sendLine(page);
  ok(again === 'sent' && seen.sent.length === 1 && seen.sent[0].client_ref === 'trouble-walk-1', tag + ': the same line now goes, once (' + again + ', ' + seen.sent.length + ')');
  await reload(page);
  await page.waitForTimeout(3500);
  ok(!(await banner(page).isVisible()) && await page.evaluate(() => sessionStorage.getItem('cb_trouble')) === null, tag + ': after Stop a reload shows no trouble and keeps none');
  await context.close();
}

async function slowAnswer(browser, base, size, thrown) {
  const tag = '@' + size.width + ' slow';
  const { context, page } = await open(browser, base, size, thrown, true);
  const offered = await appears(page, '[data-testid="try-trouble"]');
  ok(offered, tag + ': the button is offered');
  if (!offered) return context.close();
  await arm(page, 'slow');
  ok(await bandSays(page, 'Internet slow'), tag + ': the band says what is pretended');
  await show(page);
  await page.waitForTimeout(2000);
  ok(await figures(page) === 0 && await page.locator('[data-testid="do-error"]').count() === 0, tag + ': two seconds on, the figures still wait and nothing is called failed');
  ok(await appears(page, '[data-testid="cb-figure-item-income"]', 60000), tag + ': the slow answer then draws the page');
  await page.screenshot({ path: path.join(SHOTS, 'trouble-' + size.width + '-slow.png') });
  await page.evaluate(() => { location.hash = 'bank'; });
  await reload(page);
  ok(await appears(page, '[data-testid="trouble-banner"]', 60000) && await bandSays(page, 'Internet slow'), tag + ': a reload keeps a run that is on');
  const other = await context.newPage();
  other.on('pageerror', (failure) => thrown.push(failure.message));
  await other.goto(base + '/accounts.html#bank');
  ok(await appears(other, '[data-testid="try-trouble"]') && !(await banner(other).isVisible()), tag + ': another tab has no trouble on');
  await page.evaluate(() => { const run = JSON.parse(sessionStorage.getItem('cb_trouble')); run.until = Date.now() - 1000; sessionStorage.setItem('cb_trouble', JSON.stringify(run)); });
  await reload(page);
  await page.waitForTimeout(3500);
  ok(!(await banner(page).isVisible()), tag + ': past its minutes a reload shows none');
  await context.close();
}

/** an ordinary shop: the server says no, or the host is no test server */
async function notForCustomers(browser, base, port, thrown, served) {
  const size = { width: 1366, height: 768 };
  const before = served.get('public/app/trouble-maker.js') || 0;
  const refused = await open(browser, base, size, thrown, false);
  await refused.page.waitForTimeout(3500);
  await refused.page.click('body');
  await refused.page.waitForTimeout(1500);
  ok(refused.seen.door >= 1 && await refused.page.locator('[data-testid="try-trouble"]').count() === 0 && await refused.page.evaluate(() => !window.CBTrouble), 'a server that says no: no button, no trouble maker');
  await refused.context.close();
  const elsewhere = await open(browser, 'http://' + OTHER_HOST + ':' + port, size, thrown, true);
  await elsewhere.page.waitForTimeout(3500);
  await elsewhere.page.click('body');
  await elsewhere.page.waitForTimeout(1500);
  ok(elsewhere.seen.door === 0 && await elsewhere.page.locator('[data-testid="try-trouble"]').count() === 0 && await elsewhere.page.evaluate(() => !window.CBTrouble), 'a host that is no test server: the door is not even asked');
  ok((served.get('public/app/trouble-maker.js') || 0) === before, 'for neither is the trouble maker\'s file fetched');
  await elsewhere.context.close();
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const served = new Map();
  const server = http.createServer((request, reply) => {
    const asked = decodeURIComponent(request.url.split('?')[0]), file = path.join(PUB, asked);
    served.set('public' + asked, (served.get('public' + asked) || 0) + 1);
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { reply.writeHead(404); return reply.end('no'); }
    reply.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(reply);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const port = server.address().port, base = 'http://127.0.0.1:' + port, thrown = [];
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP ' + OTHER_HOST + ' 127.0.0.1'] });
  for (const size of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    await noNetwork(browser, base, size, thrown);
    await slowAnswer(browser, base, size, thrown);
  }
  await notForCustomers(browser, base, port, thrown, served);
  /* the walk ran the pages' own files, not a stand-in of them */
  for (const file of ['public/app/trouble-door.js', 'public/app/trouble-maker.js']) ok(served.has(file), 'the walk loaded ' + file);
  ok(thrown.length === 0, 'no page error: ' + thrown.slice(0, 3).join(' | '));
  await browser.close();
  server.close();
  ok(...C.finish());
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('  XX crashed ' + failure.stack); process.exit(1); });
