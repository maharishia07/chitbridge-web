'use strict';
/** bank-signed-walk-1218.cjs - P1 (walk bank-fable-1217 row 15): a sign-off just made shows on the hub at once. A box walk on the bank-home stand-in (same harness as bank-home.cjs); the log read is STALE (it still lists only August) so only the at-once path can show September as signed. The writer bankStoreSignOff is not driven (it is another lane's); the outcome screen path bankStorePaintLine is. */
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
    return { currency: 'INR', months, accounts: S.accts, cells, files: page.map((f) => Object.assign({}, f, { text: undefined, sha: undefined })), total: match.length, next: from + limit < match.length ? page[page.length - 1].id : null, older: S.files.length - inWin.length };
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
    const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.clock.setFixedTime(new Date('2026-11-16T10:00:00+11:00')); /* ONE today for every walk */
    ctx.on('request', (rq) => { S.reqs.push({ m: rq.method(), u: rq.url(), h: rq.headers(), d: rq.postData() || '' }); });
    await ctx.route('**/api/**', (r0) => { const r = C.wrap(r0);
      const u = new URL(r.request().url()), p = u.pathname, m = r.request().method();
      if (p === '/api/entities/me') return json(r, 200, { entity: { display_name: 'Mayur Bhavan', currency_code: 'INR', ledger_on: true } });
      if (p === '/api/books/health') return json(r, 200, Object.assign(books.health(), { year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') })); /* the shop's year and country, as the page reads them */
      if (p === '/api/books/todo') return json(r, 200, []);
      if (p === '/api/books/accounts') return json(r, 200, { accounts: chart.map((a) => Object.assign({ account_id: 'acc-' + a.code, tally_group: 'Group', nature: 'asset', active: true }, a)) });
      if (p === '/api/books/dues') return json(r, 200, books.dues([]));
      if (p === '/api/books/bank/log') return json(r, 200, { currency: 'INR', account: { account_id: 'acc-1500', code: '1500', name: 'Bank' }, marks: [], statements: S.signedBy ? S.signedBy[u.searchParams.get('account')] || [] : S.signed, posted: [], exceptions: [] });
      if (p === '/api/books/bank/rail') return json(r, 200, { currency: 'INR', from: u.searchParams.get('from'), to: u.searchParams.get('to'), me: 'Mayur Bhavan', books: { parties: [], open_items: [], card_sales: [] }, rail_chits: [], parties: [], may: { ask: { ok: true } } });
      if (/^\/api\/books\/ledger\/150[1-9]$/.test(p)) return json(r, 503, { code: 'BOOKS_NOT_MIGRATED', error: 'The books arrive after the next update.', message: 'The books arrive after the next update.', type: 'about:blank', status: 503 }); /* an api refusal on the other accounts' figures: the hero must carry its code (cbRefusalSaid, one renderer) */
      if (p === '/api/books/ledger/1500') { S.ledgerCalls.push(u.search); return json(r, 200, books.ledger('1500', 'Bank', [], { from: u.searchParams.get('from'), to: u.searchParams.get('to'), opening_minor: 10000000, closing_minor: 10000000 })); }
      if (p === '/api/books/periods' && m === 'GET') return json(r, 200, books.periods([]));
      if (p === '/api/books/events' && m === 'GET') return json(r, 200, books.eventsAnswer({ events: [], picks: {} }));
      if (p === '/api/books/bank/statement-files' && S.pending) return json(r, 503, { code: 'BOOKS_NOT_MIGRATED', error: 'The statements box arrives after the next update.', message: 'The statements box arrives after the next update.', detail: 'The statements box arrives after the next update.' });
      if (p === '/api/books/bank/statement-files' && m === 'GET') return json(r, 200, S.list(u.searchParams));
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
    /* this walk proves the month-chart Bank home, which the page shows when the new Bank flow is not chosen (form words 'none') */
    await ctx.addInitScript((s) => { try { if (!localStorage.getItem('cb_seeded')) { localStorage.setItem('cb_seeded', '1'); localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'none'); } } catch (_) {} }, (opts && opts.session) || AU);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => { threw.push(e.message); if (process.env.DEBUG_PE) console.log('  !! pageerror: ' + e.message); });
    await p.goto(base + '/accounts.html#bank');
    await p.waitForSelector('[data-testid="bank-file"]', { timeout: 15000, state: 'attached' });
    return { ctx, p };
  }
  const SEPAUG = SEP.replace(/\/09\/26/g, '/08/26').replace('25/08/26', '29/08/26');
  const row = (id, from, to, name, text) => ({ id, account_id: 'acc-1500', label: null, period_from: from, period_to: to, currency: 'INR', name, size: text.length, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: to + 'T00:00:00Z', read_at: null, reads: 0, text, sha: sha(text) });
  const S = stand();
  S.signed = [{ period_from: '2026-08-01', period_to: '2026-08-29', at: '2026-09-02T01:00:00Z', by_name: 'Mayur', difference_minor: 0, tied: true, currency: 'INR' }];
  S.files.push(row('f1', '2026-08-01', '2026-08-29', 'aug.csv', SEPAUG), row('f2', '2026-09-01', '2026-09-25', 'sep.csv', SEP));
  const { ctx, p } = await open(S);
  const shot = (name) => p.screenshot({ path: path.join(SHOTS, name) });
  const fits = () => p.evaluate(() => document.querySelector('.main').scrollHeight <= document.querySelector('.main').clientHeight + 2 && document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  const text = (sel) => p.textContent(sel);
  const trail = '[data-testid="bank-home-trail"]', grid = '[data-testid="bank-home-chart"]', lines = '[data-testid="bank-list"].cbl [data-status]', sepCell = '[data-testid="bank-chart-acc-1500-pt-2026-09"] a';
  /* a month opens the SUMMARY first (ACC-509 option A); "See all lines" gives the list these checks read */
  const summaryShot = async () => { await p.waitForSelector('[data-testid="bank-summary"], ' + lines, { timeout: 15000 }); if (await p.locator('[data-testid="bank-summary"]').count()) await shot('02a-summary-' + (await p.evaluate(() => innerWidth)) + '.png'); }; /* the page remembers "all lines" for a statement already opened that way */
  const toLines = async () => {
    await p.waitForSelector('[data-testid="bank-summary-all"], ' + lines, { timeout: 15000 });
    if (await p.locator('[data-testid="bank-summary-all"]').count()) await p.click('[data-testid="bank-summary-all"]');
    await p.waitForSelector(lines, { timeout: 10000 });
  };
  /* 1 · September is owed a sign-off on the home */
  await p.waitForSelector('[data-testid="bank-chart-acc-1500-pt-2026-09"]', { timeout: 15000 });
  await p.waitForFunction(() => !/…/.test((document.querySelector('[data-testid="bank-chart-now-acc-1500"]') || {}).textContent || '…'), null, { timeout: 15000 });
  const sepBefore = (await text('[data-testid="bank-chart-signed-acc-1500"]'));
  const ticks = async () => (await p.locator('[data-testid="bank-chart-acc-1500-note"]').allTextContents()).filter((word) => word === '✓').length;
  const ticksBefore = await ticks();
  ok(/Sep[^.]*not signed off/.test(sepBefore), 'before: the home says September is not signed off: ' + sepBefore.replace(/\s+/g, ' ').slice(0, 120));
  const signedBefore = await p.evaluate(() => (BANK_HOME.signed['acc-1500'] || []).map((s) => s.period_to));
  ok(signedBefore.length === 1 && signedBefore[0] === '2026-08-29', 'before: only August is signed in the hub: ' + JSON.stringify(signedBefore));
  await shot('s1-before.png');
  /* 2 · open September's statement, then the sign-off outcome arrives (the api's reply statement, the log's shape) */
  await p.click(sepCell);
  await p.waitForSelector('[data-testid="bank-summary"], ' + lines, { timeout: 15000 });
  await shot('s2-summary.png');
  await p.evaluate(() => {
    bankStoreState.statements = [{ account: '1500', period_from: '2026-09-01', period_to: '2026-09-25', at: '2026-11-16T10:00:00Z', by_name: 'Mayur', difference_minor: 0, tied: true, currency: 'INR', seq: 9 }].concat(bankStoreState.statements || []);
    bankStorePaintLine();
  });
  const signedAfter = await p.evaluate(() => (BANK_HOME.signed['acc-1500'] || []).map((s) => s.period_to));
  ok(signedAfter[0] === '2026-09-25' && signedAfter.length === 2, 'at once: the hub list holds September 25 first (no read between): ' + JSON.stringify(signedAfter));
  /* 3 · back on the home: the stale log has not been read again, yet September is signed */
  await p.click('[data-testid="bank-home-back"]');
  await p.waitForSelector('[data-testid="bank-chart-acc-1500-pt-2026-09"]', { timeout: 15000 });
  const sepAfter = await text('[data-testid="bank-chart-signed-acc-1500"]');
  ok(!/Sep[^.]*not signed off/.test(sepAfter) && (await ticks()) === ticksBefore + 1, 'after: September is no longer named as not signed off and wears a tick: ' + sepAfter.replace(/\s+/g, ' ').slice(0, 120));
  await shot('s3-after.png');
  ok(threw.length === 0, 'no page error' + (threw.length ? ': ' + threw[0] : ''));
  await b.close(); srv.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
