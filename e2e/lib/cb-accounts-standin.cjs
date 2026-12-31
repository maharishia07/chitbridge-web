'use strict';
/* OWNS: the Accounts stand-in of e2e/cb-accounts.cjs: the menu's views, one shop's chart, trial balance, bills folders and ledgers, and route(S, r) which answers every /api/** call inside the page.
   CALLED BY: e2e/cb-accounts.cjs (moved out of it unchanged, 24 Dec 2026, so the spec stays under its size baseline). CARD: 29-qa-test-tooling-ux-locale-and-design-system/design-system */
const C = require('./contract.cjs'), books = require('./books-api.cjs');
const J = C.json;
const TODAY = require('./today.cjs').TODAY;
const FYNOW = (() => { const y = Number(TODAY.slice(0, 4)) - (Number(TODAY.slice(5, 7)) >= 4 ? 0 : 1); return y + '-' + String((y + 1) % 100).padStart(2, '0'); })();   /* the shop's financial year from the shop's own day */
/* a whole answer of GET /api/books/risk, as the server shapes it: one customer late, one return not closed */
const RISK = {
  as_of: TODAY, currency: 'INR', summary: { below_zero_now: false, short: null },
  kinds: [
    { key: 'credit', label: 'Credit', state: 'looked', checks: [{ key: 'customers_late', state: 'looked' }], amount_minor: 300000,
      groups: [{ key: 'credit:up_to_30', rule: 'up_to_30', words: 'Oldest bill up to 30 days late', count: 1, amount_minor: 300000 }], items: [] },
    { key: 'cash', label: 'Cash', state: 'looked', checks: [{ key: 'forecast', state: 'looked' }], groups: [], items: [] },
    { key: 'operations', label: 'Operations', state: 'looked', checks: [{ key: 'cash_below_zero', state: 'looked' }], groups: [], items: [] },
    { key: 'market', label: 'Market', state: 'not_looked', checks: [{ key: 'prices', state: 'not_looked' }], groups: [], items: [] },
    { key: 'compliance', label: 'Compliance', state: 'looked', checks: [{ key: 'returns', state: 'looked' }], groups: [], items: [] },
  ],
};
/* the menu's views in the menu's order (A1), plus Bank and the Month & year end pages — [tab id, label, a test id that only that screen paints] */
const VIEWS = [
  ['todo', 'To do', '[data-testid="todo-list"]'], ['bank', 'Bank', '[data-testid="bank-form"], [data-testid="bank-none"]'], ['banktransfers', 'Transfers', '[data-testid="bxt-list"], [data-testid="bxt-one"]'], ['bankrules', 'Bank rules', '[data-testid="bkp-page"]'],['daybook', 'Day book','[data-testid^="db-entry-"]'], ['ledgers', 'Ledgers', '[data-testid="lt-band-people"]'],
  ['tb', 'Trial balance', '[data-testid="tb-balanced"]'], ['pl', 'Profit and loss', '[data-testid="plm-profit"]'],
  ['bs', 'Balance sheet', '[data-testid="bsp-verdict"]'],
  /* A1 (Athi, 2026-10-03 · T20/T21): Outstandings > Receivables · Payables · Bills · Cheques; Waiting is not a menu item (a failed posting is a To do item) */
  /* ACC-175: Dues has its own button, first in Outstandings; the bills item is named "Invoices and bills". The one Dues page (27 Dec) holds both sides, so Receivables and Payables left the menu */
  ['dues', 'Dues', '[data-testid="duesrow-list"]'],
  ['bills', 'Invoices and bills', '[data-testid="bills-list"]'], ['cheques', 'Cheques', '[data-testid="chq-chq9"]'],
  ['periodend', 'Period end', '[data-testid="pe-month-' + TODAY.slice(0, 7) + '"]'],
  /* Athi, 2026-12-27: with no heading of their own */
  ['overview', 'How we are doing', '[data-testid="do-kind"]'], ['risk', 'Risk & Compliance', '[data-testid="rk-credit"][data-state="looked"]'],   /* each stands only once its read has answered, never while reading or refused */
  /* Athi, 2026-12-29: Setup, then Utilities last */
  ['accounts', 'Shop ledgers', '[data-testid="ac_name"]'], ['delegate', 'Delegate work', '[data-testid="emp-give"]'], ['access', 'Who can see my books', '[data-testid="bg-head"]'],
  ['movein', 'Move in', '[data-testid="mi-steps"]'],   /* IM1: move in from Xero / QuickBooks (e2e/walk-move-in.cjs walks it) */
  ['opening', 'Opening balances', '[data-testid="ob-root"]'], ['compare', 'Parallel run', '[data-testid="cmp"]'],   /* PR1 (e2e/walk-compare.cjs walks it) */
  ['rates', 'Rates', '[data-testid="fx"]'],   /* FX1: exchange rates (e2e/walk-fx.cjs walks it) */
  ['packs', 'Packs', '[data-testid="pk_fy"]'],
];
/* Athi, 2026-12-29 (the short menu): these pages left the menu; Period end stands for them and each still opens at its own address */
const BEHIND_PERIOD_END = [
  ['lock', 'Month lock', '[data-testid="lk_fy"]'],
  ['closingstock', 'Closing stock', '[data-testid="ps-form"]'], ['assets', 'Assets & depreciation', '[data-testid="assets-list"]'], ['accruals', 'Accruals & recurring', '[data-testid="recurring-list"]'],
  ['gstclose', 'Tax close & pay', '[data-testid="pg-form"]'], ['yearclose', 'Year close', '[data-testid="py-res"]'],
];
/* the control accounts' own statements: every line carries its party_id; the cashier (`by`) is the owner, never the party */
const LINE = (id, date, no, party, dr, cr, run, kind, by) => ({ date, what: kind === 'purchase' ? 'Purchase' : 'Sale', ref: null, party_id: party, source_chit_id: id, dr_minor: dr, cr_minor: cr, running_minor: run,
  entry_id: 'e-' + date, entry_no: null, event_type: null, reverses_entry_id: null, reversed_by: null,   /* PERF1 / M29: a ledger line names its entry and its reversal pair (the contract's keys; the journal's entry_id is the same 'e-' + date) */
  source: books.source({ kind: kind || 'bill', ref: no, chit_id: id, how: kind === 'purchase' ? null : 'On credit', counter: kind === 'purchase' ? null : 'C2', by }) });
const L1 = LINE('k1', '2026-09-05', 'C2/26-27/0016', 'c1', 300000, 0, 300000, 'bill', 'Mayur Bhavan');
const L2 = LINE('k2', '2026-09-06', 'C2/26-27/0017', 'c2', 300000, 0, 600000, 'bill', 'Mayur Bhavan');
const P1 = LINE('k3', '2026-09-03', 'AM-81', 's1', 0, 150000, -150000, 'purchase', 'Ravi');
const P2 = LINE('k4', '2026-09-04', 'KV-12', 's2', 0, 100000, -250000, 'purchase', 'Ravi');
const CONTROL = {
  '1300': books.ledger('1300', 'Customers (Sundry Debtors)', [L1, L2], { closing_minor: 600000, parties_check: { agree: true, amount_minor: 0, entries: 0, list_minor: 600000, ledger_minor: 600000, currency: 'INR' } }),
  '2100': books.ledger('2100', 'Suppliers (Sundry Creditors)', [P1, P2], { closing_minor: -250000, parties_check: { agree: true, amount_minor: 0, entries: 0, list_minor: -250000, ledger_minor: -250000, currency: 'INR' } }),
};
/* the journal behind a sale: its Dr/Cr lines, each tax and sales line carrying its rate the way the frozen invoice holds it.
   PERF1: an opened ledger line reads its own entry by id (GET /daybook?entries=<entry_id>), so the entry's id must be the one the statement line names ('e-' + date, lib/books-api.cjs) */
const JOURNAL = [['k1', '2026-09-05', 'C2/26-27/0016', 'c1', 'Ravi Stores', 11], ['k2', '2026-09-06', 'C2/26-27/0017', 'c2', 'Chola Auto Care', 12]].map(([id, d, no, pid, pname, n]) => ({ entry_id: 'e-' + d, entry_no: 'JV/2026-27/0000' + n, posting_date: d, doc_date: d, event_type: 'sale_bill', source_chit_id: id, reverses_entry_id: null, narration: 'Sale',
  source: books.source({ kind: 'bill', ref: no, chit_id: id, how: 'On credit', counter: 'C2', by: 'Mayur Bhavan' }),
  lines: [{ code: '1300', name: 'Customers (Sundry Debtors)', party_id: pid, party_name: pname, dr_minor: 300000, cr_minor: 0, counter: 'C2', rate: null, fx: null }, { code: '4000', name: 'Sales', party_id: null, party_name: null, rate: 12, dr_minor: 0, cr_minor: 267857, counter: 'C2' },
    { code: '2200', name: 'Output CGST', party_id: null, party_name: null, rate: 6, dr_minor: 0, cr_minor: 16072, counter: 'C2' }, { code: '2201', name: 'Output SGST', party_id: null, party_name: null, rate: 6, dr_minor: 0, cr_minor: 16071, counter: 'C2' }] }));
const PARTY_LINES = { c1: [Object.assign({}, L1, { running_minor: 300000 })], c2: [Object.assign({}, L2, { running_minor: 300000 })], s1: [P1], s2: [Object.assign({}, P2, { running_minor: -100000 })] };
/* who owes and who is owed: one set of parties behind both answers of GET /dues (the plain one and list=1) */
const DUES_PARTIES = [
  { party_id: 'c1', party_no: 'P-00001', name: 'Ravi Stores', side: 'customer', balance_minor: 300000, oldest_due: '2026-08-01', disputed_minor: 0, buckets: { not_due: 0, lt_6m: 300000 } },
  { party_id: 'c2', party_no: 'P-00002', name: 'Chola Auto Care', side: 'customer', balance_minor: 300000, oldest_due: '2026-09-06', disputed_minor: 0, buckets: { not_due: 0, lt_6m: 300000 } },
  { party_id: 's1', party_no: 'P-00003', name: 'Agro Mills', side: 'supplier', balance_minor: -150000, oldest_due: '2026-09-03', disputed_minor: 0, buckets: { not_due: -150000 } },
  { party_id: 's2', party_no: 'P-00004', name: 'Kavi Traders', side: 'supplier', balance_minor: -100000, oldest_due: '2026-09-04', disputed_minor: 0, buckets: { not_due: -100000 } },
];
function duesParties(S, u) {
  const side = S.sideFilter && u.searchParams.get('side');
  return DUES_PARTIES.map((row) => (S.suppliersSettled && row.side === 'supplier' ? Object.assign({}, row, { balance_minor: 0, buckets: { not_due: 0 } }) : row)).filter((row) => !side || row.side === side);
}
const AGES = ['not_due', 'd0_30', 'd31_60', 'over60'];
const daysLate = (due) => Math.max(0, Math.round((Date.parse(TODAY) - Date.parse(due)) / 86400000));
const ageOf = (days) => (!days ? 'not_due' : days <= 30 ? 'd0_30' : days <= 60 ? 'd31_60' : 'over60');
/* list=1, the one Dues page's read: each customer has one open bill, aged by its due day; the suppliers' bills stand in pay_list, oldest due first */
function duesList(parties) {
  const customers = parties.filter((row) => row.side === 'customer').map((row) => {
    const days = daysLate(row.oldest_due), age = ageOf(days), split = (value, none) => Object.fromEntries(AGES.map((key) => [key, key === age ? value : none]));
    const { not_due, ...late } = split(days, null);
    return Object.assign({}, row, { age_minor: split(row.balance_minor, 0), age_days: late, days_late: days || null, late_minor: days ? row.balance_minor : 0 });
  });
  const totals = Object.fromEntries(AGES.map((key) => { const held = customers.filter((row) => row.age_minor[key]); return [key, { count: held.length, minor: held.reduce((sum, row) => sum + row.age_minor[key], 0) }]; }));
  const behind = customers.filter((row) => row.days_late);
  totals.late = { count: behind.length, minor: behind.reduce((sum, row) => sum + row.late_minor, 0) };
  const money = 1740000, tiles = Object.fromEntries(['late', 'week', 'month', 'later'].map((key) => [key, { count: 0, minor: 0 }])); /* the shop's cash 12,400.00 and bank 5,000.00 */
  let left = money;
  const rows = parties.filter((row) => row.side === 'supplier' && row.balance_minor).map((row) => {
    const owed = -row.balance_minor, tile = daysLate(row.oldest_due) ? 'late' : 'week';
    left -= owed; tiles[tile].count += 1; tiles[tile].minor += owed;
    return { kind: 'bill', ref: 'bill:' + row.party_id, party_id: row.party_id, name: row.name, bill_no: null, due_date: row.oldest_due, amount_minor: owed, after_minor: left, tile };
  });
  return Object.assign(books.dues(customers.concat(parties.filter((row) => row.side === 'supplier')), { asOf: TODAY }), { band_totals: totals,
    pay_list: { money_minor: money, bank_minor: 500000, drawer_minor: 1240000, cheques_counted: true, total_minor: money - left, tiles, held: [], rows, rows_total: rows.length, more: false, next: null } });
}

/* ── the stand-in: one shop's chart, its trial balance, its two bills folders ───────────────────────────────── */
function standIn(over) {
  return Object.assign({
    calls: [], enabled: true, enables: 0, healthStatus: null,
    accounts: [
      { code: '1300', name: 'Customers (Sundry Debtors)', is_group: false }, { code: '1300-P00001', name: 'Ravi Stores', is_group: false },
      { code: '2100', name: 'Suppliers (Sundry Creditors)', is_group: false }, { code: '2100-P00003', name: 'Agro Mills', is_group: false },
      { code: '1400', name: 'Cash', is_group: false }, { code: '1500', name: 'Bank', is_group: false, role: 'bank' }, { code: '1510', name: 'UPI collections', is_group: false },
      { code: '1200', name: 'Stock-in-hand', is_group: false }, { code: '2200', name: 'Output CGST', is_group: false }, { code: '2210', name: 'Input CGST', is_group: false },
      { code: '2220', name: 'TDS payable', is_group: false }, { code: '2900', name: 'Suspense', is_group: false },
      { code: '3000', name: 'Capital', is_group: false }, { code: '3900', name: 'Profit and loss (retained)', is_group: false },
      { code: '4000', name: 'Sales', is_group: false }, { code: '4200', name: 'Interest received', is_group: false },
      { code: '5000', name: 'Purchases', is_group: false }, { code: '6000', name: 'Expenses', is_group: true }, { code: '6010', name: 'Rent', is_group: false },
      { code: '6090', name: 'Bank charges', is_group: false }, { code: '6900', name: 'Round off', is_group: false },
      { code: '7777', name: 'A code the design never named', is_group: false },
    ],
    tb: [
      { code: '1300', name: 'Customers (Sundry Debtors)', dr_minor: 600000, cr_minor: 0 }, { code: '2100', name: 'Suppliers (Sundry Creditors)', dr_minor: 0, cr_minor: 250000 },
      { code: '1400', name: 'Cash', dr_minor: 1240000, cr_minor: 0 }, { code: '4000', name: 'Sales', dr_minor: 0, cr_minor: 1590000 },
      { code: '6010', name: 'Rent', dr_minor: 100000, cr_minor: 0 }, { code: '1510', name: 'UPI collections', dr_minor: 0, cr_minor: 0 },
    ],
    folders: [
      { folder_id: 'a0000000-0000-5000-8000-000000002100', parent_id: null, name: 'Bills · Received', code: 'B-2100', kind: 'view', system: true, scope: null, side: 'received', count: 2, total: 3 },
      { folder_id: 'a0000000-0000-5000-8000-000000001300', parent_id: null, name: 'Bills · Issued', code: 'B-1300', kind: 'view', system: true, scope: null, side: 'issued', count: 1, total: 2 },
      { folder_id: 'a0000000-0000-5000-8000-000000001400', parent_id: null, name: 'Receipts', code: 'R-1400', kind: 'view', system: true, scope: null, side: null, count: 1, total: 1 },
      { folder_id: 'c0000000-0000-4000-8000-00000000000b', parent_id: null, name: 'Urgent', scope: 'task', kind: 'filed', count: 1 },
    ],
    bills: {
      'a0000000-0000-5000-8000-000000002100': [
        { chit_id: 'rb1', bill_no: 'AM-81', manual_subject: 'Bill AM-81 from Agro Mills', counterparty_name: 'Agro Mills', value: '481.65', currency: 'INR', doc_kind: 'bill_received',
          bill: { step: 'goods_checked', code: 'B-2100', label: 'Goods checked', by: 'chola-ravi', at: '2026-10-01T08:50:00Z', open: true, paid: false } },
        { chit_id: 'rb2', bill_no: 'AM-82', manual_subject: 'Bill AM-82 from Agro Mills', counterparty_name: 'Agro Mills', value: '1200', currency: 'INR', doc_kind: 'bill_received',
          bill: { step: 'disputed', code: 'DSP', label: 'Bill refused', by: 'chola-ravi', at: '2026-10-02T04:30:00Z', open: true, paid: false } }],
      'a0000000-0000-5000-8000-000000001300': [
        { chit_id: 'ib1', bill_no: 'C1/26-27/0041', manual_subject: 'Bill C1/26-27/0041 to Ravi Stores', counterparty_name: 'Ravi Stores', value: '1880', currency: 'INR', doc_kind: 'bill_issued',
          bill: { step: 'issued', code: 'B-1300', label: 'Issued — waiting on payment', by: 'mani', at: '2026-10-01T05:10:00Z', open: true, paid: false } }],
    },
    waiting: [{ id: 1, chit_id: 'ch7', ref: 'bill:ch7', why: 'Paid by Points — there is no ledger for Points yet.', tries: 3, since: '2026-09-28T10:00:00Z' }],
    last: null,
  }, over || {});
}
const claims = (h) => { try { return JSON.parse(Buffer.from(String(h || '').replace(/^Bearer /, '').split('.')[1], 'base64').toString()); } catch (_) { return {}; } };
async function route(S, r) {
  const q = r.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  S.calls.push(m + ' ' + p + u.search);
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Mayur Bhavan', currency_code: 'INR', ledger_on: true } });
  /* "Your work" on the shell's rail: the API's keys (truncated · counts · lines · figures), nothing waiting */
  if (p === '/api/work/facts') return J(r, 200, { truncated: false, counts: { orders_in: 0, orders_out: 0, tasks: 0, done: 0 }, lines: [], figures: { orders_new: 0, tasks_mine: 0, orders_in: 0, orders_out: 0, tasks: 0, done: 0 } });
  if (p === '/api/folders' && m === 'GET') return J(r, 200, { folders: S.folders });
  let x;
  if ((x = p.match(/^\/api\/folders\/([^/]+)\/chits$/))) return J(r, 200, { chits: S.bills[x[1]] || [] });
  if (p.startsWith('/api/books')) {
    if (p === '/api/books/enable' && m === 'POST') { S.enables++; S.enabled = true; return J(r, 200, books.enable()); }
    if (!S.enabled) return J(r, 404, { error: 'Not found' });
    if (p === '/api/books/risk') return J(r, 200, RISK);
    if (p === '/api/books/overview' || p === '/api/books/cashflow') return J(r, 200, C.example('GET ' + p)); /* How we are doing, and the cash part of Risk & Compliance: the contract's own answers */
    if (p === '/api/books/may') return J(r, 200, books.may({ owner: true })); if (p === '/api/books/health') { if (S.healthStatus) return J(r, S.healthStatus, { error: 'down' }); return J(r, 200, books.health({ waiting: S.waiting.map((w) => books.waitingRow({ id: w.id, chit_id: w.chit_id, ref: w.ref, reason: w.why, tries: w.tries, since: w.since, todo: w.todo || 'record', name: w.name || null })) })); }
    if (p === '/api/books/accounts' && m === 'GET') return J(r, 200, { can_rename: false, accounts: S.accounts.map((a) => books.accountRow(Object.assign({ account_id: 'acc-' + a.code }, a))) });
    if (p === '/api/books/opening' && m === 'GET') return J(r, 200, { date: null, default_date: '2026-04-01', lines: [], pinned: [{ code: '1400' }, { code: '3000' }] }); /* the opening page (l16): nothing saved yet, the pack's pinned ledgers */
    if (p === '/api/books/opening/years' && m === 'GET') return J(r, 200, { years: [] });
    if (p === '/api/books/trial-balance') { S.last = u.searchParams.get('asOf'); return J(r, 200, books.trialBalance(S.tb, { total_dr_minor: 1940000, total_cr_minor: 1840000, balanced: false })); }
    if ((x = p.match(/^\/api\/books\/party\/([^/]+)\/statement$/))) { const pl = PARTY_LINES[x[1]] || []; return J(r, 200, books.statement(x[1], { opening_minor: 0, closing_minor: pl.length ? pl[pl.length - 1].running_minor : 0, lines: pl.map((l) => ({ date: l.date, what: l.what, ref: l.ref, source_chit_id: l.source_chit_id, entry_id: l.entry_id, source: l.source, dr_minor: l.dr_minor, cr_minor: l.cr_minor, running_minor: l.running_minor })) })); }
    if (p === '/api/books/ledger/4000') return J(r, 200, books.ledger('4000', 'Sales', Array.from({ length: 80 }, (_, i) => ({ date: '2026-09-' + String(1 + (i % 28)).padStart(2, '0'), what: 'Sale', ref: 'SV/2026-27/' + String(i + 1).padStart(6, '0'), source_chit_id: null, source: null, dr_minor: 0, cr_minor: 10000 + i })), { closing_minor: -1000 * 80 }));
    if (p === '/api/books/ledger/1500') return J(r, 200, books.ledger('1500', 'Bank', [], { opening_minor: 500000, closing_minor: 500000 }));
    if (p === '/api/books/ledger/6010') return J(r, 200, books.ledger('6010', 'Rent', [{ date: '2026-09-03', what: 'Expense', ref: 'JV/2026-27/000005', source_chit_id: 'x1', source: { kind: 'expense', ref: 'C2/26-27/0003', chit_id: 'x1' }, dr_minor: 100000, cr_minor: 0, running_minor: 100000 }], { closing_minor: 100000 }));
    if ((x = p.match(/^\/api\/books\/ledger\/([^/]+)$/)) && CONTROL[x[1]]) return J(r, 200, Object.assign({}, CONTROL[x[1]], { lines: CONTROL[x[1]].lines.concat(((S.extra && S.extra[x[1]]) || []).map((l) => Object.assign({ doc_date: l.date }, l))) }, S.closing && S.closing[x[1]] != null ? { closing_minor: S.closing[x[1]], parties_check: { agree: false, amount_minor: S.closing[x[1]] - CONTROL[x[1]].closing_minor, entries: ((S.extra && S.extra[x[1]]) || []).length, list_minor: CONTROL[x[1]].closing_minor, ledger_minor: S.closing[x[1]], currency: 'INR' } } : {}));
    if ((x = p.match(/^\/api\/books\/ledger\/([^/]+)$/))) return J(r, 200, books.ledger(x[1], 'Cash', [{ date: '2026-09-02', what: 'Sale', ref: 'JV/2026-27/000001', source_chit_id: null, source: null, dr_minor: 1240000, cr_minor: 0, running_minor: 1240000 }], { closing_minor: 1240000 }));
    if (p === '/api/books/daybook') return J(r, 200, books.daybook(JOURNAL.concat([{ entry_id: 'e1', entry_no: 'JV/2026-27/000001', posting_date: TODAY, doc_date: TODAY, event_type: 'walkin_day', source_chit_id: null, reverses_entry_id: null, narration: 'Walk-in sales',
      source: books.source({ kind: 'day', counter: 'C1', count: 11, how: 'Cash', split: [{ how: 'Cash', amount_minor: 124000 }] }), lines: [{ code: '1400', name: 'Cash', party_id: null, party_name: null, dr_minor: 124000, cr_minor: 0, counter: 'C1', rate: null, fx: null }, { code: '4000', name: 'Sales', party_id: null, party_name: null, dr_minor: 0, cr_minor: 124000, counter: 'C1', rate: null, fx: null }] }]).map((e) => Object.assign({ reversed_by: null, reversed_by_id: null }, e))));   /* the contract's reversal pair, null = not reversed */
    if (p === '/api/books/todo') return S.todoStatus ? J(r, S.todoStatus, { error: 'down' }) : J(r, 200, (S.todo || [
      { kind: 'bills_to_accept', count: 1, words: '1 supplier bill is waiting for you to confirm the goods. Confirm them and they post.', action: { label: 'Open the bills', screen: 'waiting', call: 'GET /api/books/health' } },
      { kind: 'months_not_locked', count: 2, words: '2 months are over but still open: August 2026, September 2026.', action: { label: 'Lock the months', screen: 'periods', call: 'POST /api/books/periods/:fy/:period/lock' } }]).map(books.todoRow));
    if (p === '/api/books/bank/transfers' && m === 'GET') return J(r, 200, { accounts: [{ code: '1500', name: 'Bank' }], moves: [], more: false }); /* one own account, nothing moved: the Transfers page says so */
    if (p === '/api/books/bank/statement-files' && m === 'GET' && u.searchParams.get('months') === '6') return J(r, 200, { currency: 'INR', months: [], accounts: [], cells: [], files: [], total: 0, next: null, older: 0 }); /* the Transfers page asks for its own account: no statement kept yet */
    if (p === '/api/books/bank/rules' && m === 'GET')return J(r, 200, { kept: true, rules: [], total: 0, page: 1, limit: 200, conditions_kept: true, conditions: [], ordered: true, posting: false }); /* this book keeps rules and has none yet */
    if (p === '/api/books/period-end') return J(r, 200, { fiscal_year: FYNOW, years: [{ key: FYNOW, label: FYNOW }], summary: '', months: [{ month: TODAY.slice(0, 7), label: 'This month', from: TODAY.slice(0, 7) + '-01', to: TODAY, state: 'open', entries: 1, bank: { state: 'none', words: 'not over yet' }, clear_up: { count: 0, words: '' }, tax: { state: 'open', words: '' }, lock: { state: 'open' }, next: 'nothing yet', steps: [], note: null }] });
    if (p === '/api/books/dues' && u.searchParams.get('list') === '1') return J(r, 200, duesList(duesParties(S, u)));
    if (p === '/api/books/dues') return J(r, 200, books.dues(duesParties(S, u), { asOf: TODAY }));
    if (p === '/api/books-grants' && m === 'GET') return J(r, 200, { given: [], parents: [] });   /* Who can see my books: nobody yet */
    if (p === '/api/books/cheques') return J(r, 200, books.cheques({ cheques: [{ payment_id: 'chq9', party_id: 'c2', name: 'Meena Traders', amount_minor: 50000, cheque_no: '778899', cheque_bank: 'SBI', status: 'cheque_received', next: ['deposited'] }] }));   /* the contract's keys beside them: asOf · pdc_reminders · remind */
    if (p === '/api/books/pl') return J(r, 200, books.pl([{ code: '4000', name: 'Sales', amount_minor: 1590000 }], [{ code: '6010', name: 'Rent', amount_minor: 100000 }], { profit_minor: 1490000 }));
    if (p === '/api/books/bs') return J(r, 200, books.bs([{ code: '1300', name: 'Debtors', amount_minor: 600000 }], [], [], { total_assets_minor: 600000, total_liab_equity_minor: 600000, balanced: true }));
    if (p === '/api/books/packs') return J(r, 200, { packs: [] });
    if (p === '/api/books/periods') return J(r, 200, books.periods([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => books.periodRow(FYNOW, n, n === 5 ? 'soft_locked' : 'open'))));
    if (p === '/api/books/attention') return J(r, 200, { from: u.searchParams.get('from'), to: u.searchParams.get('to'), total: 0, no_tax_invoice: 0, no_file: 0, no_source: 0, open_queries: null, needs: 0 });   /* the evidence strip over the Ledgers: nothing needs attention (not a 404 notice in the tree) */
    return J(r, 404, { error: 'no stand-in for ' + p });
  }
  if (m === 'GET') return J(r, 200, {});
  return J(r, 200, { ok: true });
}
module.exports = { VIEWS, BEHIND_PERIOD_END, LINE, L1, L2, P1, P2, CONTROL, JOURNAL, PARTY_LINES, standIn, claims, route };
