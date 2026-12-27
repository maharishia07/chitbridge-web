/* bank-flow-rest.test.cjs - step 2 with no line left to tick says what is true, never "in your books" for lines that are not (walk 27 Dec).
 * HAND  6 lines, 1 in the books, 5 before the start: "5 lines are from before your books start", with the opening door, and never "Every line" · all 6 in the books, nothing apart: "Every line"
 *       · all in the books, 45.00 unexplained: "45.00 is not explained" · all in, 150.00 apart by items not at the bank: said so · nothing read: "not read yet" · no figure: "not known".
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert');
const fill = (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]);
Object.assign(global, { tx: (words) => words, txf: fill, txn: (one, many, count, values) => fill(count === 1 ? one : many, Object.assign({ count }, values)) });
const { bflRest } = require('../public/app/bank-flow-pick.js');
const facts = (over) => Object.assign({ total: 6, inBooks: 6, waiting: 0, opening: 0, start: '27 Dec 2026', apart: 0, left: 0, money: (minor) => (minor / 100).toFixed(2) }, over);
test('5 lines before the books start: said, with the opening door, never "in your books"', () => {
  const rest = bflRest(facts({ inBooks: 1, opening: 5, apart: 4500, left: 4500 }));
  assert.strictEqual(rest.words, '5 lines are from before your books start (27 Dec 2026).');
  assert.strictEqual(rest.door, 'opening');
});
test('all in the books and nothing apart', () => {
  assert.strictEqual(bflRest(facts({})).words, 'Every line of this month is in your books.');
});
test('all in the books, 45.00 not explained, either sign', () => {
  for (const left of [4500, -4500]) assert.strictEqual(bflRest(facts({ apart: left, left })).words, 'No line is left to answer, but 45.00 is not explained.');
});
test('apart only by items not yet at the bank', () => {
  assert.match(bflRest(facts({ apart: 15000, left: 0 })).words, /The 150\.00 apart is items not yet at the bank/);
});
test('lines waiting for the owner and lines not in the books are counted', () => {
  assert.strictEqual(bflRest(facts({ inBooks: 3, waiting: 2 })).words, '2 lines wait for the owner. 1 line is not in your books.');
});
test('nothing read, and no figure', () => {
  assert.strictEqual(bflRest(facts({ total: 0, inBooks: 0 })).words, 'The lines of this month are not read yet.');
  assert.match(bflRest(facts({ apart: null, left: null })).words, /difference is not known/);
});
