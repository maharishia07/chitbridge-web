'use strict';
/* PATTERN-A (walk 2 Dec 2026, W-15): the Bank sign-off grid leaves out the months before the books start (the api's books_start on GET /bank/statement-files).
   Fixture: a fresh shop, books switched on 2 Dec 2026, this month December; the window is Jul-Dec.
   Hand: Jul..Nov are before the books (no statement, no sign-off asked: "0 of 5" becomes 0 months due); Dec is the month in progress.
   A month before the start that DOES hold a kept statement still shows it. Run: node tests/books-start-bank-grid.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../public/app/cap-bank-home.js', 'utf8');
const from = src.indexOf('const bkhBeforeBooks'), to = src.indexOf('/** the count of each state over some accounts');
assert(from > 0 && to > from, 'the state helpers are found');
const dueAt = src.indexOf('const bkhMonthsDue'), dueEnd = src.indexOf('\n', dueAt);
assert(dueAt > 0, 'bkhMonthsDue is found');
const ctx = { BKST: { data: { books_start: '2026-12-02' } }, BANK_HOME: { known: true, signed: {} }, bkhSignedIn: () => false, bkhThisMonth: () => '2026-12', bkhTally: () => ({ signed: 0, unfiled: 0 }) };
vm.createContext(ctx);
vm.runInContext(src.slice(from, to) + src.slice(dueAt, dueEnd) + '\nthis.state = bankHomeState; this.due = bkhMonthsDue; this.before = bkhBeforeBooks;', ctx);
const acct = { account_id: 'a1' };
const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
const states = months.map((month) => ctx.state(acct, month, undefined));
assert.deepStrictEqual(states, ['before', 'before', 'before', 'before', 'before', 'current'], 'Jul-Nov are before the books, Dec is in progress: ' + states);
assert.strictEqual(ctx.due({ months, accounts: [acct] }), 0, 'no month is due for a shop that started this month');
assert.strictEqual(ctx.state(acct, '2026-09', { missing: false }), 'open', 'a month before the start that holds a kept statement still shows it');
ctx.BKST.data = { books_start: null };
assert.strictEqual(ctx.state(acct, '2026-07', undefined), 'missing', 'no start known (an older api): the old reading, missing');
assert.strictEqual(ctx.due({ months, accounts: [acct] }), 5, 'no start known: the old count of 5 months due');
console.log('  ok  the sign-off grid: months before the books start are "before", never missing, never due');
