'use strict';
/**
 * bank-rec-stand.cjs - the stand-in shop of the two Bank walks: its statement, its chits, its books, the little web server and the page opener.
 *
 * OWNS      the fixtures (CSV, CSV2, SECRETS, P, advice, OWNER, VIEWER, READ_ONLY) · stand() (one run's state) · start(name) (server, browser, open, the checks' count, finish) · sel · settle
 * CALLED BY e2e/walk-bank-rec.cjs (the lines, step 2, rule 13) · e2e/walk-bank-home-warnings.cjs (B14)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const TD = require('./today.cjs');
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, '..', 'shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const C = require('./contract.cjs'), books = require('./books-api.cjs');
const { warnBox, warnSigned, warnRoute } = require('./bank-home-warnings.cjs'); /* B14 */
const J = C.json;
const tok = (c) => { const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return e({ alg: 'none' }) + '.' + e(Object.assign({ exp: Math.floor(TD.nowMs() / 1000) + 3600 }, c)) + '.x'; };
const OWNER = { token: tok({ identity_id: 'ent-M', identity_type: 'entity' }), role: 'entity', name: 'Mayur', entity: 'Mayur Bhavan', entityId: 'ent-M' };
const VIEWER = { token: tok({ identity_id: 'act-9', identity_type: 'actor', parent_entity_id: 'ent-M', parent_entity_name: 'Mayur Bhavan', display_name: 'Auditor', access_level: 'viewer' }), role: 'actor', name: 'Auditor', entity: 'Mayur Bhavan', entityId: 'ent-M' };
const READ_ONLY = 'Your access is view-only. You can read this chit but not change it.';   /* the rail's own sentence (api lib/rail say('read_only')) */

/* the statement — six lines; the narrations are SECRETS: none may ever leave the page */
const HEAD = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance'];
const LINES = [
  '01/09/26,UPI-RAVI STORES-ravi@okbank-UTR778899001,UTR778899001,01/09/26,,12000.00,112000.00',
  '03/09/26,NEFT-KUMAR AND SONS,N55501,03/09/26,,4200.00,116200.00',
  '05/09/26,BY CASH DEPOSIT BRANCH,,05/09/26,,7000.00,123200.00',
  '07/09/26,CHQ PAID-0001234-KV TRADERS,0001234,07/09/26,5000.00,,118200.00',
  '10/09/26,SMS ALERT CHARGES,,10/09/26,23.60,,118176.40',
  '25/09/26,NEFT-UNKNOWN TRADERS XYZQ,N99912,25/09/26,,4200.00,122376.40',
];
const CSV = HEAD.concat(LINES).join('\n');
const CSV2 = HEAD.concat(LINES, ['28/09/26,NEFT-KUMAR AND SONS-HDFC,N77788,28/09/26,,1500.00,123876.40']).join('\n');
const SECRETS = ['ravi@okbank', 'KUMAR AND SONS', 'CASH DEPOSIT BRANCH', 'KV TRADERS', 'SMS ALERT', 'UNKNOWN TRADERS', 'XYZQ', 'statement.csv', '50100123456789', '122376.40'];

const P = { ravi: { id: 'p-ravi', name: 'Ravi Stores' }, kumar: { id: 'p-kumar', name: 'Kumar & Sons' }, anand: { id: 'p-anand', name: 'Anand Mart' }, bala: { id: 'p-bala', name: 'Bala Foods' }, unk: { id: '00000000-0000-4000-8000-000000000099', name: 'Unknown Traders' } }; /* UUID-shaped: CBPartyId.named takes no other shape for a party */
const advice = (id, party, minor, ref, day, bills) => ({ chit_id: id, direction: 'received', status: 'delivered', created_at: day + 'T06:00:00.000Z', party,
  business_json: { kind: 'payment_advice', currency: 'INR', payment_advice: { action: 'paid', adviser_payment_id: 'theirs-' + id, adviser_entry_no: 'THEIRS/' + id, amount: minor / 100, amount_minor: minor, currency: 'INR', mode: 'bank',
    reference: ref, paid_on: day, applied_minor: minor, on_account: 0, on_account_minor: 0, collected_by: null, reverses_advice_chit_id: null, words: party.name + ' paid you ₹' + (minor / 100).toLocaleString('en-IN') + ' by bank.' } },
  line_items: bills.map((b) => ({ ref_chit_id: 'bill-' + b[0], bill_no: b[0], applied_minor: b[1] })) });

const EVENTS = { events: [{ kind: 'expense', words: 'Pay expense', icon: 'receipt', band: 'paid', preview: true, fields: [{ key: 'class', kind: 'pick', pick: 'expense_class', required: true }, { key: 'amount', kind: 'amount' }, { key: 'paid_from', kind: 'pick', pick: 'mode' }, { key: 'date', kind: 'date' }, { key: 'narration', kind: 'text' }] }],
  picks: { mode: ['cash', 'bank', 'upi', 'card'], expense_class: [{ role: 'bank_charges', code: '6090', name: 'Bank charges' }] } };
const ACCOUNTS = [{ code: 'G-BANK', name: 'Bank accounts', is_group: true, role: null, parent_code: null }, { code: '1500', name: 'Bank', is_group: false, role: 'bank', parent_code: 'G-BANK', active: true }, { code: '1501', name: 'Bank two', is_group: false, role: 'bank', parent_code: 'G-BANK', active: true }];

/** GET /bank/statement-files with the one statement of this walk kept for account 1500, September 2026 */
function boxAnswer(query) {
  const last = query.get('to') || '2026-11', months = [];
  for (let back = Number(query.get('months') || 6) - 1; back >= 0; back--) months.push(new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)) - 1 - back, 1)).toISOString().slice(0, 7));
  const file = { id: 'f1', account_id: 'acc-1500', label: null, period_from: '2026-09-01', period_to: '2026-09-25', currency: 'INR', name: 'statement.csv', size: CSV.length, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: '2026-09-26T00:00:00Z', read_at: null, reads: 0 };
  const cells = months.map((month) => { const here = month === '2026-09'; return { account_id: 'acc-1500', month, missing: !here, file_ids: here ? ['f1'] : [], overlaps: false, newest_id: here ? 'f1' : null, newest_name: here ? file.name : null, newest_to: here ? file.period_to : null }; });
  return { currency: 'INR', today: TD.TODAY, months, accounts: [{ account_id: 'acc-1500', code: '1500', name: 'Bank', label: null }], cells, files: [file], total: 1, next: null, older: 0 };
}

/** one run's state: who is signed in, the books' lines, the chits on the rail, the parties' open bills, and every request made */
function stand() {
  const S = { reqs: [], bodies: [], opened: [], who: 'owner' };
  S.lines = [
    { date: '2026-09-01', what: 'Receipt: Ravi Stores', ref: 'MJ/26-27/0001', source: { how_ref: 'UTR778899001' }, dr_minor: 1200000, cr_minor: 0 },
    { date: '2026-09-07', what: 'Payment: KV Traders', ref: 'MJ/26-27/0002', source: { how_ref: '0001234' }, dr_minor: 0, cr_minor: 500000 }];
  S.chits = [advice('c-ravi', P.ravi, 1200000, 'UTR778899001', '2026-08-31', [['B-101', 800000], ['B-102', 400000]]), advice('c-kumar', P.kumar, 420000, 'N55501', '2026-09-03', [['B-140', 420000]]),
    advice('c-anand', P.anand, 300000, 'DEP-A', '2026-09-05', [['B-150', 300000]]), advice('c-bala', P.bala, 400000, 'DEP-B', '2026-09-05', [['B-151', 400000]])];
  S.bills = { 'p-kumar': [{ against_ref: 'bill-B-139', bill_no: 'B-139', due_date: '2026-08-01', open_minor: 250000, disputed: false }, { against_ref: 'bill-B-140', bill_no: 'B-140', due_date: '2026-08-20', open_minor: 420000, disputed: false }] };
  return S;
}

/** every /api call of the page, answered for this run's state */
function answer(S, r) {
  const u = new URL(r.request().url()), p = u.pathname, m = r.request().method();
  let body = null; try { body = r.request().postDataJSON(); } catch (_) {} if (m !== 'GET') S.bodies.push({ m, p, body });
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Mayur Bhavan', currency_code: 'INR', ledger_on: true } });
  if (/^\/api\/books\/entries\/[^/]+\/reverse$/.test(p) && m === 'POST') return J(r, 200, { ok: true, entry_id: 'rev-1', entry_no: 'MJ/26-27/0099', posting_date: '2026-09-01', moved: false, reverses: 'MJ/26-27/0001', reverses_entry_id: decodeURIComponent(p.split('/')[4]), items: 0, reopened: [], words: 'Reversed MJ/26-27/0001 by MJ/26-27/0099.' }); /* the line Undo reverses the entry (walk row 48) */
  if (p === '/api/books/health') return J(r, 200, books.health());
  if (p === '/api/books/todo') return J(r, 200, S.todo || []);
  if (p === '/api/books/daybook') return J(r, 200, books.daybook([], { from: u.searchParams.get('from') || '2026-04-01', to: u.searchParams.get('to') || '2026-12-14', currency: 'INR', country: 'IN' }));   /* the page asks for the Day book on some runs (a race with the Bank tab); the stand-in used to answer {} and the contract check B0 failed on a box where it was asked: the same answer every other books walk gives */
  if (p === '/api/books/periods') return J(r, 200, books.periods([]));
  if (p === '/api/books/accounts') return J(r, 200, { can_rename: false, accounts: ACCOUNTS.map((a) => Object.assign({ account_id: 'acc-' + a.code, tally_group: 'Group', nature: 'asset', active: true }, a)) });
  if (p === '/api/books/events' && m === 'GET') return J(r, 200, books.eventsAnswer(EVENTS));
  if (p === '/api/books/ledger/1500') { const op = 10000000; return J(r, 200, books.ledger('1500', 'Bank', S.lines, { from: u.searchParams.get('from'), to: u.searchParams.get('to'), opening_minor: op, closing_minor: op + S.lines.reduce((t, l) => t + l.dr_minor - l.cr_minor, 0) })); }
  if (p === '/api/books/bank/rail') return J(r, 200, { currency: 'INR', from: u.searchParams.get('from'), to: u.searchParams.get('to'), me: 'Mayur Bhavan', books: { parties: [], open_items: [], card_sales: [] }, rail_chits: S.chits,
    parties: [P.ravi, P.kumar, S.noParty ? { id: 'p-unk', name: P.unk.name } : P.unk].map((x) => ({ party_id: x.id, name: x.name })), may: { ask: S.who === 'viewer' ? { ok: false, why: 'read_only', say: READ_ONLY } : { ok: true } } });
  if (p === '/api/books/payments/preview') return J(r, 200, books.payPreview(S.bills[body.party_id] || [], body, 'Kumar & Sons'));
  if (p === '/api/books/payments' && m === 'POST') return J(r, 200, books.payRecorded(S.bills[body.party_id] || [], body, 'Kumar & Sons', { entry_no: 'PY/2026-27/000007' }));
  if (p === '/api/chits/send' && m === 'POST') return J(r, 200, { chit_id: 'q-' + S.bodies.filter((x) => x.p === p).length, status: 'sent' });
  if (/^\/api\/chits\/[^/]+$/.test(p)) { S.opened.push(p.split('/').pop()); return J(r, 404, { error: 'Not found', message: 'stand-in' }); }
  if (p === '/api/books/ledger/debtors') return J(r, 200, books.ledger('debtors', 'Sundry debtors', [], { from: u.searchParams.get('from'), to: u.searchParams.get('to'), opening_minor: 0, closing_minor: 0 }));   /* the line screen's Add asks for the party's account; the stand-in used to answer {} */
  if (p === '/api/books/dues')return J(r, 200, books.dues([]));
  /* S.box: the statements box answers, so the page is the one a shop gets (the Bank flow). Without it (B1-B11) the box does not answer and the page under it is walked */
  if (S.box && p === '/api/books/bank/statement-files' && m === 'GET') return J(r, 200, Object.assign(boxAnswer(u.searchParams), warnBox(S.warn)));
  if (S.box && p === '/api/books/bank/statement-files/f1/file') return r.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream' }, body: CSV });
  const own = S.box && warnRoute(S.warn, p); if (own) return J(r, own[0], own[1]);
  if (S.box && p === '/api/books/bank/log') return J(r, 200, { currency: 'INR', account: { account_id: 'acc-1500', code: '1500', name: 'Bank' }, marks: [], statements: warnSigned(S.warn), posted: [], exceptions: [] });
  if (p === '/api/test/trouble') return J(r, 404, { error: 'Not found', message: 'stand-in' }); /* a shop that is not a test shop: no "Try trouble" button floats over the page */
  return J(r, 200, {});
}

/** what the browser holds before the page's first script: the session, the theme, no remembered bank rules */
function seedScript(o) {
  const seed = 'try { if (!sessionStorage.getItem("w")) { sessionStorage.setItem("w","1"); localStorage.setItem("cb_sess", ' + JSON.stringify(JSON.stringify(o.who || OWNER)) + '); '
    + (o.theme ? 'localStorage.setItem("cb_theme", ' + JSON.stringify(o.theme) + '); ' : '') + (o.keep ? '' : 'Object.keys(localStorage).filter(function (k) { return /^cb_bankrec:/.test(k); }).forEach(function (k) { localStorage.removeItem(k); }); ') + '} } catch (_) {}';
  /* STORAGE_THROWS=1 (e2e/walk-bank-storage-blocked.cjs): every saved choice except the session and theme THROWS on read, as a private-mode browser does */
  const blocked = process.env.STORAGE_THROWS ? ' (function () { var real = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { if (/^(cb_sess|cb_theme|w)$/.test(k)) return real.call(this, k); throw new Error("storage blocked (walk stub)"); }; })();' : '';
  return seed + blocked;
}

const sel = (t) => '[data-testid="' + t + '"]';
/* the page works for a while after a statement loads or the form toggles (matching, the opening read, a resize repaint): a press made in that time is handled late, so wait until the main thread is idle, not for a longer limit (web #1194 failed here on a loaded runner: 6x slower CPU shows the first press 0.75 s late) */
const settle = (pg) => pg.evaluate(() => new Promise((r) => requestIdleCallback(() => requestIdleCallback(() => r(true), { timeout: 3000 }), { timeout: 3000 })));

/** the web server, the browser and the count of checks of one walk → { base, b, threw, open, ok, count, finish } */
async function start(name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const count = { pass: 0, fail: 0 }, threw = [];
  const ok = (id, c, m) => { if (c) { count.pass++; console.log(id + ' · PASS · ' + m); } else { count.fail++; console.log(id + ' · FAIL · ' + m); } };
  const srv = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '');
    const f = (!rel || rel === 'index.html') ? path.join(ROOT, 'index.html') : path.join(PUB, rel);
    if (((!f.startsWith(PUB)) && f !== path.join(ROOT, 'index.html')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  require('./press-rec.cjs').hook(b, name);   /* MAP-new-1: the press recorder, one line */

  async function open(S, o) {
    o = o || {};
    const ctx = await b.newContext({ viewport: o.vp || { width: 1366, height: 900 }, locale: 'en-IN', timezoneId: 'Asia/Kolkata', serviceWorkers: 'block' });
    if (TD.injected) await ctx.clock.setFixedTime(TD.now());   /* QW1-TODAY: the token's exp is CB_TODAY-based */
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    ctx.on('request', (rq) => { S.reqs.push({ m: rq.method(), u: rq.url(), h: JSON.stringify(rq.headers()), d: rq.postData() || '' }); });
    await ctx.route('**/api/**', (r) => answer(S, r));
    await ctx.addInitScript({ content: seedScript(o) });
    const pg = await ctx.newPage();
    if (process.env.WALK_CPU_SLOW) await (await ctx.newCDPSession(pg)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.WALK_CPU_SLOW) });   /* WALK_CPU_SLOW=6: a slow runner on purpose (the #1194 race) */
    pg.on('pageerror', (e) => threw.push(e.message));
    await pg.goto(base + '/accounts.html#' + (o.hash || 'bank'));
    if ((o.hash || 'bank') === 'bank') await pg.waitForSelector(S.box ? sel('bank-flow-home') : sel('bank-file'), { timeout: 15000 });
    return { ctx, p: pg };
  }
  /** B0 (no page error, every answer held to the API contract), the count said, the exit code */
  async function finish() {
    ok('B0', threw.length === 0, 'no page error' + (threw.length ? ': ' + threw[0] : ''));
    const fin = C.finish(); ok('B0', fin[0], fin[1]);
    await b.close(); srv.close();
    console.log('\n  ' + name + ': ' + count.pass + ' passed, ' + count.fail + ' failed');
    process.exit(count.fail ? 1 : 0);
  }
  /** close up without B0: the storage-blocked run stops after its first part */
  async function stop() { await b.close(); srv.close(); process.exit(count.fail ? 1 : 0); }
  return { open, ok, count, threw, finish, stop };
}

module.exports = { TD, SHOTS, CSV, CSV2, SECRETS, P, advice, VIEWER, READ_ONLY, stand, start, sel, settle };
