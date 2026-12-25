/* tests/daybook-counted-as.test.cjs - ACC-525: what a Day book entry is COUNTED AS is the ledger the money was for, and every view reads the one helper.
 * HAND (lines as engines posting.js writes them): purchase Dr Purchases 100.00 + Dr GST 10.00, Cr Suppliers 110.00 -> "Counted as Purchases A$100.00 Dr" ·
 *   sale return Dr Sales returns 20.00 + Dr GST 2.00, Cr Cash 22.00 -> Sales returns Dr · expense Dr Stationery 30.00 + Dr GST 3.00, Cr Bank 33.00 -> Stationery Dr ·
 *   payment Dr Suppliers, Cr Bank -> Suppliers Dr · purchase return Dr Suppliers, Cr Purchase returns + Cr GST -> Purchase returns Cr · sale Cr Sales, Cr GST, Dr Debtors -> Sales Cr.
 * GUARD: no view names an entry from the first merged line of its own; each fails when the source line is undone.
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public/app', file), 'utf8').replace(/\r\n/g, '\n');
const ctx = { tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), ui: { words: (english) => english, escape: (text) => text, style() {} }, CBLocale: { number: () => '1' } };
ctx.CBMoney = require('../public/engine/money.js');
vm.createContext(ctx);
['ui-field.js', 'ui-money.js'].forEach((name) => vm.runInContext(read(name) + (name === 'ui-money.js' ? '\nthis.CBUiMoney = CBUiMoney;' : ''), ctx));
vm.runInContext(read('day-book-kind.js') + '\n;globalThis.C = dayBookCountedAs; globalThis.W = dayBookRowParts;', ctx);
const money = (m) => 'A$' + (m / 100).toFixed(2);
const dr = (code, name, minor) => ({ code, name, currency: 'AUD', dr_minor: minor, cr_minor: 0 });
const cr = (code, name, minor) => ({ code, name, currency: 'AUD', dr_minor: 0, cr_minor: minor });
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
const says = (event_type, lines, words, more) => assert.strictEqual(ctx.C(Object.assign({ event_type, lines }, more), money), words);
ok('purchase: the purchases, not the supplier', () => says('purchase_bill', [dr('5000', 'Purchases', 10000), dr('2205', 'GST paid', 1000), cr('2100', 'Suppliers', 11000)], 'Counted as Purchases A$100.00 Dr'));
ok('sale return: the returns, not the cash', () => says('credit_note', [dr('4090', 'Sales returns', 2000), dr('2200', 'GST', 200), cr('1000', 'Cash on hand', 2200)], 'Counted as Sales returns A$20.00 Dr'));
ok('expense: the expense, not the bank', () => says('expense', [dr('6100', 'Stationery', 3000), dr('2205', 'GST paid', 300), cr('1500', 'Bank', 3300)], 'Counted as Stationery A$30.00 Dr'));
ok('payment made: the supplier', () => says('payment_made', [dr('2100', 'Suppliers', 500), cr('1500', 'Bank', 500)], 'Counted as Suppliers A$5.00 Dr'));
ok('purchase return: the returns', () => says('purchase_return', [dr('2100', 'Suppliers', 1100), cr('5090', 'Purchase returns', 1000), cr('2205', 'GST paid', 100)], 'Counted as Purchase returns A$10.00 Cr'));
ok('sale and debit note: the sales', () => {
  says('sale_invoice', [cr('4000', 'Sales', 30000), cr('2200', 'GST', 3000), dr('1100', 'Debtors', 33000)], 'Counted as Sales A$300.00 Cr');
  says('debit_note', [dr('1100', 'Debtors', 110), cr('4000', 'Sales', 100), cr('2200', 'GST', 10)], 'Counted as Sales A$1.00 Cr');
});
ok('a tax payment says the tax, not the bank', () => says('tax_payment', [dr('2200', 'GST', 500), cr('1500', 'Bank', 500)], 'Counted as Tax A$5.00 Dr'));
ok('a pay run says the wages, not the tax withheld', () => says('pay_run', [dr('6200', 'Wages', 300000), cr('2300', 'PAYG withholding payable', 50000), cr('1500', 'Bank', 250000)], 'Counted as Wages A$3000.00 Dr'));
ok('a loan repayment says the loan', () => says('loan_repaid', [dr('2500', 'Loan', 40000), dr('6300', 'Interest', 1000), cr('1500', 'Bank', 41000)], 'Counted as Loan A$400.00 Dr'));
ok('depreciation says the expense', () => says('depreciation', [dr('6400', 'Depreciation', 2500), cr('1690', 'Accumulated depreciation', 2500)], 'Counted as Depreciation A$25.00 Dr'));
ok('a write-off says the bad debt, not the customers', () => says('write_off', [dr('6500', 'Bad debts', 700), cr('1100', 'Debtors', 700)], 'Counted as Bad debts A$7.00 Dr'));
ok('a tax-only entry still says the tax; no lines says nothing', () => {
  says('payment_made', [dr('2200', 'GST', 500), cr('1500', 'Bank', 500)], 'Counted as Tax A$5.00 Dr');
  assert.strictEqual(ctx.C({}, money), '');
});
ok('a reversal keeps the first merged line, as before', () => says('reversal', [cr('6100', 'Stationery', 3000), dr('1500', 'Bank', 3000)], 'Counted as Stationery A$30.00 Cr', { reverses_entry_id: 'e1' }));
ok('a bank-statement row with no party reads the same answer, in either line order', () => {
  const entry = { event_type: 'expense', narration: 'Bank statement 2026-10-02: RENT', lines: [{ code: '1500', role: 'bank', name: 'Bank', currency: 'AUD', cr_minor: 100 }, { code: '6000', account_name: 'Rent', currency: 'AUD', dr_minor: 100 }] };
  assert.strictEqual(ctx.W(entry).party, 'Rent');
  entry.lines.reverse();
  assert.strictEqual(ctx.W(entry).party, 'Rent');
});
ok('one helper: no view names an entry from the first merged line itself', () => {
  const view = read('cap-daybook-view.js');
  assert.ok(/root\.dayBookCountedPart\(entry/.test(view), 'the Day book views read dayBookCountedPart');
  assert.ok(!/bkDvGist\([^)]*\)\[0\]|parts\[0\]/.test(view), 'cap-daybook-view.js picks a first line of its own');
  assert.ok(/root\.dayBookCountedAs\(entry/.test(read('books-grant-list.js')), 'the firm card reads the same sentence');
});
console.log(n + ' passed');
