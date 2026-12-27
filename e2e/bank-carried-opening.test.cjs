/* bank-carried-opening.test.cjs - FIN-261: when items carried from earlier statements explain the opening difference to the minor unit, neither asker asks; any remainder still asks and is named.
 * HAND  150.00 carried, difference 150.00: no question · 150.00 carried, difference 170.00: asks, 20.00 · nothing carried, difference 150.00: asks as before · carried +150.00, difference -150.00: asks, 300.00.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-brs.js'), 'utf8');
/** the page's file with the few names these three functions read */
function page(carried, stated, books) {
  const box = {
    BANK_PAGE: { from: '2026-10-01', brs: { ok: true, issued_not_presented: carried, deposited_not_credited: [] } },
    bankStatedOpening: () => ({ minor: stated }),
    bankBooksOpening: () => books,
    bkbFig: (minor) => (minor / 100).toFixed(2),
    txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]),
    txn: (one) => one,
    tx: (words) => words
  };
  vm.createContext(box);
  vm.runInContext(SOURCE + '\n;this.out = { explains: bankSoExplainsOpening, words: bankSoRemainderWords };', box);
  return box.out;
}
const CHEQUE = [{ date: '2026-09-01', amount_minor: 15000 }];
test('150.00 carried and difference 150.00: no question', () => {
  const it = page(CHEQUE, 115000, 100000);
  assert.strictEqual(it.explains(15000), true);
  assert.strictEqual(it.words(), '');
});
test('150.00 carried, difference 170.00: asks, the 20.00 named', () => {
  const it = page(CHEQUE, 117000, 100000);
  assert.strictEqual(it.explains(17000), false);
  assert.match(it.words(), /come to 150\.00; 20\.00 is not explained/);
});
test('nothing carried, difference 150.00: asks as before, no added words', () => {
  const it = page([], 115000, 100000);
  assert.strictEqual(it.explains(15000), false);
  assert.strictEqual(it.words(), '');
});
test('an item of this statement is not carried', () => {
  assert.strictEqual(page([{ date: '2026-10-02', amount_minor: 15000 }], 115000, 100000).explains(15000), false);
});
test('carried +150.00 against difference -150.00: asks', () => {
  const it = page(CHEQUE, 85000, 100000);
  assert.strictEqual(it.explains(-15000), false);
  assert.match(it.words(), /300\.00 is not explained/);
});
