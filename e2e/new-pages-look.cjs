/* new-pages-look.cjs - a walk of the three new books pages in a real browser: Dues (public/app/dues-list.js over dues-side.js and cb-tile-list.js), Payables (public/app/place-paylist.js)
 * and To do (public/app/place-todolist.js), at 1366 and 390, cream and dark theme. The page's own code; a stand-in API answers inside the browser, nothing leaves it.
 * CARD      16-finance/collections
 * What each pass checks: the page is drawn · no sideways scroll · AA contrast of its own words (4.5, large words 3) against what is behind them · its headings come through the string layer (T/tx) ·
 * a failed read is said in words, "could not", with Try again, never an empty list.
 * Made-up shop in A$. Run: node e2e/new-pages-look.cjs
 */
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const books = require('./lib/books-api.cjs');
const C = require('./lib/contract.cjs');
let pass = 0, fail = 0;
const ok = (held, words) => { if (held) { pass++; console.log('  ok  ' + words); } else { fail++; console.log('  XX  ' + words); } };

const party = (id, side, balance, late, days) => ({ party_id: id, party_no: 'P-' + id, name: 'Made-up Trader ' + id, side: side, balance_minor: balance, oldest_due: '2026-11-01', disputed_minor: 0,
  buckets: { not_due: balance - late, lt_6m: late }, late_minor: late, days_late: days, late_band: days > 60 ? 'over60' : days ? 'd0_30' : 'not_due', last_contact: null, promise: null, next_step: { step: 'call' }, bill_nos: ['B-' + id] });
const PARTIES = [party('1', 'customer', 22000, 22000, 75), party('2', 'customer', 1100, 0, null), party('3', 'customer', 9000, 9000, 12),
  party('4', 'customer', 1200, 0, null), party('5', 'customer', 1300, 0, null)]; /* four rows or more: repeated row buttons then hide until pointed at, except a late row's next step */
const BANDS = { not_due: { count: 1, minor: 1100 }, d0_30: { count: 1, minor: 9000 }, d31_60: { count: 0, minor: 0 }, over60: { count: 1, minor: 22000 }, late: { count: 2, minor: 31000 } };
const BILL = { kind: 'bill', ref: 'q', party_id: 's1', name: 'Made-up Supplier', bill_no: 'MS-501', due_date: '2027-01-05', amount_minor: 3000000, after_minor: -2450000, tile: 'month' };
const PAY = { money_minor: 550000, bank_minor: 500000, drawer_minor: 50000, cheques_counted: true, total_minor: 3000000, rows: [BILL], rows_total: 1, next: null, held: [],
  tiles: { late: { count: 0, minor: 0 }, week: { count: 0, minor: 0 }, month: { count: 1, minor: 3000000 }, later: { count: 0, minor: 0 } } };
const TODO = [
  { kind: 'customers_late', count: 2, group: 'late', words: 'Two customers are late.', amount_minor: 31000, currency: 'AUD', action: { label: 'Receivables', screen: 'dues', call: 'GET /api/books/dues?side=customer' } },
  { kind: 'return_due', count: 1, group: 'soon', by: '2027-01-21', days: 26, words: 'BAS is due.', action: { label: 'Open BAS', screen: 'gst', call: 'POST /api/books/gst/close' } },
  { kind: 'receipts_unlinked', count: 178, group: 'tidy', words: '178 entries have no receipt.', action: { label: 'See them', screen: 'daybook', call: 'GET /api/books/attention?kind=unlinked' } }
].map(books.todoRow); /* the rows as the server sends them: a count, the action's call, items */
const PAGES = [
  { view: 'dues', drawn: '[data-testid="dues-list"]', read: '/api/books/dues', word: 'Late' },
  { view: 'payables', drawn: '[data-testid="pay-list-page"]', read: '/api/books/dues', word: 'In the next 7 days' },
  { view: 'todo', drawn: '[data-testid="todo-list"]', read: '/api/books/todo', word: 'What' }
];
const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

function answer(route, broken) {
  const at = new URL(route.request().url()), name = at.pathname;
  if (broken && name === broken) return json(route, 500, { error: 'made to fail', message: 'made to fail' });
  if (name === '/api/entities/me') return json(route, 200, { entity: { display_name: 'Look Shop (made up)', currency_code: 'AUD', ledger_on: true } });
  if (name === '/api/books/health') return json(route, 200, books.health({ currency: 'AUD', waiting: [] }));
  if (name === '/api/books/dues') {
    const supplier = at.searchParams.get('side') === 'supplier';
    const reply = Object.assign(books.dues(supplier ? [party('s1', 'supplier', -3000000, 0, null)] : PARTIES, { asOf: '2026-12-14', currency: 'AUD' }), { currency: 'AUD', band_totals: BANDS, pay_list: PAY });
    return json(route, 200, reply);
  }
  if (name === '/api/books/todo') return json(route, 200, TODO);
  if (name === '/api/books/accounts') return json(route, 200, { accounts: [] });
  if (name.startsWith('/api/books')) return json(route, 404, { error: 'not served by this look', message: 'not served by this look' });
  return json(route, 200, route.request().method() === 'GET' ? {} : { ok: true });
}

/* the words inside the page's own box whose contrast against the first painted ground behind them is below AA */
function faintWords(selector) {
  /* rgb(…) comes in 0 to 255, color(srgb …) (a mixed ground) in 0 to 1 */
  const parse = (text) => { const found = (text.replace('srgb', '').match(/[\d.]+/g) || []).map(Number); return text.startsWith('color(') ? found.map((v, at) => (at < 3 ? v * 255 : v)) : found; };
  const light = (rgb) => { const [r, g, b] = rgb.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ground = (node) => { for (let at = node; at; at = at.parentElement) { const c = parse(getComputedStyle(at).backgroundColor); if (c.length === 3 || c[3] > 0.5) return c.slice(0, 3); } return [255, 255, 255]; };
  const out = [];
  document.querySelectorAll(selector).forEach((box) => box.querySelectorAll('*').forEach((node) => {
    const words = Array.from(node.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
    if (!/[A-Za-z0-9]/.test(words) || node.closest('[disabled],.off') || !node.getClientRects().length) return;
    const style = getComputedStyle(node), size = parseFloat(style.fontSize), big = size >= 24 || (size >= 18.6 && Number(style.fontWeight) >= 700);
    const one = light(parse(style.color).slice(0, 3)), two = light(ground(node)), ratio = (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
    if (ratio < (big ? 3 : 4.5)) out.push(words.slice(0, 30) + ' ' + ratio.toFixed(2) + ' (' + style.color + ' on rgb ' + ground(node).join(' ') + ' <' + node.tagName.toLowerCase() + '.' + node.className + '>)');
  }));
  return out;
}

const token = () => { const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); return part({ alg: 'none' }) + '.' + part({ identity_id: 'ent-L', identity_type: 'entity', exp: 4102444800 }) + '.x'; };

async function open(browser, base, size, theme, broken, thrown) {
  const context = await browser.newContext({ viewport: size, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await context.route('**/api/**', (route) => answer(C.wrap(route), broken));
  await context.addInitScript((given) => {
    localStorage.setItem('cb_sess', JSON.stringify(given.session));
    localStorage.setItem('cb_books_form', 'dueslist,paylist,todolist');
    localStorage.setItem('cb_theme', given.theme);
  }, { session: { token: token(), role: 'entity', name: 'Look', entity: 'Look Shop' }, theme });
  const page = await context.newPage();
  page.on('pageerror', (failure) => thrown.push(failure.message));
  await page.goto(base + '/accounts.html');
  return { context, page };
}
async function show(page, view) {
  await page.waitForSelector('[data-testid="acc-nav-' + view + '"]', { state: 'attached', timeout: 20000 });
  await page.evaluate((id) => document.querySelector('[data-testid="acc-nav-' + id + '"]').click(), view);
}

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
  for (const spec of PAGES) {
    for(const size of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
      for (const theme of ['cream', 'dark']) {
        const tag = spec.view + ' @' + size.width + ' ' + theme;
        const { context, page } = await open(browser, base, size, theme, null, thrown);
        await show(page, spec.view);
        const drawn = await page.waitForSelector(spec.drawn, { timeout: 20000 }).then(() => true, () => false);
        await page.waitForTimeout(700);
        ok(drawn, tag + ': the page is drawn');
        ok(await page.evaluate(() => document.documentElement.scrollWidth) <= size.width, tag + ': no sideways scroll');
        const faint = await page.evaluate(faintWords, spec.drawn);
        ok(faint.length === 0, tag + ': AA contrast of its words' + (faint.length ? ', too faint: ' + faint.slice(0, 6).join(' | ') : ''));
        if (spec.view === 'dues') {
          const seen = await page.evaluate(() => {
            const title = document.querySelector('[data-testid="dues-title"]'), list = document.getElementById('bkl_dues');
            const step = document.querySelector('.dl-step');
            const button = step && step.querySelector('[data-testid^="dues-' + step.getAttribute('data-step') + '-"]');
            return { gap: title && list ? list.getBoundingClientRect().top - title.parentElement.getBoundingClientRect().bottom : -1, shown: button ? getComputedStyle(button).opacity : 'none' };
          });
          ok(seen.gap >= 8, tag + ': room between the top line with its button and the tiles (' + Math.round(seen.gap) + 'px)');
          ok(size.width < 700 || seen.shown === '1', tag + ': a late row shows the button of its next step without pointing at it (' + seen.shown + ')');
        }
        await page.screenshot({ path: path.join(SHOTS, 'new-pages-' + spec.view + '-' + size.width + '-' + theme + '.png') });
        await context.close();
      }
    }
    /* at 1138 wide a long name keeps its room, and the next step's button stands at one place whether it is Receive or Remind */
    if (spec.view === 'dues') {
      const long = 'Made-up Outfitters and Sons of the Long Street';
      const rows = PARTIES.map((one, at) => Object.assign({}, one, at === 0 ? { name: long } : {}, at === 2 ? { next_step: { step: 'remind' } } : {}));
      const kept = PARTIES.splice(0, PARTIES.length, ...rows);
      const mid = await open(browser, base, { width: 1138, height: 800 }, 'cream', null, thrown);
      await show(mid.page, spec.view);
      await mid.page.waitForSelector('.dl-step', { timeout: 20000 }).catch(() => {});
      await mid.page.waitForTimeout(700);
      const at = await mid.page.evaluate((name) => {
        const cells = Array.from(document.querySelectorAll('#bkl_dues .cbl-row .cbl-cell'));
        const cell = cells.find((node) => node.textContent.includes(name)) || cells.find((node) => node.getClientRects().length); /* the first cell of a row is the name */
        const lefts = Array.from(document.querySelectorAll('.dl-step')).map((step) => ({ step: step.getAttribute('data-step'), left: Math.round(step.querySelector('[data-testid^="dues-' + step.getAttribute('data-step') + '-"]').getBoundingClientRect().left) }));
        return { width: cell ? Math.round(cell.getBoundingClientRect().width) : 0, lefts };
      }, long);
      ok(at.width >= 250, 'dues @1138: the name column keeps its room (' + at.width + 'px)');
      ok(at.lefts.some((one) => one.step === 'remind') && at.lefts.some((one) => one.step === 'pay') && new Set(at.lefts.map((one) => one.left)).size === 1,
        'dues @1138: Receive and Remind stand at one x position (' + at.lefts.map((one) => one.step + ' ' + one.left).join(', ') + ')');
      await mid.page.screenshot({ path: path.join(SHOTS, 'new-pages-dues-1138-cream.png') });
      await mid.context.close();
      PARTIES.splice(0, PARTIES.length, ...kept);
    }
    /* string layer: with every word marked on its way through tx, the page's heading words carry the mark */
    const marked = await open(browser, base, { width: 1366, height: 900 }, 'cream', null, thrown);
    await marked.page.waitForFunction(() => typeof window.tx === 'function');
    await marked.page.evaluate(() => { const plain = window.tx; window.tx = (words) => '§' + plain(words); });
    await show(marked.page, spec.view);
    await marked.page.waitForSelector(spec.drawn, { timeout: 20000 }).catch(() => {});
    await marked.page.waitForTimeout(700);
    const words = await marked.page.evaluate((sel) => Array.from(document.querySelectorAll(sel)).map((n) => n.textContent).join(' '), spec.drawn);
    ok(words.includes('§'), spec.view + ': its words go through the string layer (' + (words.split('§').length - 1) + ' marked)');
    await marked.context.close();
    /* a failed read is said in words */
    const failed = await open(browser, base, { width: 390, height: 844 }, 'cream', spec.read, thrown);
    await show(failed.page, spec.view);
    await failed.page.waitForTimeout(2500);
    const said = await failed.page.evaluate(() => document.body.innerText);
    ok(/could not|couldn.t|try again/i.test(said) && !/Nobody owes|No bills|Nothing to do/i.test(said), spec.view + ': a failed read is said in words with a way to try again, never an empty list');
    await failed.context.close();
  }
  /* the walk above ran the pages' own files, not a stand-in of them */
  for (const file of ['public/app/cb-tile-list.js', 'public/app/dues-side.js', 'public/app/dues-list.js', 'public/app/place-paylist.js', 'public/app/place-todolist.js']) ok(served.has(file), 'the walk loaded ' + file);
  ok(thrown.length === 0,'no page error: ' + thrown.slice(0, 3).join(' | '));
  await browser.close();
  server.close();
  ok(...C.finish());
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('  XX crashed ' + failure.stack); process.exit(1); });
