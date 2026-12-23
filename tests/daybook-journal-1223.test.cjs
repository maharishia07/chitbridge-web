'use strict';
/* tests/daybook-journal-1223.test.cjs — the Day book's Journal view (23 Dec 2026, BKS002): one row per account line, debit lines first, credit lines set in, the entry's reason under it.
 * HAND-COMPUTED  entry CN/000001: Dr 1510 Business savings account 2,000.00 · Cr 1500 Business bank account 2,000.00 → 2 rows, the debit row first (dated, numbered), the credit row second and set in (dbj-cr), then the reason line
 *   entry MJ/000001 listed credit-first by the api: Cr 1500 110.00, Dr 6070 100.00, Dr 2210 10.00 → still debit rows first: 6070, 2210, then 1500; 3 rows + 1 reason line.
 * GUARD: draw a credit line before a debit line, or two rows for one line, or drop the reason, and this fails.   CARD 14-accounting/books */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-daybook-view.js'), 'utf8');
const ctx = {
  console, window: undefined, esc: (text) => String(text), escJs: String, tx: (text) => text, bkDate: String, bkMoney: (minor) => 'A$' + (minor / 100).toFixed(2),
  bkDvGist: () => [], dayBookRowWords: (entry) => entry.reason_words || '', bkDvParty: () => '', localStorage: { getItem: () => null, setItem() {} }, CBList: { isPhone: () => false }
};
ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
const entries = [
  { entry_no: 'CN/000001', posting_date: '2026-11-20', reason_words: 'Moved between your own accounts', lines: [{ code: '1500', name: 'Business bank account', dr_minor: 0, cr_minor: 200000 }, { code: '1510', name: 'Business savings account', dr_minor: 200000, cr_minor: 0 }] },
  { entry_no: 'MJ/000001', posting_date: '2026-10-06', reason_words: 'Printing', lines: [{ code: '1500', name: 'Business bank account', dr_minor: 0, cr_minor: 11000 }, { code: '6070', name: 'Printing and stationery', dr_minor: 10000, cr_minor: 0 }, { code: '2210', name: 'GST paid', dr_minor: 1000, cr_minor: 0 }] }
];
const html = ctx.CBDayView.journalHTML(entries, 'AUD');
const rows = html.split('<tr').filter((row) => /dbj-line/.test(row)), why = html.split('<tr').filter((row) => /dbj-why/.test(row));
assert.strictEqual(rows.length, 5, 'one row per account line: 2 + 3');
assert.strictEqual(why.length, 2, 'the reason under each entry');
const order = (row) => (/<span class="mono">(\d+)</.exec(row) || [])[1];
assert.deepStrictEqual(rows.map(order), ['1510', '1500', '6070', '2210', '1500'], 'debit lines first inside each entry');
assert.ok(/dbj-first/.test(rows[0]) && /CN\/000001/.test(rows[0]) && !/CN\/000001/.test(rows[1]), 'the first line carries the date and the entry number, the next none');
assert.ok(/dbj-cr/.test(rows[1]) && !/dbj-cr/.test(rows[0]), 'a credit line is set in, a debit line is not');
assert.ok(/A\$2000\.00/.test(rows[0]) && /A\$2000\.00/.test(rows[1]), 'each line carries its own amount on its own side');
console.log('daybook-journal-1223: ok');
