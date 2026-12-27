/* bank-flow-find.test.cjs - step 2's Find box: words of the bank transaction or an amount (walk 27 Dec, the auditor: same payer, all at once, one account).
 * HAND  "corner pantry" finds CORNER PANTRY 88.00 and 203.55 and not MURRAY RENT · "203.55" finds that one line · "88" finds the 88.00 · nothing typed finds all.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert');
const { bflMatches } = require('../public/app/bank-flow-pick.js');
const rows = [['EFTPOS CORNER PANTRY', 8800, 0], ['CORNER PANTRY 0412', 0, 20355], ['MURRAY RENT', 0, 110000]].map(([narration, credit_minor, debit_minor]) => ({ item: { line: { narration, credit_minor, debit_minor } } }));
const plain = (minor) => (minor / 100).toFixed(2);
const found = (words) => rows.filter((row) => bflMatches(row, words, plain)).length;
test('words of the bank transaction, any case', () => assert.strictEqual(found('corner pantry'), 2));
test('an amount, with or without cents and commas', () => {
  assert.strictEqual(found('203.55'), 1);
  assert.strictEqual(found('88'), 1);
  assert.strictEqual(found('1,100.00'), 1);
});
test('nothing typed shows all; a word no line carries shows none', () => {
  assert.strictEqual(found('  '), 3);
  assert.strictEqual(found('bunnings'), 0);
});
