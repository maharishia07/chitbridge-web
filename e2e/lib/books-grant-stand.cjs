/**
 * e2e/lib/books-grant-stand.cjs — THE SHARED SHOP of the three auditor-grant walks: the stand-in api, the hand figures and the few things the walks do on the screen.
 *
 * OWNS      the answers (the shapes of api PR #1302: routes/books-grants.js, lib/books-grants-contract.js, middleware/books-grant.js; every /api/books answer held to web-api.contract.json),
 *           the fixture ids, opening My network and a client's books, the doors to the owner's statements, the ledger window, and each walk's own closing checks (contract, page errors).
 * CALLED BY e2e/walk-books-grant.cjs (access) · e2e/walk-books-reports.cjs (the statements) · e2e/walk-books-heads.cjs (the first data rows). A stand-in: it proves the web; the server's rules are proved by the api's own acc-176 tests.
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 */
'use strict';
const W = require('./walk.cjs');
const C = require('./contract.cjs');   /* every /api/books answer the stand-in serves is held to the api's own examples */
const books = require('./books-api.cjs');
const T = (id) => '[data-testid="' + id + '"]';
const WIDE = { width: 1366, height: 768 }, NARROW = { width: 390, height: 844 };
const MEMBER = 'a0000000-0000-4000-8000-000000000001', OTHER = 'a0000000-0000-4000-8000-000000000002', BRAND = 'b0000000-0000-4000-8000-000000000009';
const GRANT = 'c0000000-0000-4000-8000-000000000001';
const NOTE_ENTRY = 'e0000000-0000-4000-8000-000000000005'; /* an entry of the running year: the Day book (the year under review) does not list it */
const DAY = (n) => new Date(W.nowMs() + n * 86400000).toISOString();
const J = (r, status, body) => C.json(r, status, body);
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : {}; };   /* the api's own answer shape, then our figures over it */
const line = (ex, over) => Object.assign({}, ex, over);
const asIs = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

/* FIN-145: two bank accounts, ONE bank line of 1500 parked in Suspense. HAND FIGURES (AUD minor): 1500 Dr 21491.00 + 1510 Dr 5000.00 = 26491.00 = Sales Cr 26416.00 + 2900 Suspense Cr 75.00. The caveat is the api's own
   shape and sentence (lib/books-suspense.js caveatOf / caveatWords; api tests/books-suspense-guards.test.cjs holds the same A$75.00 case). It sits on 1500 only: 1510 has nothing parked, so the api answers null for it. */
const CAVEAT = { items: [{ ref: 'MJ/1', entry_no: 'MJ/1', date: '2026-10-02', amount_minor: 7500, side: 'cr', line: null, days_open: 180 }], count: 1, total_minor: 7500, oldest: '2026-10-02', brought_forward: [{ month: '2026-10', amount_minor: 7500, side: 'cr' }], shop_total_minor: 7500, shop_count: 1,
  words: 'Includes A$75.00 of unreconciled items in suspense (2900): 1 item, oldest 2026-10-02. Not yet classified; GST/tax treatment not determined; results may change on classification.' };
const twoBanks = () => {
  const ex = example('GET /api/books/trial-balance');
  const row = (code, name, dr, cr) => line(ex.rows[0], { code, name, group_label: name, dr_minor: dr, cr_minor: cr, net_minor: dr - cr, direction: dr ? 1 : -1, prior_net_minor: null, change_minor: null, change_bp: null, change_over: false });
  const bank = (code, name, minor, caveat) => ({ account_id: 'acc-' + code, code, name, currency: 'AUD', state: 'reconciled', period_to: ex.asOf, statement_minor: minor, books_signed_minor: minor, unexplained_minor: 0, books_now_minor: minor, moved_minor: 0, signed_at: null, suspense_caveat: caveat });
  return Object.assign(ex, { currency: 'AUD', rows: [row('1500', 'Main bank', 2149100, 0), row('1510', 'Savings bank', 500000, 0), row('2900', 'Suspense', 0, 7500), row('4000', 'Sales', 0, 2641600)], compare: null, total_dr_minor: 2649100, total_cr_minor: 2649100, balanced: true,
    bank: [bank('1500', 'Main bank', 2149100, CAVEAT), bank('1510', 'Savings bank', 500000, null)] });
};

/* ── the shop, its flags and its grants: each answers its own paths, or nothing ── */
function fromShop(q) {
  const { r, p, h } = q;
  if (p === '/api/books/may') return J(r, 200, books.may({ owner: !h['x-books-for'] })); /* CBMay: what this seat may do on the screen; {} greys every control */
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', currency_code: 'INR' } }); /* ONEP-2: the owner's page the statement doors open (accounts.html) asks for the shop's name */
  if (p === '/api/network-offers') { const ex = example('GET /api/network-offers'); ex.store.networks = [Object.assign({}, ex.store.networks[0], { brand_id: BRAND, brand_name: 'Acme Brand', membership: Object.assign({}, ex.store.networks[0].membership, { state: 'active' }), offers: [] })]; ex.may_design = { ok: false, why: 'Only the owner designs a network.' }; return J(r, 200, ex); }
  if (p === '/api/network-design/stores') return J(r, 200, { stores: [{ entity_id: MEMBER, name: 'Store One', city: 'Pune', km: 4, purpose: 'Tea' }, { entity_id: OTHER, name: 'Store Two', city: 'Delhi', km: 9, purpose: 'Snacks' }] });
  return null;
}
function fromFlags(q) {
  const { r, p, req } = q;
  /* AUD-RC-2 (18 Nov): a firm note on an entry OUTSIDE the Day book's window: only POST /flags/query (by id, not windowed by year) holds it */
  if (p === '/api/flags/query') { const ids = (JSON.parse(req.postData() || '{}').ids) || []; const flags = {}; ids.forEach((id) => { if (id === NOTE_ENTRY) flags[id] = [{ flag_id: '9', kind: 'note', visibility: 'org', subject_kind: 'posting', subject_entity: MEMBER, subject_id: NOTE_ENTRY, label: 'PY/2026-27/000005', note: 'rc2 firm note on the running year', state: 'open', seat: 'auditor', author_name: 'Seed Auditor', author_id: 'x', mine: true, created_at: DAY(-1) }]; }); return J(r, 200, { flags }); }
  if (p === '/api/flags/9/messages') return J(r, 200, { flag: { flag_id: '9' }, messages: [{ by_name: 'Seed Accountant', text: 'rc2 colleague reply', mine: false, at: DAY(-1) }], may: { reply: { ok: true } } });
  if (p === '/api/flags/counts') return J(r, 200, { open: 1, bookmarks: 0, notes: 1 });
  if (p === '/api/flags') return J(r, 200, { flags: [], total: 0, page: 1, limit: 30 });
  return null;
}
function fromGrants(S, q) {
  const { r, u, p, m, req } = q;
  if (p === '/api/books-grants/consent') return J(r, 200, { headline: 'Let your network parent read your books', can_read: ['your trial balance', 'your profit and loss'], cannot: ['change or add anything'], costs: u.searchParams.get('can_see_costs') === 'false' ? 'It will not see your costs and margins.' : 'It will see your costs and margins.', rights: 'You can end this at any time.' });
  if (p === '/api/books-grants/log') return J(r, 200, { looks: [{ at: DAY(-1), grant_id: GRANT, grantee_entity: BRAND, actor_identity_id: 'x', route_pattern: 'GET /trial-balance', query_shape: null, status: 200, outcome: 'allowed' }, { at: DAY(-2), grant_id: GRANT, grantee_entity: BRAND, actor_identity_id: 'x', route_pattern: 'GET /packs', query_shape: null, status: 403, outcome: 'not_listed' }] });
  if (p === '/api/books-grants' && m === 'GET') return J(r, 200, { given: S.given, received: [{ grant_id: GRANT, grantor_entity: MEMBER, grantor_name: 'Store One', grantee_entity: BRAND, state: 'live', expires_at: DAY(200) }] });
  if (p === '/api/books-grants' && m === 'POST' && S.refuseGive) return J(r, 422, { code: 'BOOKS_GRANT_REFUSED', title: 'Refused', status: 422, message: 'This business cannot be given access yet.', detail: 'This business cannot be given access yet.' });
  if (p === '/api/books-grants' && m === 'POST') { S.gives.push(JSON.parse(req.postData() || '{}')); return J(r, 201, { grant_id: GRANT, grantor_entity: MEMBER, grantee_entity: BRAND, purpose: 'x', expires_at: DAY(300) }); }
  if (/\/api\/books-grants\/[^/]+\/revoke$/.test(p)) { S.revokes.push(p); S.given = S.given.map((g) => Object.assign({}, g, { state: 'revoked', revoked_at: DAY(0) })); return J(r, 200, { grant_id: GRANT }); }
  return null;
}

/* ── the books of the client, one answer per statement ── */
function trialBalance(S, q) {
  if (S.twoBanks) return J(q.r, 200, twoBanks());
  const ex = example('GET /api/books/trial-balance'); return J(q.r, 200, Object.assign(ex, { currency: 'INR', rows: [line(ex.rows[0], { code: '1000', name: 'Cash', group: 'Assets', dr_minor: 123400, cr_minor: 0, net_minor: 123400, prior_net_minor: 20000, change_minor: 103400, change_bp: 51700, change_over: true }), line(ex.rows[0], { code: '4000', name: 'Sales', group: 'Income', dr_minor: 0, cr_minor: 123400, net_minor: -123400, prior_net_minor: -120000, change_minor: -3400, change_bp: -283, change_over: false })] /* leader-compare #2, HAND-COMPUTED (INR minor, rule 10% AND 1,000.00 = 100000): Cash +123400 vs +20000 = +103400, +51700 bp OVER; Sales -123400 vs -120000 = -3400, -283 bp, under the amount */, over_rule: { pct_bp: 1000, min_major: 1000, min_minor: 100000 }, compare: { how: 'year', as_at: '2025-06-30' }, total_dr_minor: 123400, total_cr_minor: S.off ? 123300 : 123400, balanced: !S.off, bank: [{ account_id: 'acc-1000', code: '1000', name: 'Cash', currency: 'INR', state: 'reconciled', period_to: ex.asOf || '2026-06-30', statement_minor: 125400, books_signed_minor: 123400, unexplained_minor: 0, books_now_minor: 123400, moved_minor: 0, signed_at: null }] }));
}
function balanceSheet(S, q) { /* leader-compare #2, HAND-COMPUTED (INR minor, rule 10% AND 1,000.00): Cash 123400 vs 20000 = +103400, +51700 bp OVER; Loan 50000 vs 48000 = +2000, +416 bp under */
  const ex = example('GET /api/books/bs'), one = (row, over) => Object.assign({}, row, over), day = new URL(q.req.url()).searchParams.get('asOf'); /* the sheet is answered for the day asked */
  return J(q.r, 200, Object.assign(ex, day ? { asOf: day, shown_as_at: day } : {}, { currency: 'INR',assets: [one(ex.assets[0], { code: '1000', name: 'Cash', amount_minor: 123400, prior_month_minor: 100000, prior_year_minor: 20000, change_minor: 103400, change_bp: 51700, change_over: true })], liabilities: [one(ex.liabilities[0], { code: '2000', name: 'Bank loan', amount_minor: 50000, prior_month_minor: 49000, prior_year_minor: 48000, change_minor: 2000, change_bp: 416, change_over: false, net_of: undefined })], equity: [], total_assets_minor: 123400, total_liab_equity_minor: 123400, compare: { month: null, year: { as_at: '2025-06-30', total_assets_minor: 20000, total_liabilities_minor: 48000, total_equity_minor: -28000, total_liab_equity_minor: 20000, net_assets_minor: -28000 } }, over_rule: { pct_bp: 1000, min_major: 1000, min_minor: 100000 } }));
}
/* rank 3 (ASA 520): last year beside this year; the figures are HAND-COMPUTED (INR minor, threshold 10% AND 1,000.00 = 100000): Sales 5000000 vs 4000000 +1000000 +25% OVER · Other 120000 vs 100000 +20000 +20% under the amount · Rent 1500000 vs 1000000 +500000 +50% OVER · Wages 2100000 vs 2000000 +100000 +5% under the percent. Served direct (the api contract copy here does not carry the new keys yet). */
function profitAndLoss(S, q) {
  const ex = example('GET /api/books/pl'), acc = (code, name, now, was, bp, over) => ({ code, name, role: 'x', amount_minor: now, prior_minor: was, change_bp: bp, share_bp: 1000, prior_share_bp: 1000, change_minor: now - was, change_over: over });
  const head = (label, now, was, bp, over, accounts) => ({ line: label.toLowerCase(), label, amount_minor: now, prior_minor: was, change_bp: bp, share_bp: 1000, change_minor: now - was, change_over: over, accounts });
  const body = Object.assign(ex, { currency: 'INR', income: [line(ex.income[0], { code: '4000', name: 'Sales', amount_minor: 5000000 }), line(ex.income[0], { code: '4100', name: 'Other income', amount_minor: 120000 })], expense: [line(ex.expense[0], { code: '5000', name: 'Rent', amount_minor: 1500000 }), line(ex.expense[0], { code: '5100', name: 'Wages', amount_minor: 2100000 })], total_income_minor: 5120000, total_expense_minor: 3600000, profit_minor: 1520000,
    by_line: { income: [head('Revenue', 5120000, 4100000, 2488, true, [acc('4000', 'Sales', 5000000, 4000000, 2500, true), acc('4100', 'Other income', 120000, 100000, 2000, false)])], expense: [head('Costs', 3600000, 3000000, 2000, true, [acc('5000', 'Rent', 1500000, 1000000, 5000, true), acc('5100', 'Wages', 2100000, 2000000, 500, false)])] },
    compare: { how: 'year', from: '2025-04-01', to: '2026-03-31', total_income_minor: 4100000, total_expense_minor: 3000000, profit_minor: 1100000, income_change_bp: 2488, expense_change_bp: 2000, profit_change_bp: 3818, income_change_minor: 1020000, expense_change_minor: 600000, profit_change_minor: 420000, income_change_over: true, expense_change_over: true, profit_change_over: true },
    over_rule: { pct_bp: 1000, min_major: 1000, min_minor: 100000 } });
  if (/compare=none/.test(q.req.url())) body.compare = null; /* asked without last year, answered without it */
  if (/preset=quarter/.test(q.req.url()))Object.assign(body, { total_income_minor: 900000, total_expense_minor: 200000, profit_minor: 700000 }); /* A4p: another period, other figures */
  return asIs(q.r, body);
}
function periods(S, q) { /* W22: the books start Jul 2025, Jul-Jan locked, Feb open under later locked months; two empty months in 2024 sit before the start */
  const ex = example('GET ' + q.p), row = (fy, n, ym, status, entries) => Object.assign({}, ex.periods[0], { fiscal_year: fy, period: n, start_date: ym + '-01', end_date: ym + '-28', status, entries, sales_minor: 0, before_books: fy === '2024-25' ? true : undefined });
  const months = ['2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03'];
  return J(q.r, 200, Object.assign(ex, { periods: [row('2024-25', 1, '2024-07', 'open', 0), row('2024-25', 2, '2024-08', 'open', 0)].concat(months.map((ym, n) => row('2025-26', n + 1, ym, ym === '2026-02' ? 'open' : 'soft_locked', 3))), under_review: { fy: '2025-26', from: '2025-07-01', to: '2026-06-30' }, books_start: { fiscal_year: '2025-26', period: 1, start_date: '2025-07-01' }, lock_date: '2026-01-31', gaps: [{ fiscal_year: '2025-26', period: 8, start_date: '2026-02-01' }] }));
}
const E1 = 'e0000000-0000-4000-8000-000000000001';
const ENTRY = { entry_id: E1, entry_no: 'JV-0001', posting_date: '2026-05-03', doc_date: '2026-05-03', event_type: 'sale', narration: 'Cash sale', source_chit_id: null, reverses_entry_id: null, reversed_by: null, source: { chit_id: null, ref: 'B-9', kind: 'bill', counter: null, by: 'Asha', count: null, how: 'Cash', how_ref: null, split: null, bills: null, doc_at: '2026-05-03T09:00:00.000Z', recorded_at: '2026-05-03T09:05:00.000Z' }, lines: [{ code: '1000', name: 'Cash', party_id: null, party_name: 'Walk-in buyer', dr_minor: 123400, cr_minor: 0, counter: null, rate: null, fx: null }, { code: '4000', name: 'Sales', party_id: null, party_name: null, dr_minor: 0, cr_minor: 123400, counter: null, rate: null, fx: null }] };
/* the PAGED ledger the drill asks for (limit=100): its page keys (total · page · limit · next · totals · page_opening_minor) are not in the api contract's example yet (reported to cb-api), so this one answer is sent as the server sends it and not held to the example */
function ledger(S, q) {
  const ex = example('GET /api/books/ledger/:account'), cash = q.p.endsWith('1000');
  return asIs(q.r, Object.assign(ex, { currency: 'INR', account: { code: cash ? '1000' : '4000', name: cash ? 'Cash' : 'Sales', nature: cash ? 'asset' : 'income' }, from: '2026-04-01', to: '2026-11-15', opening_minor: 0, lines: [{ date: '2026-05-03', doc_date: '2026-05-03', what: 'Cash sale', ref: 'JV-0001', entry_id: E1, entry_no: 'JV-0001', event_type: 'sale', reverses_entry_id: null, reversed_by: null, source_chit_id: null, source: null, party_id: null, note: null, dr_minor: cash ? 123400 : 0, cr_minor: cash ? 0 : 123400, running_minor: cash ? 123400 : -123400 }], closing_minor: cash ? 123400 : -123400, page_opening_minor: 0, total: 1, page: 1, limit: 100, next: null, totals: { dr_minor: cash ? 123400 : 0, cr_minor: cash ? 0 : 123400 } }));
}
function daybook(S, q) {
  const ex = example('GET /api/books/daybook'); return J(q.r, 200, Object.assign(ex, { currency: 'INR', entries: [Object.assign({}, ex.entries[0], ENTRY, { lines: (ENTRY.lines || ex.entries[0].lines || []).map((line) => Object.assign({ party_no: null, currency: 'INR', note: null }, line)) }, ENTRY.total_minor == null ? { total_minor: (ENTRY.lines || ex.entries[0].lines || []).reduce((t, l) => t + (Number(l.dr_minor) || 0), 0) } : {})], count: 1 })); /* the daybook line carries party_no (api #1478) */}
function emptied(S, q) {
  const ex = example('GET ' + q.p); ['entries', 'parties', 'periods'].forEach((k) => { if (Array.isArray(ex[k])) ex[k] = []; }); if (Array.isArray(ex.parties) && ex.total != null) ex.total = 0; /* the emptied list says it holds none: Who owes whom is read to the end and checked against its total */ /* only the list keys the api's own example has: a key it does not send is not invented (X1) */ return J(q.r, 200, ex);
}
const STATEMENTS = { '/api/books/trial-balance': trialBalance, '/api/books/bs': balanceSheet, '/api/books/pl': profitAndLoss, '/api/books/periods': periods, '/api/books/ledger/1000': ledger, '/api/books/ledger/4000': ledger, '/api/books/daybook': daybook };
function fromBooks(S, q) {
  if (q.p.indexOf('/api/books/') !== 0) return null;
  if (q.h['x-books-for'] !== MEMBER) return J(q.r, 403, { error: 'No access has been given for these books.', message: 'No access has been given for these books.' });
  if (S.refuse && q.p === S.refuse.path) return J(q.r, 403, { error: S.refuse.words, message: S.refuse.words, code: 'GRANT_ROUTE_NOT_LISTED' });
  return (STATEMENTS[q.p] || emptied)(S, q);
}
function answer(S, r) {
  const req = r.request(), u = new URL(req.url()), q = { r, req, u, p: u.pathname, m: req.method(), h: req.headers() };
  S.calls.push({ m: q.m, p: q.p, q: u.search, h: q.h });
  return fromShop(q) || fromFlags(q) || fromGrants(S, q) || fromBooks(S, q) || J(r, 200, {});
}

/** the stand-in and the signed-in owner on this walk's browser, and what a person does in both walks */
async function start(w) {
  const { page, ctx, base } = w;
  const S = { calls: [], gives: [], revokes: [], given: [], refuse: null };
  S.given = [{ grant_id: GRANT, grantor_entity: MEMBER, grantee_entity: BRAND, preset: 'auditor', can_see_costs: true, purpose: 'Year-end audit', granted_at: DAY(-5), expires_at: DAY(200), revoked_at: null, state: 'live' }];
  await ctx.route(base + '/api/**', (r) => answer(S, r));
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));

  const txt = (sel) => page.locator(sel).first().innerText().then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const has = (sel) => page.locator(sel).count().then((n) => n > 0);
  const noScroll = () => page.evaluate(() => ({ y: document.documentElement.scrollHeight <= window.innerHeight + 1, x: document.documentElement.scrollWidth <= window.innerWidth + 1 }));
  /* the Network page comes back on the view last chosen (after "Clients": Client work), so a person picks "All clients" for the list with the store's own row */
  const allClients = async () => {
    await page.waitForSelector(T('nw-view') + ', ' + T('nw-store-' + MEMBER), { timeout: 20000 }); await page.waitForTimeout(600);
    const view = page.locator(T('nw-view'));
    if (await view.count() && await view.inputValue() !== 'all') await view.selectOption('all');
    await page.waitForSelector(T('nw-store-' + MEMBER), { timeout: 20000 });
  };
  const openNetwork = async () => { await page.goto(base + '/network.html'); await allClients(); await page.waitForTimeout(300); };
  const openBooks = async () => { await page.goto(base + '/network.html'); await allClients();await page.click(T('nw-books-' + MEMBER)); await page.waitForSelector(T('bv-band'), { timeout: 10000 }); await page.waitForSelector(T('bv-row-0'), { timeout: 10000 }); await page.waitForTimeout(300); };
  /* ONEP-2 (web #814-#819), the doors: the firm view no longer reads or paints the trial balance, the P&L or the balance sheet. Its Trial balance / Profit and loss / Balance sheet buttons (bv-tb-open, bv-pl-open, bv-bs-open; on a phone the
     "_tb" "_pl" "_bs" lines of the one screen select) OPEN THE OWNER'S SCREEN in this seat (accounts.html#/tb|pl|bs, read only). Every business fact about those three screens is asserted on THAT screen:
     its own testids (tb-balanced, pl-table, pl-profit, bs-table, tb-over-note ... and the bk-over-dot / tr.bk-over highlight the owner's statements draw), the calls it makes (X-Books-For on every read), the same hand figures. */
  const toOwner = async (ready) => { await page.waitForURL((u) => u.pathname === '/accounts.html', { timeout: 20000 }); await page.waitForSelector(ready, { timeout: 20000 }); await page.waitForTimeout(500); };
  const doorPress = async (k, ready, how) => { const since = S.calls.length; if (how === 'key') { await page.focus(T('bv-' + k + '-open')); await page.keyboard.press('Enter'); } else await page.click(T('bv-' + k + '-open')); await toOwner(ready); return since; };
  const phoneDoor = async (k, ready) => { const since = S.calls.length; await page.selectOption(T('bv-tab-select'), '_' + k); await toOwner(ready); return since; };
  /* a pressed Cash row opens the ledger window with this client's entries, read under the seat's header, and closes back to the report */
  const cashWindow = async () => {
    const since = S.calls.length;
    await page.click(T('tb-open-1000')); await page.waitForSelector(T('ledger-window-list'), { timeout: 10000 }); await page.waitForFunction((sel) => /Cash sale/.test((document.querySelector(sel) || {}).textContent || ''), T('ledger-window'), { timeout: 10000 }).catch(() => {}); /* not there: the check below fails and says what the window does show */
    const seen = await txt(T('ledger-window')), asked = S.calls.slice(since).filter((c) => c.p === '/api/books/ledger/1000'), a = await noScroll();
    await page.click(T('ledger-window-close')); await page.waitForSelector(T('ledger-window'), { state: 'detached', timeout: 10000 });
    const back = await has(T('tb-balanced'));
    return { ok: /Cash/.test(seen) && /Cash sale/.test(seen) && /1,234/.test(seen) && /Dr/.test(seen) && asked.length === 1 && asked.every((c) => c.h['x-books-for'] === MEMBER) && a.x && back, saw: seen.slice(0, 120) + ' · ledger reads ' + asked.length + ' · with the header ' + asked.filter((c) => c.h['x-books-for'] === MEMBER).length + ' · no sideways ' + a.x + ' · back on the report ' + back };
  };
  /* each walk ends on its own two checks: the contract (X1) and no page error (X0) */
  const contractStep = () => w.step('X1', 'every /api/books answer the stand-in served matched the api contract (web-api.contract.json)', async () => { const [ok, saw] = C.finish(); return { ok, saw }; });
  const errorStep = () => w.step('X0', 'no page error on any screen of this walk', async () => ({ ok: w.errs.length === 0, saw: w.errs.length + ' page error(s)' + (w.errs.length ? ': ' + w.errs.slice(0, 3).join(' | ') : '') }));
  return { S, txt, has, noScroll, openNetwork, openBooks, doorPress, phoneDoor, cashWindow, contractStep, errorStep };
}

module.exports = { start, T, WIDE, NARROW, MEMBER, OTHER, BRAND, NOTE_ENTRY };
