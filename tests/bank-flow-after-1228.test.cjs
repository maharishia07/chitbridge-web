'use strict';
// @type: unit
/**
 * bank-flow-after-1228.test.cjs - before Accept the step says the books with the ticked lines in them and what is left to explain (28 Dec 2026).
 * OWNS      (1) the two figures come from the statement the head already reads (engine figures), nothing is totalled again; (2) nothing left says so in words;
 *           (3) no worked statement, no words.
 * CALLED BY node tests/bank-flow-after-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
globalThis.window = { addEventListener() {} };
globalThis.txf = (text, params) => String(text).replace(/\{(\w+)\}/g, (all, name) => (params && params[name] != null ? params[name] : all));
globalThis.tx = (text) => text;
globalThis.bkstE = (text) => String(text);
globalThis.bkbFig = (minor) => 'A$' + (minor / 100).toFixed(2);
const file = path.join(__dirname, '..', 'public', 'app', 'bank-flow-pick.js');
vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
const after = vm.runInThisContext('bflAfter'), words = vm.runInThisContext('bflAfterHtml');

/* books 1000.00; the statement holds 300.00 in and 500.00 out that the books do not; bank 790.00, so 10.00 is unexplained */
const worked = { ok: true, book_balance_minor: 100000, difference_minor: -1000, totals: { bank_credits_not_in_books_minor: 30000, bank_debits_not_in_books_minor: 50000 } };

assert.deepStrictEqual(after(worked, { in: 0, out: 20000 }), { books: 80000, left: -1000 - 20000 + 20000 });
assert.deepStrictEqual(after(worked, { in: 30000, out: 50000 }), { books: 80000, left: -1000 });
console.log('ok  books with the ticked lines; what is left is the unexplained figure and the lines still out');

assert.ok(words({ books: 80000, left: 0 }).includes('Books after this A$800.00 · Left to explain: nothing'));
assert.ok(words({ books: -500, left: -1000 }).includes('Books after this A$5.00 overdrawn · Left to explain A$10.00'));
console.log('ok  the words, with nothing left and with books overdrawn');

/* by hand: books 50.00 overdrawn; 20.00 in and 70.00 out, both ticked, bank 100.00 overdrawn and nothing unexplained. After: -50 + 20 - 70 = 100.00 overdrawn, nothing left */
const short = { ok: true, book_balance_minor: -5000, difference_minor: 0, totals: { bank_credits_not_in_books_minor: 2000, bank_debits_not_in_books_minor: 7000 } };
const sums = vm.runInThisContext('bflPickSums')([{ item: { line: { credit_minor: 2000 } } }, { item: { line: { debit_minor: 7000 } } }]);
assert.deepStrictEqual(after(short, sums), { books: -10000, left: 0 });
assert.ok(words(after(short, sums)).includes('Books after this A$100.00 overdrawn · Left to explain: nothing'));
console.log('ok  an overdrawn account with one line in and one out');

assert.strictEqual(after(null, { in: 0, out: 1 }), null);
assert.strictEqual(after({ ok: false }, { in: 0, out: 1 }), null);
assert.strictEqual(words(null), '');
console.log('ok  no worked statement, nothing is said');
