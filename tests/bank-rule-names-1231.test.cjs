/* tests/bank-rule-names-1231.test.cjs — the names offered while a rule's word is typed (the owner, 31 Dec 2026).
 * HAND  "wes" finds WESTGATE FUEL and "gate" finds it inside the word; its two spellings are one row of 3 + 2 = 5 entries in the books, last to Motor fuel (the newer day), last amount 4210 (the later statement line).
 *   One letter finds nothing; 0, 1, 6 and 40 matches give 0, 1, 6 and 6 rows; Hindi letters and a quote sign are found as written; a name already in the rule is left out.
 * CARD 16-finance/bank-reconciliation-and-bank-rail */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const pub = (...parts) => fs.readFileSync(path.join(__dirname, '..', 'public', ...parts), 'utf8');
/** the module in a page of its own, with the real engine's payee words */
const page = { console };
vm.createContext(page);
vm.runInContext(pub('app', 'cap-bank-rules-suggest.js'), page);
const packs = { console };
packs.window = packs;
vm.createContext(packs);
vm.runInContext(pub('engine', 'tax.js'), packs);
global.CBRegulation = packs.CBRegulation; /* the engine asks for the regulation pack before it loads, as the page does */
const engine = require('../public/engine/bank-recon.js'), au = packs.CBRegulation.resolve({ country: 'AU' });
const phrase = (narration) => engine.phrase(narration, au);
const answer = (narration, account_name, n, last_date) => ({ narration, account_name, n, last_date });
const names = page.bksgNames(
  [answer('EFTPOS WESTGATE FUEL 0234', 'Fuel', 3, '2026-10-01'), answer('westgate fuel 9981', 'Motor fuel', 2, '2026-11-20'), answer('शर्मा स्टोर', 'Purchases', 1, '2026-09-02'), answer('शर्मा स्टोर', 'Purchases', 1, '2026-09-09'), answer("O\"NEILL PLUMBING", 'Repairs', 1, '2026-08-01')],
  [{ date: '2026-12-02', narration: 'WESTGATE FUEL 5521', debit_minor: 3000, credit_minor: 0 }, { date: '2026-12-14', narration: 'EFTPOS WESTGATE FUEL 7788', debit_minor: 4210, credit_minor: 0 }],
  phrase);
const found = (typed, taken) => Array.from(page.bksgFound(names, typed, taken), (row) => row.name);

assert.deepStrictEqual(found('wes'), ['WESTGATE FUEL']);
assert.deepStrictEqual(found('gate'), ['WESTGATE FUEL'], 'inside a word');
const westgate = page.bksgFound(names, 'wes')[0];
assert.deepStrictEqual([westgate.count, westgate.ledger, westgate.amount_minor], [5, 'Motor fuel', 4210], 'two spellings are one row');
assert.deepStrictEqual(found('w'), [], 'one letter offers nothing');
assert.deepStrictEqual(found('zebra'), [], 'no match, no rows');
assert.deepStrictEqual(found('शर्'), ['शर्मा स्टोर'], 'Hindi letters stand as written');
assert.strictEqual(page.bksgFound(names, 'शर्')[0].count, 2);
assert.strictEqual(found('neill').length, 1, 'a name with a quote sign');
assert.deepStrictEqual(found('wes', ['Westgate Fuel']), [], 'a name already in the rule is left out, any case');

const many = (count) => page.bksgFound(page.bksgNames(Array.from({ length: count }, (_, at) => answer('CAFE ' + String.fromCharCode(65 + Math.floor(at / 26), 65 + (at % 26)) + 'X', 'Meals', at + 1, '2026-01-01')), [], phrase), 'cafe');
assert.deepStrictEqual([many(0).length, many(1).length, many(6).length, many(40).length], [0, 1, 6, 6]);
assert.strictEqual(many(40)[0].count, 40, 'the most lines first');

const rules = [{ id: 'r1', words: ['westgate'] }, { id: 'r2', on: false, words: ['fuel'] }];
assert.strictEqual(page.bksgHolder('WESTGATE FUEL', rules, null).id, 'r1');
assert.strictEqual(page.bksgHolder('WESTGATE FUEL', rules, 'r1'), null, 'the rule being written is not another rule; a switched-off one takes nothing');
console.log('  ok   names offered while a rule word is typed');
