'use strict';
/* tests/daybook-journal-1223.test.cjs — the Day book's Journal view (23 Dec 2026, BKS002): one row per account line (CBList rows), debit lines first, credit lines set in, the entry's reason on its first row.
 * HAND-COMPUTED  entry CN/000001: Dr 1510 Business savings account 2,000.00 · Cr 1500 Business bank account 2,000.00 → 2 rows, the debit row first (first=true: dated, numbered), the credit row second and set in
 *   entry MJ/000001 listed credit-first by the api: Cr 1500 110.00, Dr 6070 100.00, Dr 2210 10.00 → still debit rows first: 6070, 2210, then 1500; 3 rows.
 * GUARD: draw a credit line before a debit line, or two rows for one line, or lose the first-row marks, and this fails.   CARD 14-accounting/books */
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
const rows = ctx.CBDayView.journalRows(entries);
assert.strictEqual(rows.length, 5, 'one row per account line: 2 + 3');
assert.deepStrictEqual(Array.from(rows.map((row) => row.line.code)), ['1510', '1500', '6070', '2210', '1500'], 'debit lines first inside each entry');
assert.deepStrictEqual(Array.from(rows.map((row) => row.first)), [true, false, true, false, false], 'the first line of an entry carries the date, number and reason');
assert.deepStrictEqual(Array.from(rows.map((row) => row.credit)), [false, true, false, false, true], 'a credit line is set in, a debit line is not');
assert.ok(rows.every((row) => (row.credit ? Number(row.line.dr_minor) === 0 : Number(row.line.dr_minor) > 0)), 'a debit is never drawn as a credit');
console.log('daybook-journal-1223: ok');
