// @guard
/* tests/pay-list-page.test.cjs — the Payables page's words and its two money rules (public/app/place-paylist.js). Pure: the file is loaded into a bare context, no browser.
 * Hand case: Quartzline 30,000.00 due 05 Jan 27, in the books today 5,500.00, after it minus 24,500.00.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const fill = (words, values) => String(words).replace(/\{(\w+)\}/g, (all, key) => String(values[key]));
const added = [];
const root = {
  tx: (words) => words,
  txf: fill,
  txn: (one, many, count, values) => fill(count === 1 ? one : many, values),
  esc: (words) => String(words == null ? '' : words),
  bkMoney: (minor) => 'A$' + (minor / 100).toFixed(2),
  bkLgDash: () => '—',
  shopDay: (day, form) => day + ' ' + form,
  CBPlaces: { add: (word, paint) => added.push([word, typeof paint]), paidHiddenWords: () => 'Amounts paid to suppliers are hidden for you', leftAfterWords: () => 'Left after it: cheques written and the bills above taken off; money coming in, tax and pay not counted.' } /* app/books-places.js holds the words */
};
root.window = root;
vm.createContext(root);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'place-paylist.js'), 'utf8'), root);
const page = root.CBPayList;
let checks = 0;
const ok = (name) => console.log('  ok  ' + ++checks + ' ' + name);
const plain = (value) => JSON.parse(JSON.stringify(value));

assert.deepStrictEqual(plain(added), [['paylist', 'function']]);
ok('the file hands its painter to the switch table under the word paylist');

const bill = { kind: 'bill', ref: 'Q', party_id: 'P', name: 'Quartzline', bill_no: 'QW-501', due_date: '2027-01-05', amount_minor: 3000000, after_minor: -2450000, tile: 'month' };
const list = (more) => Object.assign({ bank_minor: 550000, rows: [bill], held: [], tiles: { late: { count: 0, minor: 0 }, week: { count: 0, minor: 0 }, month: { count: 1, minor: 3000000 }, later: { count: 0, minor: 0 } } }, more);
const keys = (reply) => plain(page.columns(reply, 'AUD').map((column) => column.key));

assert.deepStrictEqual(keys(list({ cheques_counted: true })), ['name', 'bill_no', 'due_date', 'amount_minor', 'after_minor', 'note', 'act']);
assert.strictEqual(page.shownRows(list({ cheques_counted: true }))[0].after_minor, -2450000);
assert.strictEqual(page.noteWords(page.shownRows(list({ cheques_counted: true }))[0]), 'More than the books hold');
ok('cheques counted by the server: after it minus 24,500.00 is drawn and said');

assert.deepStrictEqual(keys(list()), ['name', 'bill_no', 'due_date', 'amount_minor', 'note', 'act']);
assert.strictEqual(page.shownRows(list())[0].after_minor, null);
assert.strictEqual(page.noteWords(page.shownRows(list())[0]), '');
assert.ok(/not shown yet: cheques already written are not counted/.test(page.headWords(list(), 'AUD')));
ok('cheques not counted: no after column, no note from it, and the head says why');

assert.ok(/^Money today A\$6200\.00\./.test(page.headWords(list({ money_minor: 620000, cheques_counted: true }), 'AUD')));
assert.ok(/^Money today A\$5500\.00\./.test(page.headWords(list(), 'AUD')));
ok('the head says "Money today" with the server\'s bank and drawer figure; an older answer\'s one figure still reads');

assert.strictEqual(page.noBillsWords({ cost_hidden: true, pay_list: list() }), 'Amounts paid to suppliers are hidden for you');
assert.strictEqual(page.noBillsWords({}), 'The bill by bill list is not shown here');
assert.strictEqual(page.noBillsWords({ pay_list: list() }), '');
const top = { innerHTML: '' };
const config = page.page(top);
assert.strictEqual(config.tiles({ cost_hidden: true, pay_list: list() }, 'AUD'), null);
assert.ok(!/A\$/.test(top.innerHTML) && /hidden for you/.test(top.innerHTML));
assert.strictEqual(config.quiet({ cost_hidden: true, pay_list: list({ tiles: { week: { count: 2, minor: 100 } } }) }, 'AUD', 'usual'), 'usual');
ok('a seat with money hidden: no bill, no cash figure and no amount in the chips line');

assert.strictEqual(page.quietWords(list({ tiles: { week: { count: 1, minor: 140000 } } }), 'AUD', 'Nothing late or disputed'), '1 bill due in the next 7 days, A$1400.00 · Nothing late or disputed');
assert.strictEqual(page.pressedRows([bill, { tile: null }], 'month').length, 1);
assert.strictEqual(page.noteWords({ tile: 'late', due_date: '2026-12-18' }), 'Late since 2026-12-18 short');
assert.strictEqual(page.noteWords({ kind: 'cheque' }), 'Cheque written, not yet paid by the bank');
assert.deepStrictEqual(plain(page.heldWords([{ name: 'S', bill_no: 'B1', amount_minor: 120000 }], 'AUD')), ['S B1 A$1200.00 is in dispute, not counted above']);
ok('the week in front of the chips line, late since, a written cheque, a bill in dispute named');
console.log('pay-list-page: ' + checks + ' checks passed');
