/* doing-walk.cjs - a walk of How we are doing (public/app/place-doing.js on the shared front-page shape public/app/figure-page.js) in a real browser: cream and dark, 1366 and 390. The page's own code;
 * a stand-in API answers inside the browser, nothing leaves it. Made-up shop in A$.
 * CARD      26-reporting-mis-and-bi/mis
 * Each pass: four figures, the chart and who owes whom are drawn · no sideways scroll · a press on a figure changes the chart · by the keyboard too · Table shows the months · AA contrast of its words ·
 * its words go through the string layer (tx) · a read that fails is said in words with a way to try again, never an amount. Run on a server: node e2e/doing-walk.cjs
 */
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const books = require('./lib/books-api.cjs');
const C = require('./lib/contract.cjs');
const { ratio } = require('./lib/contrast.cjs');
const PUB = path.join(__dirname, '..', 'public'), SHOTS = path.join(__dirname, 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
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
  profit_by_month: [month('2026-07-01', '2026-07-31', 1400000, 500000), month('2026-08-01', '2026-08-31', 1500000, 520000), month('2026-09-01', '2026-09-30', 1300000, 480000),
    month('2026-10-01', '2026-10-31', 1600000, 600000), month('2026-11-01', '2026-11-30', 1700000, 650000), month('2026-12-01', '2026-12-26', 920000, 400000, true)],
  gross: null, profit_share_bp: null,
  cash: { days: 30, opening_minor: 2345000, overdraft_minor: 0, overdraft_words: null, in_transit: [], in_transit_minor: 0, headline_includes: [], headline_minor: 2345000,
    gst: { payable_minor: 310000, owed_total_minor: 310000, due_date: '2027-01-21', counted: true, estimated: false, why: null, form: 'BAS', short: 'BAS' },
    closing_minor: 2035000, series: [], lowest: { date: '2027-01-21', balance_minor: 2035000 }, shortfall: null, words: null }
};
const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
let refuse = false;
function answer(route) {
  const name = new URL(route.request().url()).pathname;
  if (name === '/api/entities/me') return json(route, 200, { entity: { display_name: 'Look Shop (made up)', currency_code: 'AUD', ledger_on: true } });
  if (name === '/api/books/health') return json(route, 200, books.health({ currency: 'AUD', waiting: [] }));
  if (name === '/api/books/overview') return refuse ? json(route, 500, { error: 'INTERNAL', message: 'refused by this walk' }) : json(route, 200, OVERVIEW);
  if (name === '/api/books/accounts') return json(route, 200, { accounts: [] });
  if (name.startsWith('/api/books')) return json(route, 404, { error: 'not served by this walk', message: 'not served by this walk' });
  return json(route, 200, route.request().method() === 'GET' ? {} : { ok: true });
}

/* the words inside the page's own box below AA against the first painted ground behind them; lib/contrast does the maths */
async function faint(page) {
  const seen = await page.evaluate(() => {
    const hex = (text) => { const found = (text.replace('srgb', '').match(/[\d.]+/g) || []).map(Number); const rgb = text.startsWith('color(') ? found.slice(0, 3).map((v) => v * 255) : found.slice(0, 3); return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); };
    const ground = (node) => { for (let at = node; at; at = at.parentElement) { const c = getComputedStyle(at).backgroundColor; const parts = c.match(/[\d.]+/g) || []; if (c !== 'transparent' && (c.startsWith('color(') || parts.length < 4 || Number(parts[3]) > 0.5)) return hex(c); } return '#ffffff'; };
    return Array.from(document.querySelectorAll('#do_main *'))
      .filter((node) => !node.closest('[disabled],option,svg') && node.getClientRects().length && Array.from(node.childNodes).some((n) => n.nodeType === 3 && /[A-Za-z0-9]/.test(n.textContent)))
      .map((node) => ({ words: node.textContent.trim().slice(0, 30), ink: hex(getComputedStyle(node).color), ground: ground(node) }));
  });
  return seen.filter((one) => !(ratio(one.ink, one.ground) >= 4.5)).map((one) => one.words + ' ' + one.ink + ' on ' + one.ground);
}

const token = () => { const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); return part({ alg: 'none' }) + '.' + part({ identity_id: 'ent-L', identity_type: 'entity', exp: 4102444800 }) + '.x'; };

async function open(browser, base, size, theme, thrown) {
  const context = await browser.newContext({ viewport: size, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await context.route('**/api/**', (r, request) => answer(C.wrap(r), request));
  await context.addInitScript((given) => {
    localStorage.setItem('cb_sess', JSON.stringify(given.session));
    localStorage.setItem('cb_books_form', 'doing');
    localStorage.setItem('cb_theme', given.theme);
  }, { session: { token: token(), role: 'entity', name: 'Look', entity: 'Look Shop' }, theme });
  const page = await context.newPage();
  page.on('pageerror', (failure) => thrown.push(failure.message));
  await page.goto(base + '/accounts.html');
  await page.waitForSelector('[data-testid="acc-nav-overview"]', { state: 'attached', timeout: 20000 });
  return { context, page };
}
const show = (page) => page.evaluate(() => document.querySelector('[data-testid="acc-nav-overview"]').click());

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = http.createServer((request, reply) => {
    const file = path.join(PUB, decodeURIComponent(request.url.split('?')[0]));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { reply.writeHead(404); return reply.end('no'); }
    reply.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(reply);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const base = 'http://127.0.0.1:' + server.address().port, browser = await chromium.launch(), thrown = [];
  const served = new Set();
  server.on('request', (request) => served.add('public' + request.url.split('?')[0]));
  for (const size of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    for (const theme of ['cream', 'dark']) {
      const tag = '@' + size.width + ' ' + theme;
      const { context, page } = await open(browser, base, size, theme, thrown);
      await show(page);
      const drawn = await page.waitForSelector('[data-testid="cb-figure-item-income"]', { timeout: 20000 }).then(() => true, () => false);
      ok(drawn, tag + ': the page is drawn');
      if (!drawn) { await context.close(); continue; }
      ok(await page.locator('[data-testid^="cb-figure-item-"]').count() === 4, tag + ': four figures');
      ok(await page.locator('[data-testid="do-chart"] svg').count() === 1 && await page.locator('[data-testid="do-owed"]').count() === 1 && await page.locator('[data-testid="do-tax"]').count() === 1, tag + ': the chart, who owes whom and the return');
      ok(await page.evaluate(() => document.documentElement.scrollWidth) <= size.width, tag + ': no sideways scroll');
      const through = await page.evaluate(() => { const words = document.querySelector('[data-testid="do-through"]'); if (!words) return null; const range = document.createRange(); range.selectNodeContents(words); return { right: Math.max(...[...range.getClientRects()].map((line) => line.right)), edge: words.parentElement.getBoundingClientRect().right }; });
      ok(through !== null && through.right <= Math.min(through.edge, size.width - 8) + 0.5, tag + ': how far the books reach is read to its end ' + JSON.stringify(through));
      const low = await faint(page);
      ok(low.length === 0, tag + ': AA contrast of its words' + (low.length ? ', too faint: ' + low.slice(0, 6).join(' | ') : ''));
      await page.screenshot({ path: path.join(SHOTS, 'doing-' + size.width + '-' + theme + '.png') });
      await page.click('[data-testid="cb-figure-item-expense"]');
      ok(await page.locator('[data-testid="cb-figure-item-expense"][aria-pressed="true"]').count() === 1 && /Expenses/.test(await page.locator('.do-chart h2').innerText()), tag + ': a pressed figure changes the chart');
      await page.locator('[data-testid="cb-figure-item-profit"]').press('Enter');
      ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-testid')) === 'cb-figure-item-profit' && /Profit/.test(await page.locator('.do-chart h2').innerText()), tag + ': by the keyboard too, and the focus stays');
      await page.selectOption('[data-testid="do-kind"]', 'table');
      ok(await page.locator('[data-testid="do-table"] tbody tr').count() === OVERVIEW.profit_by_month.length, tag + ': the table holds the months');
      await context.close();
    }
  }
  const marked = await open(browser, base, { width: 1366, height: 768 }, 'cream', thrown);
  await marked.page.waitForFunction(() => typeof window.tx === 'function');
  await marked.page.evaluate(() => { const plain = window.tx; window.tx = (words) => '\u00a7' + plain(words); });
  await show(marked.page);
  await marked.page.waitForSelector('[data-testid="cb-figure-item-income"]', { timeout: 20000 }).catch(() => {});
  ok((await marked.page.locator('#do_main').innerText()).split('\u00a7').length > 4, 'its words go through the string layer');
  await marked.context.close();
  refuse = true;
  const unread = await open(browser, base, { width: 390, height: 844 }, 'dark', thrown);
  await show(unread.page);
  const said = await unread.page.waitForSelector('[data-testid="do-error"]', { timeout: 20000 }).then(() => true, () => false);
  ok(said && await unread.page.locator('[data-testid="do-error"] [data-testid="err-retry"]').count() === 1 && await unread.page.locator('[data-testid^="cb-figure-item-"]').count() === 0 && !/0\.00/.test(await unread.page.locator('#do_main').innerText()),
    'a read that fails is said in words with Try again, never an amount');
  await unread.context.close();
  /* the walk ran the pages' own files, not a stand-in of them */
  for (const file of ['public/app/figure-page.js', 'public/app/place-doing.js']) ok(served.has(file), 'the walk loaded ' + file);
  ok(thrown.length === 0, 'no page error: ' + thrown.slice(0, 3).join(' | '));
  await browser.close();
  server.close();
  ok(...C.finish());
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('  XX crashed ' + failure.stack); process.exit(1); });
