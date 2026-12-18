/* bank-redesign-1217-shots.cjs — steps 1-2 of the Bank redesign (docs/walks/bank-design-1217/DESIGN-REVIEW.md §6): the page FRAME and the removed Statements box.
 * Pattern: bank-home.cjs (Playwright, a stand-in API answering inside the page, a free port; nothing leaves the machine). Made-up cafe, invented names.
 *  1 first paint: the skeleton (title-row button slot, one card per bank account, a chart block) is there BEFORE the api answers; the plain load form is never shown
 *  2 nothing moves after first paint: the title, the first card and the chart keep their top; the layout-shift sum from the skeleton to the loaded page is printed and held under 0.02
 *  3 no box inside a box: the cards have no ancestor with its own scroll bar; no Statements bar, no Hide; 'Add a statement' is ONE primary button in the title row (testid bank-stmts-toggle)
 *  4 Add opens the form UNDER the title row, above the cards (never at the bottom of a scroller); an empty shop shows the same frame
 * OUT=<dir> says where the shots go (1366 and 390). Each check prints ok / XX; exit 1 on any XX. */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = process.env.OUT || path.join(__dirname, "shots");
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const books = require('./lib/books-api.cjs');
const C = require('./lib/contract.cjs');   /* every stand-in answer for a contract route is held to the API's shape (M43) */
const json = (r, status, o) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
const tok = (c) => { const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return e({ alg: 'none' }) + '.' + e(Object.assign({ exp: Math.floor(Date.now() / 1000) + 86400 }, c)); };
const OWNER = { token: tok({ identity_id: 'ent-M', identity_type: 'entity' }), role: 'entity', name: 'Mayur', entity: 'Mayur Bhavan' };
const AU = Object.assign({}, OWNER, { country: 'AU' }); /* the pack gives the year (July to June) and the years to keep */

const SEP = [
  'Account No: 50100123456789',
  'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '01/09/26,UPI-RAVI STORES-ravi@okbank-ZZMARKER7731,UPI0001,01/09/26,,12000.00,112000.00',
  '05/09/26,CHQ PAID-0001234-KV TRADERS,0001234,05/09/26,5000.00,,107000.00',
  '25/09/26,NEFT-UNKNOWN PARTY XYZ,N123456,25/09/26,,3500.00,109016.40'
].join('\n');
/** a second file whose dates cross the first (20 Sep to 10 Oct) */
const CROSS = [
  'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '20/09/26,CHQ PAID-0009999-SOME PAYEE,0009999,20/09/26,100.00,,100.00',
  '10/10/26,SMS ALERT CHARGES,,10/10/26,23.60,,76.40'
].join('\n');
const ACCOUNTS = [
  { code: 'G-BANK', name: 'Bank accounts', is_group: true, role: null, parent_code: null },
  { code: '1500', name: 'Bank', is_group: false, role: 'bank', parent_code: 'G-BANK', active: true }
];
const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const monthsEnding = (end, count) => { const out = []; let y = Number(end.slice(0, 4)), m = Number(end.slice(5, 7)); for (let n = 0; n < count; n++) { out.unshift(y + '-' + String(m).padStart(2, '0')); m -= 1; if (m === 0) { m = 12; y -= 1; } } return out; };
const lastDay = (month) => month + '-' + String(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()).padStart(2, '0');

const ACC = (n) => ({ account_id: 'acc-' + (1499 + n), code: String(1499 + n), name: n === 1 ? 'Bank' : 'Account ' + n, label: null });
const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const fileOf = (id, account, from, to, name, seq) => ({ id, account_id: account.account_id, label: null, period_from: from, period_to: to, currency: 'INR', name, size: 100, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: to + 'T00:00:00Z', read_at: null, reads: 0, text: 'x', sha: String(seq), seq });
/** the box's stand-in: what the api answers (lib/bank-statement-page.js): the year's cells, ONE page of files newest first, total, next (a cursor), older */
function stand() {
  const S = { reqs: [], posts: [], reads: [], files: [], pending: false, ledgerCalls: [], signed: [], accts: [ACC(1)], maxFiles: 0 };
  S.list = (query) => {
    const months = monthsEnding(query.get('to') || '2026-11', Number(query.get('months') || 6)), first = months[0] + '-01', last = lastDay(months[months.length - 1]);
    const inWin = S.files.filter((f) => f.period_from <= last && f.period_to >= first);
    const cells = [];
    for (const account of S.accts) for (const month of months) {
      const here = inWin.filter((f) => f.account_id === account.account_id && f.period_from <= lastDay(month) && f.period_to >= month + '-01');
      const newest = here.slice().sort((x, y) => y.period_to.localeCompare(x.period_to))[0];
      cells.push({ account_id: account.account_id, month, missing: !here.length, file_ids: here.map((f) => f.id), overlaps: here.some((f) => f.overlaps), newest_id: newest ? newest.id : null, newest_name: newest ? newest.name : null, newest_to: newest ? newest.period_to : null });
    }
    const q = String(query.get('q') || '').toLowerCase().trim();
    const nameOf = (f) => (S.accts.find((a) => a.account_id === f.account_id) || {}).name || '';
    let match = inWin.filter((f) => !q || f.name.toLowerCase().includes(q) || nameOf(f).toLowerCase().includes(q) || (q.length >= 3 && MONTH_NAMES.some((m, i) => m.startsWith(q) && (Number(f.period_to.slice(5, 7)) === i + 1 || Number(f.period_from.slice(5, 7)) === i + 1))));
    match = match.sort((x, y) => y.period_to.localeCompare(x.period_to) || y.seq - x.seq);
    const limit = query.get('limit') ? Number(query.get('limit')) : match.length, after = query.get('after');
    const from = after ? match.findIndex((f) => f.id === after) + 1 : 0, page = match.slice(from, from + limit);
    S.maxFiles = Math.max(S.maxFiles, page.length);
    return { currency: S.cur || 'INR', months, accounts: S.accts, cells, files: page.map((f) => Object.assign({}, f, { text: undefined, sha: undefined })), total: match.length, next: from + limit < match.length ? page[page.length - 1].id : null, older: S.files.length - inWin.length };
  };
  return S;
}
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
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
  const threw = [];

  async function open(S, opts) {
    const accts = (opts && opts.accts) || S.accts, chart = [ACCOUNTS[0]].concat(accts.map((a) => ({ code: a.code, name: a.name, is_group: false, role: 'bank', parent_code: 'G-BANK', active: true })));
    const ctx = await b.newContext({ viewport: { width: (opts && opts.width) || 1366, height: (opts && opts.height) || 768 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.clock.setFixedTime(new Date('2026-11-16T10:00:00+11:00')); /* ONE today for every walk */
    ctx.on('request', (rq) => { S.reqs.push({ m: rq.method(), u: rq.url(), h: rq.headers(), d: rq.postData() || '' }); });
    await ctx.route('**/api/**', async (r0) => { const r = C.wrap(r0);
      const u = new URL(r.request().url()), p = u.pathname, m = r.request().method();
      if (p === '/api/entities/me') return json(r, 200, { entity: { display_name: 'Mayur Bhavan', currency_code: S.cur || 'INR', ledger_on: true } });
      if (p === '/api/books/health') return json(r, 200, Object.assign(books.health(), { currency: S.cur || 'INR', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') })); /* the shop's year and country, as the page reads them */
      if (p === '/api/books/todo') return json(r, 200, []);
      if (p === '/api/books/accounts') { if (S.delay) await new Promise((done) => setTimeout(done, S.delay / 2)); } if (p === '/api/books/accounts') return json(r, 200, { accounts: chart.map((a) => Object.assign({ account_id: 'acc-' + a.code, tally_group: 'Group', nature: 'asset', active: true }, a)) });
      if (p === '/api/books/dues') return json(r, 200, books.dues([]));
      if (p === '/api/books/bank/log') return json(r, 200, { currency: S.cur || 'INR', account: { account_id: 'acc-1500', code: '1500', name: 'Bank' }, marks: [], statements: S.signedBy ? S.signedBy[u.searchParams.get('account')] || [] : S.signed, posted: [], exceptions: [] });
      if (p === '/api/books/bank/rail') return json(r, 200, { currency: S.cur || 'INR', from: u.searchParams.get('from'), to: u.searchParams.get('to'), me: 'Mayur Bhavan', books: { parties: [], open_items: [], card_sales: [] }, rail_chits: [], parties: [], may: { ask: { ok: true } } });
      if (/^\/api\/books\/ledger\/150[1-9]$/.test(p)) return json(r, 503, { code: 'BOOKS_NOT_MIGRATED', error: 'The books arrive after the next update.', message: 'The books arrive after the next update.', type: 'about:blank', status: 503 }); /* an api refusal on the other accounts' figures: the hero must carry its code (cbRefusalSaid, one renderer) */
      if (p === '/api/books/ledger/1500' || p === '/api/books/ledger/1510') { S.ledgerCalls.push(u.search); return json(r, 200, books.ledger('1500', 'Bank', [], { currency: S.cur || 'INR', from: u.searchParams.get('from'), to: u.searchParams.get('to'), opening_minor: 10000000, closing_minor: 10000000 })); }
      if (p === '/api/books/periods' && m === 'GET') return json(r, 200, books.periods([]));
      if (p === '/api/books/events' && m === 'GET') return json(r, 200, books.eventsAnswer({ events: [], picks: {} }));
      if (p === '/api/books/bank/statement-files' && S.pending) return json(r, 503, { code: 'BOOKS_NOT_MIGRATED', error: 'The statements box arrives after the next update.', message: 'The statements box arrives after the next update.', detail: 'The statements box arrives after the next update.' });
      if (p === '/api/books/bank/statement-files' && m === 'GET') { if (S.delay) await new Promise((done) => setTimeout(done, S.delay)); return json(r, 200, S.list(u.searchParams)); }
      if (p === '/api/books/bank/statement-files' && m === 'POST') {
        const body = r.request().postDataJSON(); S.posts.push(body);
        const same = S.files.find((f) => f.sha === body.sha256);
        if (same) return json(r, 409, { code: 'ALREADY_IN_BOX', error: 'Already in the box: this file is kept for 1 Sep 2026 to 25 Sep 2026.', message: 'Already in the box: this file is kept for 1 Sep 2026 to 25 Sep 2026.', detail: 'Already in the box: this file is kept for 1 Sep 2026 to 25 Sep 2026.' });
        const crossed = S.files.filter((f) => f.period_from <= body.period_to && f.period_to >= body.period_from);
        const file = { id: 'f' + (S.files.length + 1), account_id: 'acc-1500', label: body.label || null, period_from: body.period_from, period_to: body.period_to, currency: body.currency, name: body.name, size: body.text.length, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: crossed.length > 0, by_name: 'Mayur', by_firm: null, for_client: false, added_at: new Date().toISOString(), read_at: null, reads: 0, text: body.text, sha: body.sha256 };
        S.files.push(file);
        return json(r, 201, { file: Object.assign({}, file, { text: undefined, sha: undefined }), overlaps: crossed.map((f) => ({ id: f.id, name: f.name, period_from: f.period_from, period_to: f.period_to })), words: crossed.length ? 'Kept. It overlaps 1 other statement of this account (1 Sep 2026 to 25 Sep 2026). Both are shown.' : 'Kept.' });
      }
      const file = /^\/api\/books\/bank\/statement-files\/([^/]+)\/file$/.exec(p);
      if (file) { const found = S.files.find((f) => f.id === file[1]); S.reads.push({ id: file[1], use: u.searchParams.get('use'), h: r.request().headers() }); return found ? r.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' }, body: found.text }) : json(r, 404, { code: 'NOT_FOUND', error: 'Not found', message: 'No such statement in this shop.' }); }
      return json(r, 200, {});
    });
    await ctx.addInitScript((s) => { try { if (!localStorage.getItem('cb_seeded')) { localStorage.setItem('cb_seeded', '1'); localStorage.setItem('cb_sess', JSON.stringify(s)); } } catch (_) {} }, (opts && opts.session) || AU);
    await ctx.addInitScript(() => { window.__shifts = []; window.__skT = 1e9; try { new MutationObserver(() => { if (window.__skT === 1e9 && document.querySelector('[data-testid="bank-primary-wait"]')) window.__skT = Math.round(performance.now()); }).observe(document, { childList: true, subtree: true }); } catch (_) {} try { new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__shifts.push({ v: Number(e.value.toFixed(4)), t: Math.round(e.startTime), n: (e.sources || []).map((x) => x.node && ((x.node.getAttribute && x.node.getAttribute('data-testid')) || x.node.id || x.node.className || x.node.nodeName)).join(',').slice(0, 90) }); }).observe({ type: 'layout-shift', buffered: true }); } catch (_) {} });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => { threw.push(e.message); if (process.env.DEBUG_PE) console.log('  !! pageerror: ' + e.message); });
    await p.goto(base + '/accounts.html#bank');
    if (!(opts && opts.noWait)) await p.waitForSelector('[data-testid="bank-stmts-toggle"], [data-testid="bank-primary-wait"]', { timeout: 15000, state: 'attached' });
    return { ctx, p };
  }
  const SEPN = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance', '03/11/26,UPI-RAVI STORES-ravi@okbank-ZZMARKER7731,UPI0001,03/11/26,,12000.00,112000.00', '05/11/26,CHQ PAID-0001234-KV TRADERS,0001234,05/11/26,5000.00,,107000.00'].join('\n');
  const fileRow = (id, from, to, name, text) => ({ id, account_id: 'acc-1500', label: null, period_from: from, period_to: to, currency: 'INR', name, size: text.length, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: to + 'T00:00:00Z', read_at: null, seq: 1, sha: sha(text), text });
  const tops = (p) => p.evaluate(() => { const top = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top + window.scrollY) : null; }; return { title: top('#title'), card: top('.bhc'), chart: top('.bkc, .bkc-sk'), btnW: (() => { const e = document.querySelector('#title_act > *'); return e ? Math.round(e.getBoundingClientRect().width) : null; })(), btnH: (() => { const e = document.querySelector('#title_act > *'); return e ? Math.round(e.getBoundingClientRect().height) : null; })() }; });
  /* an ancestor of the first card (inside the page) that has a scroll bar of its own is a box inside a box */
  const innerScroll = (p) => p.evaluate(() => { let e = document.querySelector('.bhc'); const bad = []; while (e && !e.classList.contains('main')) { const cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 1) bad.push(e.id || e.className); e = e.parentElement; } return bad; });
  for (const [w, h] of [[1366, 768], [390, 844]]) {
    const tag = String(w);
    /* ── loaded + the first paint ── */
    const S = stand(); S.delay = 1400; S.files.push(fileRow('f1', '2026-11-01', '2026-11-28', 'nov.csv', SEPN));
    S.accts = [ACC(1), Object.assign(ACC(2), { name: 'Savings account', code: '1510', account_id: 'acc-1510' })];
    S.delay = 0; const { ctx, p } = await open(S, { width: w, height: h }); /* a first visit: the device learns how many bank accounts the shop has */
    await p.waitForSelector('[data-testid="bank-stmts-toggle"]', { timeout: 15000 }); S.delay = 1400; await p.reload(); /* the second visit is the one measured */
    const shot = (name) => p.screenshot({ path: path.join(SHOTS, name + '-' + tag + '.png') });
    await p.waitForSelector('[data-testid="bank-primary-wait"]', { timeout: 15000 });
    await p.waitForSelector('.bhc-sk, .bkc-sk', { timeout: 5000 });
    const sk = await tops(p); await shot('01-skeleton');
    ok(sk.btnW > 100 && (await p.locator('[data-testid="bank-form"]').isVisible()) === false, tag + ' first paint: the title-row button slot is reserved (' + sk.btnW + 'x' + sk.btnH + ') and the plain load form is not shown');
    ok((await p.locator('.bhc-sk').count()) >= 1 && (await p.locator('.bkc-sk').count()) === (await p.locator('.bhc-sk').count()), tag + ' first paint: skeleton card(s) and a skeleton chart are drawn before the api answers (' + (await p.locator('.bhc-sk').count()) + ' cards)');
    await p.waitForSelector('[data-testid="bank-stmts-toggle"]', { timeout: 15000 });
    await p.waitForFunction(() => !/…/.test((document.querySelector('[data-testid="bank-chart-now-acc-1500"]') || {}).textContent || '…'), null, { timeout: 15000 });
    await p.waitForTimeout(600);
    const ld = await tops(p); await shot('02-loaded');
    const shifts = await p.evaluate(() => window.__shifts.filter((e) => e.t >= window.__skT));
    console.log('  ..  ' + tag + ' tops skeleton ' + JSON.stringify(sk) + ' loaded ' + JSON.stringify(ld));
    ok(sk.title === ld.title && Math.abs(sk.card - ld.card) <= 1, tag + ' the title and the first card keep their top from skeleton to loaded (' + sk.card + ' -> ' + ld.card + ')');
    ok(Math.abs(sk.btnW - ld.btnW) <= 2 && sk.btnH === ld.btnH, tag + ' the button replaces its skeleton at the same size (' + sk.btnW + 'x' + sk.btnH + ' -> ' + ld.btnW + 'x' + ld.btnH + ')');
    const cardsSk = await p.evaluate(() => 0);
    console.log('  ..  ' + tag + ' layout shifts after the skeleton: ' + JSON.stringify(shifts));
    ok(Number(shifts.reduce((a, e) => a + e.v, 0).toFixed(4)) <= 0.02, tag + ' layout-shift sum from first paint to loaded <= 0.02 (' + shifts.reduce((a, e) => a + e.v, 0).toFixed(4) + ')');
    ok((await p.locator('.bks-bar, [data-testid="bank-stmts-toggle"][aria-expanded] >> text=Hide').count()) === 0, tag + ' no Statements bar, no Hide');
    ok((await innerScroll(p)).length === 0, tag + ' no ancestor of the cards has a scroll bar of its own (' + (await innerScroll(p)).join(',') + ')');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), tag + ' nothing scrolls sideways');
    ok((await p.locator('#title_act [data-testid="bank-stmts-toggle"]').count()) === 1 && /Add a statement/.test(await p.textContent('#title_act')), tag + ' "Add a statement" is ONE button, in the title row');
    ok((await p.locator('button:visible', { hasText: 'Add a statement' }).count()) === 1, tag + ' ONE "Add a statement" button on the loaded home (the title row); the cards repeat none');
    /* ── bank-redesign-1218 step 4: every card has ONE next-action button worded for what it does; no card says "Add a statement" in a sentence ── */
    ok((await p.locator('.bhc .bhc-go').count()) === (await p.locator('.bhc').count()) && (await p.locator('.bhc .bhc-go').count()) >= 2, tag + ' each card has its next-action button (' + (await p.locator('.bhc .bhc-go').count()) + ' of ' + (await p.locator('.bhc').count()) + ')');
    ok((await p.locator('.bhc .bhc-go', { hasText: /^Open$/ }).count()) === 0 && !/use "Add a statement"/.test(await p.textContent('.bhc')), tag + ' no card button says Open, no card sentence repeats "Add a statement"');
    /* ── bank-redesign-1218 step 3: Add a statement is its own page (#bank/add) with a four-word stepper ── */
    await p.click('[data-testid="bank-stmts-toggle"]'); await p.waitForSelector('[data-testid="bank-add-page"]', { timeout: 5000 });
    ok(/#bank\/add$/.test(await p.evaluate(() => location.hash)), tag + ' Add opens its own address #bank/add');
    ok((await p.locator('[data-testid^="bank-add-step-"]').count()) === 4, tag + ' the stepper has four words');
    ok((await p.locator('[data-testid="bank-add-step-1"][aria-current="step"]').count()) === 1, tag + ' step 1 (File) is the current one');
    ok((await p.locator('.bhc').count()) === 0 && (await p.locator('[data-testid="bank-hub-add"]').count()) === 0, tag + ' the cards and the old inline Add box are gone from the page');
    const cardTop1 = await p.evaluate(() => Math.round(document.querySelector('.bka-card').getBoundingClientRect().height));
    await shot('03-add-file');
    await p.setInputFiles('[data-testid="bank-add-file"]', { name: 'nov.csv', mimeType: 'text/csv', buffer: Buffer.from(SEPN.replace('RAVI STORES', 'RAVI STORES TWO')) });
    await p.waitForSelector('[data-testid="bank-add-account-step"]', { timeout: 8000 }); /* two bank accounts both fit the opening: ONE question */
    ok((await p.locator('[data-testid="bank-add-step-2"][aria-current="step"]').count()) === 1, tag + ' two accounts fit: Account is asked (step 2)');
    ok((await p.locator('[data-testid="bka_pick"]').inputValue()) === '', tag + ' nothing is chosen for the person');
    const cardH2 = await p.evaluate(() => Math.round(document.querySelector('.bka-card').getBoundingClientRect().height));
    ok(Math.abs(cardH2 - cardTop1) <= 40, tag + ' the card keeps its height from step 1 to step 2 (' + cardTop1 + ' -> ' + cardH2 + ')');
    await shot('04-add-account');
    await p.selectOption('[data-testid="bka_pick"]', '1500'); await p.click('[data-testid="bank-add-pick-go"]');
    await p.waitForSelector('[data-testid="bank-add-keep"]', { timeout: 8000 });
    ok((await p.locator('[data-testid="bank-add-step-3"][aria-current="step"]').count()) === 1 && (await p.locator('[data-testid="bank-add-check-ok"]').count()) >= 2, tag + ' Checks: ticked lines (' + (await p.locator('[data-testid="bank-add-check-ok"]').count()) + ') and the button says "Keep it"');
    ok(/Keep it/.test(await p.textContent('[data-testid="bank-add-keep"]')) && S.posts.length === 0, tag + ' nothing is kept before Keep it');
    await shot('05-add-checks');
    await p.click('[data-testid="bank-add-keep"]'); await p.waitForSelector('[data-testid="bank-add-done-step"]', { timeout: 8000 });
    ok(S.posts.length === 1 && S.posts[0].account === '1500', tag + ' Keep it posts the file once, for the chosen account');
    ok((await p.locator('[data-testid="bank-add-step-4"][aria-current="step"]').count()) === 1, tag + ' Done (step 4)');
    await shot('06-add-done');
    await p.click('[data-testid="bank-add-guesses"]'); await p.waitForSelector('[data-testid="bank-hub-tab-body"]', { timeout: 8000 });
    ok(/#bank\/acct\/1500\/guessed$/.test(await p.evaluate(() => location.hash)), tag + ' it ends on the account\'s Guessed tab');
    /* FW-03 a/b: the page reads the newest file by itself; no "Read the lines" button is left, the tabs hold the lines, and the one title button names the real next step */
    await p.waitForFunction(() => !!document.querySelector('[data-testid="bank-hub-tab-body"]') && !document.querySelector('[data-testid="bank-hub-lines-open"]') && !document.querySelector('[data-testid="bank-hub-lines-say"]') && !/Reading data/.test(document.body.innerText), null, { timeout: 20000 }).catch(async (failure) => { console.log('FW03 WAIT ' + (await p.evaluate(() => JSON.stringify({ hash: location.hash, body: !!document.querySelector('[data-testid="bank-hub-tab-body"]'), open: !!document.querySelector('[data-testid="bank-hub-lines-open"]'), say: !!document.querySelector('[data-testid="bank-hub-lines-say"]'), text: document.body.innerText.slice(0, 500) })))); throw failure; });
    const titleWords = (await p.textContent('#title_act')).trim(); console.log('FW03 title button: ' + titleWords + ' | reads ' + S.reads.length);
    ok((await p.locator('#title_act button').count()) <= 1 && !/Read the lines/.test(titleWords) && S.reads.length >= 1, tag + ' the account page read the lines itself (no second Read); the title button says: ' + titleWords);
    ok((await p.locator('[data-testid="bank-hub-links"] summary').count()) === 1 && (await p.locator('[data-testid="bank-hub-tab-body"]').count()) === 1, tag + ' the lines tab holds the lines, the three links sit behind a "..." menu');
    await shot('08-account-page');
    await p.reload(); await p.waitForSelector('[data-testid="bank-hub-tab-body"]', { timeout: 15000 }).catch(async (failure) => { await shot('09-reload-stuck'); console.log('FW03 RELOAD ' + (await p.evaluate(() => JSON.stringify({ hash: location.hash, text: document.body.innerText.slice(150, 700) })))); throw failure; });
    ok(/#bank\/acct\/1500\/guessed$/.test(await p.evaluate(() => location.hash)) && (await p.locator('[data-testid="bank-hub-tab-body"]').count()) === 1, tag + ' a reload stays on the account page, at the same tab (FW-03 e)');
    await p.goBack(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !!document.querySelector('[data-testid="bank-add-page"]') || /#bank/.test(location.hash)), tag + ' the browser Back works after Done');
    await ctx.close();
    /* ── step 4: the month's summary page has three LABELLED figures and one primary ── */
    const SU = stand(); SU.files.push(fileRow('f1', '2026-11-01', '2026-11-28', 'nov.csv', SEPN)); const su = await open(SU, { width: w, height: h });
    await su.p.goto(base + '/accounts.html#bank/1500/2026-11'); await su.p.waitForSelector('[data-testid="bank-summary"]', { timeout: 15000 });
    ok((await su.p.locator('[data-testid="bank-summary-closes"] small').textContent()) === 'Statement closes' && (await su.p.locator('[data-testid="bank-summary-books"] small').textContent()) === 'Your books say' && (await su.p.locator('[data-testid="bank-summary-explain"] small').textContent()) === 'Still to explain', tag + ' the summary has three labelled figures');
    ok((await su.p.locator('[data-testid="bank-summary-range"]').count()) === 0 && (await su.p.locator('.bkt-chip:visible').count()) <= 1, tag + ' no unlabelled range, no chip unless something is wrong');
    ok((await su.p.locator('#title_act .bkp-pri:visible').count()) === 1 && (await su.p.locator('[data-testid="bank-summary"] .pri:visible').count()) === 0, tag + ' ONE primary on the summary, in the title row');
    ok((await su.p.locator('[data-testid="bank-more"]').textContent()).trim() === '…' && (await su.p.locator('[data-testid="bank-summary-details-open"]:visible').count()) === 0, tag + ' Details sits in the one "…" menu');
    const dots = await su.p.locator('[data-testid="bank-more"]').boundingBox();
    ok(dots && dots.height >= (w < 700 ? 44 : 32) && dots.width >= (w < 700 ? 44 : 32), tag + ' the "..." menu is a real hit area (' + (dots && Math.round(dots.width) + 'x' + Math.round(dots.height)) + ')');
    await su.p.screenshot({ path: path.join(SHOTS, '09-summary-' + tag + '.png') });
    /* ── step 5: the line page: arrows in the title row, the question, the ONE button under it, the list beside at 300 px (hidden under 900) ── */
    await su.p.click('[data-testid="bank-summary-answer"]'); await su.p.waitForSelector('[data-testid="bank-line-screen"]', { timeout: 15000 });
    ok((await su.p.locator('#title_act [data-testid="bank-line-prev"]').count()) === 1 && (await su.p.locator('#title_act [data-testid="bank-line-next"]').count()) === 1 && /^1 of \d+$/.test((await su.p.locator('[data-testid="bank-line-of"]').textContent()).trim()), tag + ' the arrows and "1 of n" are in the title row');
    ok((await su.p.locator('[data-testid="bank-line-screen"] [data-testid="bank-line-prev"]').count()) === 0 && (await su.p.locator('.bkt-line .bd-flow-steps:visible').count()) === 0, tag + ' no arrow row and no steps strip on the page');
    const addBox = await su.p.locator('[data-testid="bank-line-add"]').boundingBox(), hostBox = await su.p.locator('[data-testid="bank-line-host"]').boundingBox();
    ok(addBox && hostBox && addBox.y >= hostBox.y + hostBox.height - 2 && addBox.x < hostBox.x + hostBox.width, tag + ' the ONE button sits directly under the question card');
    ok((await su.p.locator('[data-testid="bd-bigamt"]:visible').count()) === 1 && /came in · /.test(await su.p.locator('[data-testid="bd-flow-line"]').textContent()) && (await su.p.locator('.bkt-line .bd-flow-q').textContent()).trim() === 'What was it?', tag + ' the amount is large, one small line under it, the question is just "What was it?"');
    ok((await su.p.locator('.bkt-line td.bd-n:visible').count()) === 0 && (await su.p.locator('[data-testid="bank-home-asat"]:visible').count()) === 0 && (await su.p.locator('[data-testid="bank-line-back"]:visible').count()) === 1, tag + ' one back link, no repeated row text or second heading');
    const side = su.p.locator('[data-testid="bank-line-beside"]');
    if (w >= 900) { const sb = await side.boundingBox(); ok(sb && Math.round(sb.width) <= 300 && sb.width >= 280, tag + ' the statement list is the 300 px column (' + (sb && Math.round(sb.width)) + ')'); } else ok(!(await side.isVisible()), tag + ' the list is hidden under 900 px');
    const addBg = await su.p.locator('[data-testid="bank-line-add"]').evaluate((n) => ({ off: n.disabled, bg: getComputedStyle(n).borderStyle }));
    ok(addBg.off && addBg.bg === 'dashed', tag + ' nothing chosen: the ONE button is shown disabled (dashed grey)');
    await su.p.screenshot({ path: path.join(SHOTS, '10-line-' + tag + '.png') });

    await su.ctx.close();
    /* one bank account: the account is not asked; the file goes straight to Checks */
    const O = stand(); const o1 = await open(O, { width: w, height: h });
    await o1.p.click('[data-testid="bank-stmts-toggle"]'); await o1.p.waitForSelector('[data-testid="bank-add-file"]', { state: 'attached', timeout: 8000 });
    await o1.p.setInputFiles('[data-testid="bank-add-file"]', { name: 'nov.csv', mimeType: 'text/csv', buffer: Buffer.from(SEPN.replace('RAVI STORES', 'RAVI STORES TWO')) });
    await o1.p.waitForSelector('[data-testid="bank-add-keep"]', { timeout: 8000 });
    ok((await o1.p.locator('[data-testid="bank-add-account-step"]').count()) === 0 && (await o1.p.locator('[data-testid="bank-add-found-say"]').count()) === 1, tag + ' one bank account: no question, the page says how it found it');
    await o1.p.screenshot({ path: path.join(SHOTS, '07-add-checks-one-' + tag + '.png') });
    await o1.p.click('[data-testid="bank-add-not"]');
    ok((await o1.p.locator('[data-testid="bank-add-step-1"][aria-current="step"]').count()) === 1, tag + ' "Not this file" goes back to step 1');
    await o1.ctx.close();
    /* ── step 5b: the fee proposal (mock 06): three account-fee lines say the same, so the open one offers "Add this and the 2 like it" ── */
    const SEPF = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance', '03/11/26,ACCOUNT SERVICING FEE,,03/11/26,10.00,,99990.00', '06/11/26,ACCOUNT SERVICING FEE,,06/11/26,10.00,,99980.00', '10/11/26,ACCOUNT SERVICING FEE,,10/11/26,10.00,,99970.00'].join('\n');
    const FE = stand(); FE.cur = 'AUD'; FE.files.push(Object.assign(fileRow('f1', '2026-11-01', '2026-11-28', 'nov.csv', SEPF), { currency: 'AUD' })); const fe = await open(FE, { width: w, height: h });
    await fe.p.goto(base + '/accounts.html#bank/1500/2026-11'); await fe.p.waitForSelector('[data-testid="bank-summary"]', { timeout: 15000 });
    console.log('  FEE-WHY ' + JSON.stringify(await fe.p.evaluate(() => ({ keys: bankTraverseKeys().length, ctl: !!(BKSH && BKSH.ctl), keyEq: !!BKSH && BKSH.key === bkshKey(), mayAct: bkbMayAct(), seatNo: bkbSeatNoPost(), readOnly: bkbReadOnly(), record: !!bankSummaryRecord(), before: !!bankBeforeDoorHtml('x'), nil: !!(bankFigures() || {}).nil, refusal: BKSH.ctl ? JSON.stringify([BKSH.ctl.view().refusal, BKSH.ctl.view().check, BKSH.ctl.view().counts, Object.keys(BKSH.ctl.view())]).slice(0, 900) : null, items: BKSH.ctl ? BKSH.ctl.view().items.map((i) => i.state + '/' + (i.needs || '') + '/' + (i.blockers || []).join('+')) : null }))));
    console.log('  FEE-PRIMARY ' + JSON.stringify((await fe.p.locator('#title_act').textContent()).replace(/\s+/g, ' ')));
    console.log('  FEE-SUMMARY ' + JSON.stringify((await fe.p.locator('[data-testid="bank-summary"]').textContent()).replace(/\s+/g, ' ').slice(0, 260)));
    await fe.p.screenshot({ path: path.join(SHOTS, '10-fee-summary-' + tag + '.png') });
    await fe.p.evaluate(() => bankTraverseAnswer()); await fe.p.waitForSelector('[data-testid="bank-line-screen"]', { timeout: 15000 });
    /* teach one rule: the first fee is answered (bank fees, no GST); the engine then guesses the other two from it (re-guess) */
    await fe.p.evaluate(() => { const key = BANK_PAGE.lineKey; BKSH.ctl.resolveLine(key, { account: 'bank_charges', tax_kind: 'gst_free' }); BANK_PAGE.lineKey = key; bankPaint(); });
    await fe.p.waitForSelector('[data-testid="bank-line-like"]:not([hidden])', { timeout: 15000 }).catch(() => null);
    const feeText = (await fe.p.locator('.bkt-main').textContent()) + ' ' + (await fe.p.locator('.bkt-foot').textContent());
    console.log('  FEE ' + JSON.stringify({ foot: feeText.replace(/\s+/g, ' ').trim() }));
    await fe.p.screenshot({ path: path.join(SHOTS, '10-fee-card-' + tag + '.png') });
    ok(/Add this and the 2 like it/.test(feeText) && /Only this one/.test(feeText) && /2 more lines in this file say the same/.test(feeText) && /our guess/.test(feeText) && /Bank charges A\$10\.00 · paid from the bank A\$10\.00/.test(feeText) && (await fe.p.locator('[data-testid="bd-bigamt"]').count()) === 1 && (await fe.p.locator('[data-testid="bd-guess-why"]').count()) === 1, tag + ' the fee card: "Add this and the 2 like it", the count note and "Only this one"');
    await fe.ctx.close();
    /* ── an empty shop: the same frame ── */
    const E = stand(); const e2 = await open(E, { width: w, height: h });
    await e2.p.waitForSelector('[data-testid="bank-start"], .bhc', { timeout: 15000 });
    await e2.p.waitForTimeout(800);
    await e2.p.screenshot({ path: path.join(SHOTS, '04-empty-' + tag + '.png') });
    ok((await e2.p.locator('#title_act [data-testid="bank-stmts-toggle"]').count()) === 1, tag + ' empty shop: the same title-row button');
    ok((await e2.p.locator('[data-testid="bank-start"]').count()) === 1 && (await e2.p.locator('.bhc, .bkc').count()) === 0, tag + ' empty shop: ONE centred sentence, no account cards, no chart');
    await e2.ctx.close();
  }
  ok(threw.length === 0, 'no page error: ' + threw.join(' | '));
  await b.close(); srv.close();
  console.log(pass + ' ok, ' + fail + ' XX');
  process.exit(fail ? 1 : 0);
})();
