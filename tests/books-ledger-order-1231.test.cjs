/**
 * books-ledger-order-1231.test.cjs - the order and the names of one ledger's lines (public/app/books-ledgers-views.js).
 * ID        BKS048
 * HAND FIGURES  made up: three lines of 90.00 (debit), 20.00 (credit) and 100.00 (debit). By amount: 20, 90, 100 (as numbers, not as words), and the lines given stay as they came.
 * CARD      14-accounting/books
 * OWNER     cb-reports
 * RISK      money (display: a line read against another line's name or place)
 */
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

const box = { tx: (words) => words, txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]), dayBookBankWords: (words) => words || '', bkEntryHeadWord: () => 'Entry' };
box.window = box;
vm.createContext(box);
const file = path.join(__dirname, '..', 'public', 'app', 'books-ledgers-views.js');
vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
const views = box.CBLedgersViews;
const lines = [{ entry_id: 'a', date: '2026-12-03', dr_minor: 9000, party_name: 'Zed' }, { entry_id: 'b', date: '2026-12-01', cr_minor: 2000, what: 'Fuel' }, { entry_id: 'c', date: '2026-12-02', dr_minor: 10000, reverses_entry_id: 'a' }];
const order = (by, dir) => Array.from(views.ordered(lines, { by, dir }), (line) => line.entry_id);
let pass = 0;
const t = (name, work) => { try { work(); pass++; console.log('  ok  ' + name); } catch (error) { process.exitCode = 1; console.log('  FAIL ' + name); } };

t('by date and by amount, both ways; the amount is the filled side, compared as a number; the held lines are not moved', () => {
  assert.deepStrictEqual([order('date', 1), order('amount', 1), order('amount', -1)], [['b', 'c', 'a'], ['b', 'a', 'c'], ['c', 'a', 'b']]);
  assert.deepStrictEqual(lines.map((line) => line.entry_id), ['a', 'b', 'c']);
});
t('a reversal is named after the line it undoes; a line with no party takes its words, else its other ledger, else its kind', () => {
  assert.strictEqual(views.name(lines[2], lines), 'Zed, reversal');
  assert.deepStrictEqual([views.name(lines[1]), views.name({ no_narration: true, other: { name: 'Sales' } }), views.name({ no_narration: true })], ['Fuel', 'Sales', 'Entry']);
  assert.strictEqual(views.other({ other: { code: null, count: 3 } }), 'Split (3)');
});
console.log(pass + ' passed');
