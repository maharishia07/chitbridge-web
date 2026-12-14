'use strict';
/* MSC-028: the day the books start, on the Bank side, is read in ONE place (bkhBooksStartDay in cap-bank-home.js); the chart, the home grid and the opening offer ask it.
   Hand: the statements answer says books_start '2026-07-01' (a date or a timestamp) -> day '2026-07-01', month '2026-07'; no start known -> null, never a made-up day.
   Run: node tests/msc028-books-start-one-reader.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const dir = __dirname + '/../public/app/';
const home = fs.readFileSync(dir + 'cap-bank-home.js', 'utf8');
const from = home.indexOf('const bkhBooksStartDay'), to = home.indexOf('\n', from);
assert(from > 0, 'bkhBooksStartDay is the reader in cap-bank-home.js');
const ctx = { BKST: { data: { books_start: '2026-07-01T00:00:00Z' } } };
vm.createContext(ctx);
vm.runInContext(home.slice(from, to) + '\nthis.day = bkhBooksStartDay;', ctx);
assert.strictEqual(ctx.day(), '2026-07-01', 'a timestamp is cut to its day');
ctx.BKST.data = { books_start: null };
assert.strictEqual(ctx.day(), null, 'no start known: null');
ctx.BKST.data = null;
assert.strictEqual(ctx.day(), null, 'no answer read yet: null');
['cap-bank-chart.js', 'cap-bank-opening.js', 'cap-bank-home.js'].forEach((name) => {
  const text = fs.readFileSync(dir + name, 'utf8').split('\n').filter((line) => !/const bkhBooksStartDay/.test(line)).join('\n');
  assert(!/BKST\.data\.books_start/.test(text), name + ' reads the books start through bkhBooksStartDay, not BKST.data.books_start');
});
console.log('  ok  the Bank side reads the books start in one place');
