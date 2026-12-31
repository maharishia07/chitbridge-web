/* firm-bank-standin.cjs - the invented firm (7 and 150 clients, demo names) the browser proofs of the bank view answer with, in the shape lib/books-practice-bank.js gives.
 * One stand-in for e2e/firm-bank-look.cjs (the firm's Home) and e2e/network-bank-view.cjs (the Network page's view). */
'use strict';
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
/** every third client has a query waiting on us, every fifth one waiting on the client */
function queries(n) {
  const us = n % 3 === 1 ? 1 + (n % 2) : 0, them = n % 5 === 2 ? 1 : 0;
  return { open: us + them, on_us: us, on_client: them };
}
const DAY = 86400000;
/** the next return: every seventh client late, every seventh due within the week, the rest later, in no name order (today is 2026-12-27) */
function bas(n) {
  const days = n % 7 === 6 ? 3 + (n % 3) : 30 + ((n * 11) % 45);
  const day = (away) => new Date(Date.parse('2026-12-27') + away * DAY).toISOString().slice(0, 10);
  const late = n % 7 === 3 ? { n: 1, form: 'BAS', label: 'Jul–Sept 2026', due: day(-60), days_late: 60 } : null;
  return { form: 'BAS', due_date: day(days), due_in_days: days, lodged_known: false, overdue: late };
}
function answer(clients) {
  const of = (state) => clients.filter((c) => c.bank_books.state === state);
  const differing = of('differ');
  const tiles = { clients: clients.length, agree: of('agree').length, differ: differing.length, statement_missing: clients.filter((c) => c.bank_books.statement_missing).length, not_checked: clients.filter((c) => c.bank_books.state !== 'agree' && c.bank_books.state !== 'differ').length, not_shown: 0, difference: differing.length ? [{ currency: 'AUD', difference_minor: differing.reduce((sum, c) => sum + c.bank_books.difference[0].difference_minor, 0), accounts_differing: differing.length }] : [] };
  /* what the client list (Client work, Returns due) reads on a row beside the bank words: checked counts, open queries, and a return that is late, due this week or later */
  clients.forEach((c, n) => Object.assign(c, {
    stage: 'books_in', stage_blocker: null, year_end: null, queries: queries(n), checked: { n: (n * 37) % 41, of: 40, period: null }, months_unlocked: 0, currency: 'AUD',
    bank: { state: 'reconciled' }, bas: bas(n)
  }));
  return { rule: 'x', words: {}, today: '2026-12-27', band: { bands: [{ key: 'pipeline', label: 'Year end', first: true, tiles: [] }], pipeline: [], health: [] }, clients, total: clients.length, page: 1, limit: 200, has_more: false, truncated: false, ended: [], own_trade: false, bank_books: { as_at: '2026-12-27', months: MONTHS, tiles } };
}
const token = () => { const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); return b64({ alg: 'none' }) + '.' + b64({ identity_id: 'ent-firm', identity_type: 'entity', exp: 4102444800 }) + '.x'; };

module.exports = { MONTHS, SEVEN, MANY, answer, token, id };
