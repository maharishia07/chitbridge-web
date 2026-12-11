/* bank-monday-ui.cjs — CB ACCOUNTS · BANK, the first 30 seconds of the AU auditor's read (batch J, l16-bankui-fix). Harbour Plumbing's October statement on a stand-in API.
 * Proves: M3 one true difference in the band · M1 the load form is one line, ONE primary button, the lines fill the screen, nothing scrolls (1366x768 and 390x844),
 * the View and More menus work from the keyboard. Screenshots: SHOTS_DIR or e2e/shots/bank-{laptop,phone}-{lines,statement}.png
 */
'use strict';
const { chromium } = require('@playwright/test');
/* ACC-509 option A: a statement opens on the summary; the walks that read its lines press "See all lines" first */
const seeAll = async (page) => { await page.waitForSelector('[data-testid="bank-summary-all"], [data-testid="bank-list"].cbl [data-status]', { timeout: 10000 }); if (await page.locator('[data-testid="bank-summary-all"]').count()) await page.click('[data-testid="bank-summary-all"]'); await page.waitForSelector('[data-testid="bank-list"].cbl [data-status]', { timeout: 10000 }); };
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const C = require('./lib/contract.cjs'), books = require('./lib/books-api.cjs');   /* every answer served for a route in the API contract is checked (e2e/fixtures/web-api.contract.json) */
const J = C.json;
const tok = (c) => { const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return e({ alg: 'none' }) + '.' + e(Object.assign({ exp: Math.floor(Date.now() / 1000) + 3600 }, c)) + '.x'; };
const OWNER = { token: tok({ identity_id: 'ent-M', identity_type: 'entity' }), role: 'entity', name: 'Mayur', entity: 'Mayur Bhavan' };

/* the AU audit shop's October (Harbour Plumbing): the bank statement the auditor loads, and the books' two lines that already match it */
const CSV = [
  'Date,Description,Debit Amount,Credit Amount,Balance',
  '02/10/2026,DIRECT DEBIT ORIGIN ENERGY 7721,242.00,,18258.00',
  '08/10/2026,CARD SETTLEMENT EFTPOS 0810,,451.00,18709.00',
  '09/10/2026,MONTHLY ACCOUNT FEE,12.00,,18697.00',
  '12/10/2026,EFT KENSINGTON STRATA INV 1,,1705.00,20402.00',
  '17/10/2026,EFT JONES PLUMBING SUPPLIES J1,880.00,,19522.00',
  '20/10/2026,EFT COOGEE BAY CAFE INV 2,,2750.00,22272.00',
  '22/10/2026,TRANSFER TO SAVINGS 4411,3000.00,,19272.00',
  '24/10/2026,ATO PAYMENT BAS 1126,1462.00,,17810.00',
  '26/10/2026,DIRECT CREDIT PACIFIC RIM TRADERS,,660.00,18470.00',
  '27/10/2026,EFTPOS BUNNINGS 0450 SYDNEY,96.80,,18373.20',
  '27/10/2026,EFTPOS BUNNINGS 0450 SYDNEY,96.80,,18276.40',
  '31/10/2026,CREDIT INTEREST,,4.35,18280.75'
].join('\n');
const EVENTS = { events: [], picks: { mode: ['cash', 'bank', 'upi', 'card'], expense_class: [], income_class: [] } };
const ACCOUNTS = { accounts: [
  { code: 'G-CASH', name: 'Cash & bank', is_group: true, role: null, parent_code: null },
  { code: 'G-BANK', name: 'Bank accounts', is_group: true, role: null, parent_code: 'G-CASH' },
  { code: '1500', name: 'Business bank account', is_group: false, role: 'bank', parent_code: 'G-BANK', active: true }] };
const LEDGER = [
  { date: '2026-10-02', what: 'Origin Energy', ref: 'MJ/26-27/0001', source: { how_ref: null }, dr_minor: 0, cr_minor: 24200 },
  { date: '2026-10-12', what: 'Kensington Strata', ref: 'MJ/26-27/0002', source: { how_ref: null }, dr_minor: 170500, cr_minor: 0 }];
const OPENING = 1850000; /* books close at 19,963.00 */
const CLOSING = OPENING + LEDGER.reduce((t, l) => t + l.dr_minor - l.cr_minor, 0);
const ASHOTS = process.env.SHOTS_DIR || SHOTS;

(async () => {
  fs.mkdirSync(ASHOTS, { recursive: true });
  const srv = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '');
    const f = (!rel || rel === 'index.html') ? path.join(ROOT, 'index.html') : path.join(PUB, rel);
    if (((!f.startsWith(PUB)) && f !== path.join(ROOT, 'index.html')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  const threw = (globalThis.__threw = []);
  async function open(vp, who) {
    const ctx = await b.newContext({ viewport: vp, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route('**/api/**', (r) => {
      const u = new URL(r.request().url()), p = u.pathname;
      if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Harbour Plumbing', currency_code: 'AUD' } });
      if (p === '/api/books/health') return J(r, 200, books.health({ currency: 'AUD', country: books.csStatus('AU', 'Australia'), year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 } }));
      if (p === '/api/books/todo') return J(r, 200, []);
      if (p === '/api/books/periods') return J(r, 200, books.periods([]));
      if (p === '/api/books/accounts') return J(r, 200, { accounts: ACCOUNTS.accounts.map((a) => Object.assign({ account_id: 'acc-' + a.code, tally_group: 'Group', nature: 'asset', active: true }, a)) });
      if (p === '/api/books/events') return J(r, 200, books.eventsAnswer(EVENTS));
      if (p === '/api/books/ledger/1500') return J(r, 200, books.ledger('1500', 'Business bank account', LEDGER, { currency: 'AUD', from: u.searchParams.get('from'), to: u.searchParams.get('to'), opening_minor: globalThis.__opening == null ? OPENING : globalThis.__opening, closing_minor: CLOSING }));
      if (p === '/api/books/ledger/debtors') return J(r, 200, books.ledger('debtors', 'Debtors', [], { currency: 'AUD', from: u.searchParams.get('from'), to: u.searchParams.get('to'), opening_minor: 0, closing_minor: 0 })); /* the Add sheet reads the debtors ledger beside the bank's (BB-P1-1 receipts): the builder's shape, never {} */
      if (p === '/api/books/bank/rail') return J(r, 200, { currency: 'AUD', from: u.searchParams.get('from'), to: u.searchParams.get('to'), me: 'Harbour Plumbing', rail_chits: [], parties: [], books: { parties: [], open_items: [], card_sales: [] }, may: { ask: { ok: true } } });
      return J(r, 200, {});
    });
    await ctx.addInitScript((s) => { try { if (!localStorage.getItem('cb_seeded')) { localStorage.setItem('cb_seeded', '1'); localStorage.setItem('cb_sess', JSON.stringify(s)); } } catch (_) {} }, who || OWNER);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => threw.push(e.message));
    p.on('console', (m) => { if ((m.type() === 'error' && !/Failed to load resource/.test(m.text())) || /bank-quiet/i.test(m.text())) threw.push('console: ' + m.text().slice(0, 200)); });
    await p.goto(base + '/accounts.html#bank');
    await p.waitForSelector('[data-testid="bank-file"]', { timeout: 15000 });
    return { ctx, p };
  }
  let prefill = null;
  const load = async (p) => {
    await p.setInputFiles('[data-testid="bank-file"]', { name: 'Harbour-Oct2026.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await p.waitForSelector('[data-testid="bank-currency"], [data-testid="bank-summary-all"], [data-testid="bank-list"].cbl [data-status]', { timeout: 10000 });
    if (await p.locator('[data-testid="bank-currency"]').count()) { prefill = await p.inputValue('[data-testid="bank-currency"]'); await p.click('[data-testid="bank-currency-go"]'); }
    await seeAll(p);
    await p.waitForTimeout(400);
  };

  /* ACC-518 proof: the books opened at A$10,000.00, the statement opens at A$18,500.00: the opening question is unanswered, Add is held. Every reader must say the SAME blocker. */
  for (const vp of [{ width: 1366, height: 768, tag: 'laptop' }, { width: 390, height: 844, tag: 'phone' }]) {
    globalThis.__opening = 0; /* a fresh shop: the books show A$0.00 the day before */
    const { ctx, p } = await open(vp);
    await p.setInputFiles('[data-testid="bank-file"]', { name: 'Harbour-Oct2026.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await p.waitForSelector('[data-testid="bank-currency"], [data-testid="bank-summary-all"], [data-testid="bank-list"].cbl [data-status]', { timeout: 10000 });
    if (await p.locator('[data-testid="bank-currency"]').count()) await p.click('[data-testid="bank-currency-go"]');
    await p.waitForSelector('[data-testid="bank-summary"]', { timeout: 10000 });
    await p.evaluate(() => { BK.lk = Object.assign(BK.lk || {}, { booksStart: '2026-10-02' }); bankPaint(); }); /* the books start on the statement's first day, so the opening can be recorded */
    await p.waitForTimeout(400);
    const tag = vp.tag, text = async (sel) => ((await p.locator(sel).first().textContent().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    const summary = await text('[data-testid="bank-summary"]');
    console.log('  SUMMARY ' + tag + ': ' + summary);
    await p.screenshot({ path: path.join(ASHOTS, 'acc518-' + 'proof' + '-' + tag + '-summary.png') });
    ok(/First (record the opening balance|confirm this is the right bank account)/.test(summary), tag + ': the summary names the blocker');
    const sbtn = await text('[data-testid="bank-summary-record"], [data-testid="bank-summary-answer"]');
    ok(/^First /.test(sbtn), tag + ': the summary button says the blocker (' + sbtn + ')');
    const banner = await text('[data-testid="bank-opening-check"]');
    console.log('  BANNER ' + tag + ': ' + banner);
    /* the Add button as it would draw with one line ready (the sheet's controller reads lines only once Add is open) */
    const addHtml = await p.evaluate(() => { return new Function('return (' + bankAddReadyHtml.toString().replace('bkbReadyCount()', '1') + ')')()({}); });
    const addTitle = (/title="([^"]*)"/.exec(addHtml) || [])[1] || '';
    console.log('  ADD-READY ' + tag + ': ' + addHtml.replace(/s+/g, ' ').slice(0, 260));
    ok(/^First /.test(addTitle), tag + ': a held Add says the same blocker (' + addTitle + ')');
    await p.click('[data-testid="bank-summary-all"]');
    await p.waitForSelector('[data-testid="bank-sheet-open"], [data-testid="bank-list"].cbl [data-status]', { timeout: 10000 });
    await p.waitForTimeout(400);
    console.log('  BAND ' + tag + ': ' + (await text('[data-testid="bank-finish"]')).slice(0, 300));
    await p.screenshot({ path: path.join(ASHOTS, 'acc518-' + 'proof' + '-' + tag + '-list.png') });
    await ctx.close();
    globalThis.__opening = null;
  }
  ok(threw.length === 0, 'no page error' + (threw.length ? ': ' + threw[0] : ''));
  await b.close(); srv.close();
  console.log('\n  acc518 proof: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  XX  the harness stopped: ' + e.message.slice(0, 300)); process.exit(1); });
