'use strict';
// @type: unit
/**
 * bank-flow-switch-1228.test.cjs - the switch over step 2: Unreconciled / All transactions (28 Dec 2026).
 * OWNS      (1) the switch says which is on; (2) under "All transactions" the choice beside it is not drawn and Accept can reach only lines not yet in the books;
 *           (3) the list holds every line of the month by date, the booked ones without a tick.
 * CALLED BY node tests/bank-flow-switch-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const load = (name) => { const file = path.join(__dirname, '..', 'public', 'app', name); vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file }); };
globalThis.window = { addEventListener() {} };
globalThis.tx = (text) => text;
globalThis.bkstE = (text) => String(text);
load('bank-flow-views.js');
load('bank-flow-pick.js');
const line = (day) => ({ date: day, narration: 'x', debit_minor: 500, credit_minor: 0 });
const open = [{ item: { key: 'b', ref: 'b', line: line('2027-01-20') } }];
const booked = [{ key: 'a', line: line('2027-01-05') }];
globalThis.bflPickRows = () => open;
globalThis.bflDoneItems = () => booked;

const at = (show) => { vm.runInThisContext('BFL_PICK').show = show; };
const get = (name) => vm.runInThisContext(name);

at('');
assert.ok(get('bflSwitchHtml')().includes('data-testid="bank-flow-open" aria-pressed="true"'));
assert.deepStrictEqual(get('bflViewRows')('2027-01').map((row) => row.item.key), ['b']);
at('all');
assert.ok(get('bflSwitchHtml')().includes('data-testid="bank-flow-every" aria-pressed="true"'));
assert.strictEqual(get('bflViewSelect')(get('bflViews')('2027-01')), '');
assert.deepStrictEqual(get('bflViewRows')('2027-01').map((row) => row.item.key), ['b'], 'a tick and Accept reach no booked line');
console.log('ok  the switch, and what Accept can reach under each');

globalThis.bflOpenRow = (row) => ({ id: row.item.key, item: row.item });
globalThis.bflDoneRows = () => booked.map((item) => ({ id: item.key, item }));
assert.deepStrictEqual(get('bflEveryRows')({}, '2027-01').map((row) => [row.id, !!row.done]), [['a', true], ['b', false]]);
console.log('ok  every line of the month by date, the booked one marked so');
