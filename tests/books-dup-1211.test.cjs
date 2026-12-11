'use strict';
/* DUP-AUDIT 3,4,5,7 + SCREEN-CALC A8,A9 (11 Dec 2026): one definition each, and a guard that fails if a second one comes back.
   3  every books tab waits for the books' start while it is unread (no list to drift)
   4  the books' start has ONE reader (bkBooksStart) and ONE month key (bkBooksStartMonth); no BKB.booksStart, no BKST.data.books_start, no slice(0,7) of it
   5  the statement's running balance at the books' start is CBBankOpening.runningAt; the saved opening's adjuster calls it
   7  "which month holds this day" is bkPeriodHolding (day-book-kind.js, loaded on every books host); no second `period >= 1 && start_date <= day` test
   A8/A9 the trial balance and balance sheet verdicts are the server's `balanced`, never a browser compare
   HAND (A$, books start 1 Jul 2026; statement from 20 Jun opens 100.00): lines 25 Jun +50.00, 28 Jun -20.00, 2 Jul +10.00 -> running balance at 1 Jul = 100 + 50 - 20 = 130.00 (13000), 2 lines before the start.
   Run: node tests/books-dup-1211.test.cjs */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const app = path.join(__dirname, '..', 'public', 'app');
const read = (f) => fs.readFileSync(path.join(app, f), 'utf8').replace(/\r\n/g, '\n');
const files = fs.readdirSync(app).filter((f) => /\.js$/.test(f));
const books = read('cap-books.js');
const lift = (src, name) => { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, name + ' found'); let depth = 0, i = src.indexOf('{', at); for (; i < src.length; i++) { if (src[i] === '{') depth++; if (src[i] === '}' && --depth === 0) break; } return src.slice(at, i + 1); };
const strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
let ran = 0; const ok = (what) => { ran++; console.log('ok  ' + what); };

/* 4 · one reader */
const getter = lift(books, 'bkBooksStart');
assert.strictEqual((strip(books).match(/Object\(BK\.lk\)\.booksStart/g) || []).length, 1, 'cap-books.js reads lk.booksStart in ONE place (the getter)');
for (const f of files) {
  const code = strip(read(f));
  assert.ok(!/\bBKB\.booksStart\b/.test(code), f + ': no second store BKB.booksStart');
  assert.ok(!/BKST\.data\.books_start/.test(code), f + ': the statements answer is not a second reader of the books start');
  assert.ok(!/booksStart[^;\n]{0,60}\.slice\(0,\s*7\)/.test(code), f + ': the books-start month key is bkBooksStartMonth, never a slice');
  if (f !== 'cap-books.js') assert.ok(!/\bBK\.lk\.booksStart\b|Object\(BK\.lk\)\.booksStart/.test(code), f + ': reads the books start through bkBooksStart()');
}
const world = (lk) => { const c = { BK: { lk }, Object, String }; vm.createContext(c); vm.runInContext(getter + lift(books, 'bkBooksStartMonth') + lift(books, 'bkTabWaitsForBooksStart'), c); return c; };
assert.strictEqual(world(undefined).bkBooksStart(), undefined, 'unread = undefined');
assert.strictEqual(world({ booksStart: null }).bkBooksStart(), null, 'no start = null');
assert.strictEqual(world({ booksStart: '2026-07-01' }).bkBooksStartMonth(), '2026-07', 'month key');
assert.strictEqual(world({ booksStart: null }).bkBooksStartMonth(), null, 'no start has no month');
ok('4: one getter, one month key, no second store (undefined = unread, null = none)');

/* 3 · every tab waits while unread, none once read */
const waits = lift(books, 'bkTabWaitsForBooksStart');
assert.ok(!/indexOf|'daybook'/.test(waits), 'the wait rule holds no tab list');
for (const tab of ['daybook', 'pl', 'ledgers', 'tb', 'bs', 'dues', 'cheques', 'waiting', 'lock', 'packs', 'opening', 'accounts', 'a-tab-added-later']) {
  assert.strictEqual(world(undefined).bkTabWaitsForBooksStart(tab), true, tab + ' waits for the unread start');
  assert.strictEqual(world({ booksStart: '2026-07-01' }).bkTabWaitsForBooksStart(tab), false, tab + ' does not wait once read');
  assert.strictEqual(world({ booksStart: null }).bkTabWaitsForBooksStart(tab), false, tab + ' does not wait when the books have no start');
}
ok('3: every books tab waits once for the books start, one rule');

/* 5 · one running balance */
const O = require(path.join(app, 'bank-opening-offer.js'));
const facts = { statementOpeningMinor: 10000, booksOpeningMinor: 0, statementFrom: '2026-06-20', booksStart: '2026-07-01', today: '2026-12-11', lines: [{ date: '2026-06-25', credit_minor: 5000, debit_minor: 0 }, { date: '2026-06-28', credit_minor: 0, debit_minor: 2000 }, { date: '2026-07-02', credit_minor: 1000, debit_minor: 0 }] };
const running = O.runningAt(facts, '2026-07-01');
assert.strictEqual(running.minor, 13000, 'running balance at the start: 100.00 + 50.00 - 20.00');
assert.strictEqual(running.before, 2);
assert.strictEqual(O.offerOf(facts).minor, running.minor, 'the offered opening IS the running balance');
const opening = read('cap-bank-opening.js');
assert.ok(/CBBankOpening\.runningAt\(/.test(opening), 'the saved opening applies runningAt');
assert.ok(!/credit_minor\) \|\| 0\) - \(Number\(item\.debit_minor/.test(strip(opening)), 'cap-bank-opening.js holds no second credit-minus-debit reduce');
const c5 = { CBBankOpening: O, bankOpeningSaved: () => ({ day: '2026-07-01' }), Object, Array, Number };
vm.createContext(c5);
vm.runInContext(lift(opening, 'bankOpeningAfterParse'), c5);
const applied = c5.bankOpeningAfterParse({ opening_minor: 10000, lines: facts.lines.map((x) => Object.assign({}, x)) });
assert.strictEqual(applied.opening_minor, O.offerOf(facts).minor, 'applied opening = offered opening');
assert.strictEqual(applied.lines.length, 1);
assert.strictEqual(applied.left_in_opening, 2);
ok('5: offered opening = applied opening = runningAt (13000), 2 lines left in it');

/* 7 · one "which month holds this day" */
const P = {}; vm.runInThisContext(read('day-book-kind.js'), { filename: 'day-book-kind.js' }); P.holding = globalThis.bkPeriodHolding; P.booksMonths = globalThis.bkBooksMonths;
const rows = [{ period: 0, fiscal_year: '2026-27', start_date: '2026-06-30', end_date: '2026-06-30' }, { period: 1, fiscal_year: '2026-27', start_date: '2026-07-01', end_date: '2026-07-31' }, { period: 2, fiscal_year: '2026-27', start_date: '2026-08-01', end_date: '2026-08-31', before_books: true }, { period: 3, fiscal_year: '2026-27', start_date: '2026-09-01', end_date: '2026-09-30' }];
assert.strictEqual(P.holding(rows, '2026-07-31').period, 1, 'the last day belongs to its month');
assert.strictEqual(P.holding(rows, '2026-08-01').period, 2);
assert.strictEqual(P.holding(rows, '2026-06-30'), null, 'the opening period 0 never holds a day');
assert.strictEqual(P.holding(rows, '2027-01-01'), null, 'a day the rows do not cover');
assert.deepStrictEqual(P.booksMonths(rows).map((r) => r.period), [1, 3], 'the months of the books: period >= 1, not before the books');
const lock = require(path.join(app, 'bank-lock.js'));
assert.strictEqual(lock.rowOfDay(rows, '2026-09-15').period, 3, 'bank-lock asks the same helper');
for (const f of files) {
  if (f === 'day-book-kind.js') continue;
  assert.ok(!/period\)\s*>=\s*1\s*&&[^\n]*start_date[^\n]*<=[^\n]*end_date/.test(strip(read(f))), f + ': a second "month holds this day" test (use bkPeriodHolding)');
}
ok('7: bkPeriodHolding and bkBooksMonths (day-book-kind.js) are the one reader; bank-lock and the Month lock use it');

/* A8 / A9 · the verdict is the server's */
const code = strip(books);
assert.ok(!/total_dr_minor\)\s*===\s*Number\(reply\.total_cr_minor/.test(code), 'A8: the trial balance verdict is not a browser compare');
assert.ok(!/total_assets_minor\)\s*===\s*Number\(reply\.total_liab_equity_minor/.test(code), 'A9: the balance sheet verdict is not a browser compare');
assert.ok((code.match(/ok = !!reply\.balanced/g) || []).length === 2, 'A8 and A9 both read reply.balanced');
ok('A8, A9: trial balance and balance sheet read the server verdict');
/* 3 · and the wait costs no extra trip: the painter's first periods read in the same turn takes the read the wait just made; any later read goes to the api */
(async () => {
  let trips = 0;
  const c3 = { BK: {}, Object, Number, Array, api: async () => { trips++; return { periods: [{ period: 1, fiscal_year: '2026-27', status: 'open' }], books_start: { start_date: '2026-07-01' }, months_to_lock: 0 }; }, bkFyNow: () => '2026-27' };
  vm.createContext(c3);
  vm.runInContext('async ' + lift(books, 'bkPeriodsLoad'), c3);
  await c3.bkPeriodsLoad();
  assert.strictEqual(trips, 1, 'the wait reads the months once');
  c3.BK.lkReuse = true;
  await c3.bkPeriodsLoad();
  assert.strictEqual(trips, 1, "the painter's own first read in that turn costs no trip");
  await c3.bkPeriodsLoad();
  assert.strictEqual(trips, 2, 'a later read (after a lock or an unlock) goes to the api again');
  assert.ok(/BK\.lkReuse = true; try \{ painter\(body\)/.test(books), 'bkTab hands the read to the painter');
  ok('3: the wait costs 0 extra trips (1 read shared with the painter; later reads are fresh)');
  console.log('books-dup-1211: ' + ran + ' ok');
})().catch((e) => { console.error(e); process.exit(1); });
