'use strict';
// @type: unit
/**
 * bank-rule-count-1228.test.cjs - while a rule is written the form says how many waiting lines it would take, and the near miss (28 Dec 2026).
 * OWNS      (1) the engine's own matcher answers (the one the server posts by); (2) only lines of the rule's side; (3) "description fits, amount does not" only with words and an amount, under "all".
 * CALLED BY node tests/bank-rule-count-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
globalThis.CBBankReconMatch = require('../public/engine/bank-recon-match.js');
const file = path.join(__dirname, '..', 'public', 'app', 'cap-bank-written-rules.js');
vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
const would = vm.runInThisContext('bkwWouldMatch');

const out = (narration, minor) => ({ narration, date: '2027-01-05', debit_minor: minor, credit_minor: 0 });
const lines = [out('CITY POWER 1', 4000), out('CITY POWER 2', 6000), out('CITY POWER 3', 90000), out('WATER', 4000), { narration: 'CITY POWER REFUND', date: '2027-01-06', debit_minor: 0, credit_minor: 4000 }];
const words = [{ field: 'description', op: 'has', value: 'city power' }];

assert.deepStrictEqual(would({ match: 'all', text: words, amount_to: 10000 }, true, lines, '090'), { hits: 2, minor: 10000, near: 1 });
console.log('ok  two would match with their total; one fits by its words and not by its amount');

assert.deepStrictEqual(would({ match: 'all', text: words }, true, lines, '090'), { hits: 3, minor: 100000, near: 0 });
assert.deepStrictEqual(would({ match: 'all', text: words, amount_to: 10000 }, false, lines, '090'), { hits: 1, minor: 4000, near: 0 });
console.log('ok  no amount, no near miss; money in counts money in');

assert.strictEqual(would({ match: 'any', text: words, amount_to: 5000 }, true, lines, '090').near, 0);
assert.strictEqual(would({ match: 'all', text: [], amount_to: 5000 }, true, lines, '090').near, 0);
console.log('ok  under "any", or with no words, nothing is called a near miss');

/* the words: a form with no condition filled says nothing, though lines are waiting */
globalThis.bulkSheet = () => ({ ctl: {} });
globalThis.bghGroups = () => ({ sure: [], likely: [], needs: [{ items: lines.map((line) => ({ line })) }] });
globalThis.BANK_PAGE = { stmtAcct: '090' };
globalThis.bkCur = () => 'AUD';
globalThis.bkMoney = (minor) => 'A$' + (minor / 100).toFixed(2);
globalThis.txn = (one, many, count, params) => String(count === 1 ? one : many).replace('{count}', count).replace('{sum}', params.sum);
const said = vm.runInThisContext('bkwCountWords');
assert.strictEqual(said({ when: { match: 'all', text: [] } }, true), '');
assert.strictEqual(said({ why: 'x' }, true), '');
assert.strictEqual(said({ when: { match: 'all', text: words, amount_to: null } }, true), '', 'a figure that is not a number yet');
assert.strictEqual(said({ when: { match: 'all', text: words, amount_to: 10000 } }, true), '2 waiting lines would match, A$100.00 · 1 line: description fits, amount does not: please look');
console.log('ok  nothing filled, nothing said');
