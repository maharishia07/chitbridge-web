/* firm-bank-look.cjs - THE FIRM'S FIRST PAGE "All clients: bank against books" PAINTED: the Home in a real browser, a stand-in api answering inside the page (nothing leaves the browser).
 * NOT a signed-in run against a server: the answers are made here in the shape lib/books-practice-bank.js gives (proved apart on a real database); names and figures are invented.
 * Proof: the difference stands beside the name and is in sight at laptop and phone width; clients that differ are on top; a client without a statement is said in words; one press on a client opens that client's Bank.
 * Covers public/app/books-practice-bank.js: AA contrast of the table's words, a list that could not be read is said in words and never "0 clients", every word goes through the string layer T( = tx ).
 * Pictures: e2e/shots/firm-bank-{7,150}-{1366,390}.png
 * Run: node e2e/firm-bank-look.cjs
 */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) { pass++; console.log('  ok  ' + what); } else { fail++; console.log('  XX  ' + what); } };

const MONTHS = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
/** one client as the server answers it: state, the difference in minor units (bank minus books), the months missing, the lines still to answer */
function client(n, name, state, difference, missing, open) {
  const none = state === 'statement_missing';
  const account = {
    account_id: id(9000 + n), code: '1100', name: 'Bank', label: null, state: none ? 'no_statement' : state, statement_to: none ? null : '2026-11-30', days_old: none ? null : 27, currency: 'AUD',
    bank_minor: none || state === 'no_balance' ? null : 1000000 + difference, books_minor: 1000000, bank_minus_books_minor: state === 'agree' || state === 'differ' ? difference : null, missing_months: missing, open_lines: open, uncounted_statements: 0
  };
  return {
    entity_id: id(n), name, country: 'AU', role: 'auditor', grant: { can_see_costs: true, read_only: true }, health: { status: 'good', words: 'Doing well', reasons: [] },
    bank_books: { state, statement_missing: missing.length > 0, months: MONTHS.map((month) => ({ month, have: !missing.includes(month) })), difference: state === 'differ' ? [{ currency: 'AUD', difference_minor: Math.abs(difference), accounts_differing: 1 }] : [], open_lines: open, accounts: [account] }
  };
}
const SEVEN = [
  client(1, 'Kelpfield Timber (demo)', 'agree', 0, [], 0),
  client(2, 'Harbourline Freight (demo)', 'differ', 107800, [], 5),
  client(3, 'Lowtide Cleaning (demo)', 'agree', 0, [], 0),
  client(4, 'Gullwing Ferries (demo)', 'differ', -4500, [], 1),
  client(5, 'Saltpan Joinery (demo)', 'statement_missing', 0, MONTHS, 0),
  client(6, 'Marram Grass Nursery (demo)', 'no_balance', 0, [], 0),
  client(7, 'Curlew Bay Bakery (demo)', 'differ', -220000, ['2026-09'], 2)
];
SEVEN[0].bank_books.months[0].have = null; /* books that began in July: June is not due */
const MANY = SEVEN.concat(Array.from({ length: 143 }, (_, k) => {
  const n = k + 8, kind = n % 9;
  const name = ['Seagrass', 'Tern Point', 'Driftwood', 'Sandbar', 'Breakwater', 'Mooring', 'Lantern'][n % 7] + ' ' + ['Joinery', 'Cafe', 'Cleaning', 'Motors', 'Florist', 'Studio'][n % 6] + ' ' + n + ' (demo)';
  if (kind === 0) return client(n, name, 'differ', (n % 2 ? 1 : -1) * (n * 911), [], n % 4);
  if (kind === 1) return client(n, name, 'statement_missing', 0, ['2026-11'], 0);
  return client(n, name, 'agree', 0, [], 0);
}));
function answer(clients) {
  const of = (state) => clients.filter((c) => c.bank_books.state === state);
  const differing = of('differ');
  const tiles = { clients: clients.length, agree: of('agree').length, differ: differing.length, statement_missing: clients.filter((c) => c.bank_books.statement_missing).length, not_checked: clients.filter((c) => c.bank_books.state !== 'agree' && c.bank_books.state !== 'differ').length, not_shown: 0, difference: differing.length ? [{ currency: 'AUD', difference_minor: differing.reduce((sum, c) => sum + c.bank_books.difference[0].difference_minor, 0), accounts_differing: differing.length }] : [] };
  return { rule: 'x', words: {}, today: '2026-12-27', band: { pipeline: [], health: [] }, clients, total: clients.length, page: 1, limit: 200, has_more: false, truncated: false, ended: [], own_trade: false, bank_books: { as_at: '2026-12-27', months: MONTHS, tiles } };
}
const token = () => { const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); return b64({ alg: 'none' }) + '.' + b64({ identity_id: 'ent-firm', identity_type: 'entity', exp: 4102444800 }) + '.x'; };
const reply = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

async function look(browser, base, clients, width, height) {
  const tag = clients.length + '-' + width;
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const asked = [], errors = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort()); /* registered first: the later route wins, so the api stand-in below still answers */
  await page.route('**/api/**', (route) => {
    const at = new URL(route.request().url());
    if (at.pathname === '/api/books-grants/practice') { asked.push(at.search); return reply(route, answer(clients)); }
    if (at.pathname === '/api/entities/me') return reply(route, { is_practice: true, entity: { display_name: 'Wattle Ridge Practice (demo)', currency_code: 'AUD', country: 'AU' } });
    return reply(route, route.request().method() === 'GET' ? {} : { ok: true });
  });
  await page.addInitScript((tok) => {
    localStorage.setItem('cb_practice_hint', '1:' + tok.slice(-12));
    localStorage.setItem('cb_sess', JSON.stringify({ token: tok, identity_id: 'ent-firm', identity_type: 'entity', display_name: 'Wattle Ridge Practice (demo)' }));
    localStorage.setItem('cb_books_form', 'firmbank');
    localStorage.setItem('cb_locale', 'en-AU'); /* an Australian shop's form of a day */
  }, token());
  await page.goto(base + '/index.html');
  const drawn = await page.waitForSelector('[data-testid="firmbank"]', { timeout: 25000 }).then(() => true, () => false);
  ok(drawn, tag + ': the view is drawn (errors: ' + errors.slice(0, 3).join(' | ') + ')');
  if (!drawn) { await page.screenshot({ path: path.join(SHOTS, 'firm-bank-' + tag + '.png') }); await context.close(); return; }
  ok(asked.some((q) => q.indexOf('bank_books=1') >= 0), tag + ': the list was asked with the bank words');
  await page.locator('[data-testid="firmbank"]').scrollIntoViewIfNeeded();
  const first = await page.evaluate(() => {
    const row = document.querySelector('.bpb-row'), cell = row && row.children[1];
    const box = cell && cell.getBoundingClientRect();
    return { name: row && row.children[0].textContent, text: cell && cell.textContent, right: box && Math.round(box.right), top: box && Math.round(box.top), wide: document.documentElement.scrollWidth };
  });
  ok(first.name.indexOf('Curlew Bay') >= 0 || first.name.length > 0 && /\d/.test(first.text), tag + ': a client with a difference is on top: ' + first.name + ' ' + first.text);
  ok(first.right <= width && first.wide <= width + 1, tag + ': the difference is in sight without sideways scroll (cell right ' + first.right + ', page ' + first.wide + ')');
  ok(await page.getByText('statement missing', { exact: false }).count() > 0, tag + ': a missing statement is said in words');
  const painted = await page.locator('[data-testid="firmbank"]').textContent();
  ok(painted.indexOf('27 Dec 2026') >= 0, tag + ': the day is written 27 Dec 2026');
  const saltpan = await page.locator('[data-testid="firmbank-row-' + id(5) + '"]').textContent().catch(() => '');
  if (clients.length === 7) ok(/10,000\.00/.test(saltpan) && saltpan.indexOf('no statement for the last 6 months') >= 0, tag + ': no statement still shows the books balance, and six months in one phrase: ' + saltpan);
  if (clients.length === 7 && width > 700) ok((await page.locator('[data-testid="firmbank-row-' + id(1) + '"]').textContent()).indexOf('5 of 5') >= 0, tag + ': books from July count 5 of 5, June is an empty place');
  if (clients.length === 150) ok(painted.indexOf('not explained by open lines') >= 0, tag + ': a difference with nothing to show for it says so');
  ok((await page.locator('[data-testid="firmbank-count"]').getAttribute('title') || '').indexOf('without their signs') >= 0, tag + ': the total says how it is added, on hover');
  const figures = await page.locator('.bpb-t b').allTextContents();
  ok(Number(figures[0]) === Number(figures[1]) + Number(figures[2]) + Number(figures[3]), tag + ': agree + difference + not checked = clients (' + figures.join(' ') + ')');
  await page.screenshot({ path: path.join(SHOTS, 'firm-bank-' + tag + '.png') });
  const contrast = await page.evaluate(() => {
    const parts = (colour) => colour.match(/[\d.]+/g).map(Number);
    const light = (colour) => parts(colour).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))).reduce((sum, v, k) => sum + v * [0.2126, 0.7152, 0.0722][k], 0);
    const behind = (node) => { for (let at = node; at; at = at.parentElement) { const c = getComputedStyle(at).backgroundColor, p = parts(c); if (p.length < 4 || p[3] > 0) return c; } return 'rgb(255,255,255)'; };
    return ['.bpb-x', '.bpb-g', '.bpb td.sub', '.bpb th'].map((sel) => {
      const node = document.querySelector(sel);
      if (!node || !node.offsetParent) return [sel, null];
      const a = light(getComputedStyle(node).color), b = light(behind(node));
      return [sel, Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100];
    });
  });
  ok(contrast.every(([, ratio]) => ratio === null || ratio >= 4.5), tag + ': AA contrast of the words ' + JSON.stringify(contrast));
  const through = await page.evaluate(() => {
    const own = window.tx;
    window.tx = (words) => '~' + words; /* the product's own string layer, wrapped for one redraw */
    document.querySelector('[data-testid="firmbank-tile-all"]').click();
    const said = [document.querySelector('[data-testid="firmbank"] h2').textContent, document.querySelector('[data-testid="firmbank-tile-unchecked"] span').textContent];
    window.tx = own;
    document.querySelector('[data-testid="firmbank-tile-all"]').click();
    return said;
  });
  ok(through.every((words) => words.charAt(0) === '~'), tag + ': the words go through the string layer: ' + through.join(' | '));
  await page.locator('[data-testid="firmbank-row-' + id(2) + '"]').click().catch((error) => errors.push('press: ' + error.message.slice(0, 120)));
  await page.waitForTimeout(1500);
  ok(page.url().indexOf(id(2)) >= 0 && /bank/i.test(page.url()), tag + ': one press opens that client on Bank: ' + page.url().replace(base, ''));
  await context.close();
}

/** the list read fails: said in words, never a page of "0 clients" */
async function unread(browser, base) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.route('**/api/**', (route) => {
    if (new URL(route.request().url()).pathname === '/api/books-grants/practice') return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
    return reply(route, {});
  });
  await page.addInitScript((tok) => {
    localStorage.setItem('cb_practice_hint', '1:' + tok.slice(-12));
    localStorage.setItem('cb_sess', JSON.stringify({ token: tok, identity_id: 'ent-firm', identity_type: 'entity', display_name: 'Wattle Ridge Practice (demo)' }));
    localStorage.setItem('cb_books_form', 'firmbank');
  }, token());
  await page.goto(base + '/index.html');
  const said = await page.waitForSelector('[data-testid="practice-failed"]', { timeout: 25000 }).then((node) => node.textContent(), () => '');
  ok(/could not/i.test(said) && await page.locator('[data-testid="firmbank"]').count() === 0, 'a list that could not be read is said in words, no empty bank page: ' + said.slice(0, 120));
  await context.close();
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = http.createServer((request, response) => {
    const rel = decodeURIComponent(request.url.split('?')[0]).replace(/^\/+/, '');
    const file = (!rel || rel === 'index.html') ? path.join(ROOT, 'index.html') : path.join(PUB, rel);
    if (((!file.startsWith(PUB)) && file !== path.join(ROOT, 'index.html')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); return response.end('no'); }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  for (const clients of [SEVEN, MANY]) for (const [width, height] of [[1366, 768], [390, 844]]) await look(browser, base, clients, width, height);
  await unread(browser, base);
  await browser.close();
  server.close();
  console.log(pass + ' passed, ' + fail + ' failed (firm bank look)');
  process.exit(fail ? 1 : 0);
})().catch((error) => { console.error('FAIL', error.stack || error); process.exit(1); });
