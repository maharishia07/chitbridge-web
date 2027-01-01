'use strict';
/**
 * tests/acc-667-closed-since.test.cjs — ACC-667 and ACC-666: the closed card says what was posted after the close and what of the figure is the period before; Close again only for an open amendment.
 */
// @guard
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = {
  tx: (words) => words,
  txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]),
  esc: (words) => String(words),
  bkDate: (day) => day,
  peMoney: (minor) => 'A$' + (minor / 100).toFixed(2),
  peTaxWord: () => 'GST',
  peBtn: (testid, label) => '<button data-testid="' + testid + '">' + label + '</button>'
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-period-close.js'), 'utf8'), sandbox);
sandbox.peTaxWord = () => 'GST';

const card = (state) => sandbox.peReturnClosedCard({ currency: 'AUD', period: { label: 'Jul-Sep 2026' }, closed_state: Object.assign({ closed: true, paid_minor: 0, still_to_pay_minor: 82000 }, state) });
const quiet = card({});
assert.ok(!/Changed since|unpaid from|Close again/.test(quiet), quiet);
const late = card({ changed_since: { entries_n: 1, tax_moved_minor: 10000 }, close_again: true });
assert.ok(late.includes('Changed since you closed it: A$100.00 more GST') && late.includes('Close again'), late);
assert.ok(card({ changed_since: { entries_n: 1, tax_moved_minor: -4000 } }).includes('A$40.00 less GST'));
assert.ok(!card({ changed_since: { entries_n: 1, tax_moved_minor: -4000 } }).includes('Close again'), 'no month open: said, no button');
assert.ok(card({ earlier_unpaid: { minor: 6000, to_label: 'July 2026' } }).includes('A$60.00 is still unpaid from July 2026 or before'));
console.log('acc-667-closed-since: ok');
