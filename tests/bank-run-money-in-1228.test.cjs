'use strict';
// @type: unit
/**
 * bank-run-money-in-1228.test.cjs - money in keeps its own figure in a run's words (28 Dec 2026: an accepted transfer of 1,100.00 in was said as 0.00).
 * OWNS      the run's one sum keeps money in and money out apart: never 0.00 for money that moved, never a net; money out alone reads as before.
 * HAND FIGURES  money in 1,100.00 and 220.00 = 1,320.00; money out 55.00; tax 5.00.
 * CALLED BY node tests/bank-run-money-in-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
globalThis.CBMoney = require(pub('engine/money.js'));
globalThis.bkCur = () => 'AUD';
globalThis.bkMoney = (minor) => 'A$' + (minor / 100).toFixed(2);
globalThis.tx = (text) => text;
globalThis.txf = (text, params) => String(text).replace(/\{(\w+)\}/g, (all, name) => (params && params[name] != null ? params[name] : all));
globalThis.txn = (one, many, count, params) => globalThis.txf(count === 1 ? one : many, Object.assign({ count }, params));
const B = require(pub('app/bank-bulk.js'));
const line = (debit, credit, tax) => ({ line: { debit_minor: debit, credit_minor: credit }, tax: tax ? { tax_minor: tax } : null });
assert.deepStrictEqual(B.bulkSums([line(0, 110000), line(0, 22000)]), { total: 0, tax: 0, in: 132000 });
assert.deepStrictEqual(B.bulkSums([line(5500, 0, 500), line(0, 110000)]), { total: 5500, tax: 500, in: 110000 });
assert.deepStrictEqual(B.bulkSums([line(5500, 0, 500)]), { total: 5500, tax: 500 });
const words = (total, moneyIn) => B.bulkSummaryWords({ count: 1, account: '', total, in: moneyIn, tax: 0, first: '', last: '', left: 0, held: 0 });
assert.strictEqual(words(0, 110000), '1 entry added · money in A$1100.00');
assert.strictEqual(words(5500, 110000), '1 entry added · money in A$1100.00 · money out A$55.00');
assert.strictEqual(words(5500, 0), '1 entry added · A$55.00');
assert.strictEqual(B.bulkStripWords({ done: 1, total: 2, so_far: 0, so_far_in: 110000 }), 'Adding 1 of 2 · money in A$1100.00 so far');
console.log('ok  money in and money out keep their own figures in a run');
