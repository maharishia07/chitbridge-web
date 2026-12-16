'use strict';
// @type: unit
/**
 * bank-own-ledgers-row40.test.cjs - bank flow row 40 (16 Dec 2026, walk rows 40 to 43): the account list a Bank line is answered from holds the shop's OWN expense and income ledgers (moved in or added), not only the pack's classes.
 *
 * OWNS      the proof that (1) the chart the painter offers lists the pack's classes AND the shop's own ledgers of the right side (a cost ledger under money out, an income ledger under money in), the value of an own ledger being its code,
 *           (2) each own ledger carries the name of the group it sits under (so the list can show "Your ledgers · Running costs"), (3) a shop with no own ledger gets exactly the pack's classes as before, (4) a bank-group ledger (no kind) is never offered as a cost, (5) none is offered while the adopted engine cannot list them.
 * HAND FIGURES  none (a list, no money). Made-up shop: pack classes bank_charges and sundry_income; own ledgers 6350 Fuel and oils (expense, group Running costs), 4350 Community grants (income, group Other income), 1530 Savings (bank).
 * CALLED BY ci.yml (the unit checks): node e2e/bank-own-ledgers-row40.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
globalThis.esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
globalThis.CBBankPreview = { looksLike: () => '', sentenceOf: () => '', dateText: (d) => d, NEEDS_WORDS: {}, STATE_WORDS: {}, asWritten: () => '' };
const NEW_ENGINE = (o) => ({ items: [{ id: 'expense', accounts: ((o && o.own_accounts) || []).filter((a) => a.kind === 'expense').map((a) => ({ code: a.code })) }] }); /* what bank-entry v1.154 does with an own cost ledger */
globalThis.CBBankEntry = { whatIsThis: NEW_ENGINE, taxKinds: () => [{ id: 'taxable', name: 'Taxable', rate: 10 }] };
globalThis.CBRegulation = { resolve: () => ({ expense_classes: [{ role: 'bank_charges', name: 'Bank charges' }], income_classes: [{ role: 'sundry_income', name: 'Sundry income' }] }) };
require(pub('app/bank-preview-ui-parts.js'));
const UI = require(pub('app/bank-preview-ui.js'));
const host = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], innerHTML: '' };
const OWN = [
  { code: '1530', name: 'Savings' },
  { code: '6350', name: 'Fuel and oils', kind: 'expense', group_name: 'Running costs' },
  { code: '4350', name: 'Community grants', kind: 'income', group_name: 'Other income' }
];
function mountWith(own) {
  return UI.mount({ host, controller: () => ({ view: () => ({ items: [], results: {} }) }), country: 'AU', currency: 'AUD', accountName: () => '', amountText: String, ownAccounts: () => own, only: () => '' });
}
const withOwn = mountWith(OWN).chartOf();
assert.deepStrictEqual(withOwn.expense.map((one) => one.role), ['bank_charges', '6350'], 'the cost list: the pack class, then the shop\'s own cost ledger by its code');
assert.deepStrictEqual(withOwn.income.map((one) => one.role), ['sundry_income', '4350']);
ok('the chart offers the pack classes and the shop\'s own ledgers of the right side, valued by code');
assert.strictEqual(withOwn.expense[1].group, 'Running costs');
assert.strictEqual(withOwn.income[1].group, 'Other income');
assert.strictEqual(withOwn.expense[0].group, undefined, 'a pack class names no group: it stays in the flat list');
ok('each own ledger names the group it sits under');
const plain = mountWith([{ code: '1530', name: 'Savings' }]).chartOf();
assert.deepStrictEqual(plain.expense.map((one) => one.role), ['bank_charges']);
assert.deepStrictEqual(plain.income.map((one) => one.role), ['sundry_income']);
ok('a shop with no own cost or income ledger gets the pack classes exactly as before, and a bank ledger is never a cost');
globalThis.CBBankEntry.whatIsThis = () => ({ items: [{ id: 'expense', accounts: [] }] }); /* an engine not yet adopted: it would refuse the answer */
const older = mountWith(OWN).chartOf();
assert.deepStrictEqual(older.expense.map((one) => one.role), ['bank_charges']);
ok('an engine that cannot list an own ledger is offered none (a posted answer would be refused)');
console.log(ran + ' checks passed');
