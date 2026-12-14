/* tests/acc496-bs-year-column.test.cjs: ACC-496 — the Balance sheet leaves out the "A year ago" column when the server read no year-ago sheet (the books start later: every cell a dash).
 * HAND: the real bkBsNoYear (cap-books.js): no `year` block -> the column is hidden; `year.before_books` -> hidden; a year block with figures -> shown (both directions).
 * GUARD: remove the rule and the first two cases fail; always-hide fails the third.  CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
const start = src.indexOf('function bkBsNoYear(');
assert.ok(start > 0, 'bkBsNoYear is in cap-books.js');
const end = src.indexOf('\n}\n', start) + 3;
const ctx = {}; vm.createContext(ctx); vm.runInContext(src.slice(start, end), ctx);
assert.strictEqual(ctx.bkBsNoYear({}).cls, ' bk-noyear', 'no year-ago sheet: column hidden');
assert.strictEqual(ctx.bkBsNoYear({ year: { before_books: true } }).cls, ' bk-noyear', 'a year ago is before the books: column hidden');
assert.ok(/display:none/.test(ctx.bkBsNoYear({}).css), 'the hide rule is carried');
assert.deepStrictEqual(Object.assign({}, ctx.bkBsNoYear({ year: { net_assets_minor: 100 } })), { cls: '', css: '' }, 'a year-ago sheet with figures: column shown');
assert.ok(/class="bk-st' \+ \(change \? '' : ' bk-cols3'\) \+ noYear\.cls/.test(src), 'the Balance sheet table takes the class');
console.log('acc496-bs-year-column ok');
