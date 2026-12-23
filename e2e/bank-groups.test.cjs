'use strict';
// @type: unit
/**
 * bank-groups.test.cjs - the statement read by group (pure): same words, one group; one-line payees in "Not grouped yet"; total = sum of the lines' own minor amounts; the guess only when every line proposes the same.
 *
 * OWNS      the proof of public/app/bank-groups.js: grouping by the engine's phrase (digits do not split a payee), biggest total first and stable, a lone line never a group of one, the split totals add back to the statement total, the guess is the controller's own or "mixed".
 * HAND FIGURES  SHELL 55.00 + 44.00 + 60.00 = 159.00 (3 lines) · COLES 20.00 + 30.00 = 50.00 (2 lines, one proposes Groceries, one Sundry: mixed) · RENT 1,320.00 alone: all lines 1,529.00 = 159.00 + 50.00 + 1,320.00.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-groups.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
global.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.CBBankRecon = { phrase: (text) => String(text).toUpperCase().replace(/[^A-Z ]+/g, ' ').replace(/\s+/g, ' ').trim() };
const G = require(path.join(__dirname, '..', 'public', 'app', 'bank-groups.js'));
const line = (key, narration, debit, ledger) => ({ key, line: { narration, debit_minor: debit, credit_minor: 0 }, event: ledger ? { class: ledger } : null });
const items = [line('a', 'SHELL COLES EXPRESS 1001', 5500, 'motor'), line('b', 'SHELL COLES EXPRESS 1002', 4400, 'motor'), line('c', 'SHELL COLES EXPRESS 1003', 6000, 'motor'), line('d', 'COLES 77', 2000, 'groceries'), line('e', 'COLES 78', 3000, 'sundry'), line('f', 'RENT PROPERTY', 132000, 'rent')];
const groups = G.bgpGroup(items, 'AUD');
assert.deepStrictEqual(groups.map((one) => one.label), ['SHELL COLES EXPRESS', 'COLES', 'Not grouped yet']);
assert.deepStrictEqual(groups.map((one) => [one.count, one.total_minor]), [[3, 15900], [2, 5000], [1, 132000]]);
assert.strictEqual(groups.reduce((sum, one) => sum + one.total_minor, 0), 152900, 'the groups add back to the statement total'); // sum-ok: a test adding the hand figures
assert.strictEqual(groups[0].guess, 'motor', 'every line proposes the same ledger: that is the guess');
assert.strictEqual(groups[1].guess, null, 'two lines, two ledgers: mixed, no guess');
assert.strictEqual(groups[2].guess, 'rent');
assert.deepStrictEqual(G.bgpGroup([], 'AUD'), []);
const again = G.bgpGroup(items.slice().reverse(), 'AUD');
assert.deepStrictEqual(again.map((one) => one.label), groups.map((one) => one.label), 'the board order does not depend on the order of the lines');
console.log('ok  grouping by words, totals, guess, stable order (5 checks)');
