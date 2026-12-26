/**
 * dues-list-page.test.cjs — the Dues page's own words over the server's figures (public/app/dues-list.js). Pure: the file in a vm with stand-in helpers.
 * Run: node tests/dues-list-page.test.cjs
 * CARD      16-finance/collections
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (name, cond, why) => { if (cond) { pass++; console.log('   ok   ' + name); } else { fail++; console.log('   FAIL ' + name + (why ? '\n          ' + why : '')); } };

const fill = (words, vars) => words.replace(/\{(\w+)\}/g, (all, key) => vars[key]);
const root = {
  tx: (words) => words, txf: fill, txn: (one, many, total, vars) => fill(total === 1 ? one : many, vars),
  bkMoney: (minor) => (minor / 100).toFixed(2), shopDay: (day, form) => (form === 'short' ? day : day + ' (long)'),
};
root.window = root;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'dues-list.js'), 'utf8'), root);
const D = root.CBDuesList;

const totals = { not_due: { count: 1, minor: 20000 }, d0_30: { count: 1, minor: 30000 }, d31_60: { count: 2, minor: 65000 }, over60: { count: 0, minor: 0 }, late: { count: 3, minor: 95000 } };
const tiles = D.tiles(totals, 'INR');
ok('four tiles with the server\'s own counts and amounts', tiles.map((tile) => tile.amount + ' ' + tile.count).join(' | ') === '200.00 1 customer | 300.00 1 customer | 650.00 2 customers | 0.00 0 customers', JSON.stringify(tiles));

const own = D.facts({ late_band: 'd0_30', late_minor: 30000, age_minor: { d0_30: 30000 }, side: 'both', bill_nos: ['SB-9'] }); /* a pressed tile reads the money of that age */
ok('a row carries its late figures and says when it is also a supplier', own.late_minor === 30000 && own.also_supplier === true && own.bill_nos[0] === 'SB-9', JSON.stringify(own));
const rows = [Object.assign({ party_id: 'a', balance_minor: 30000 }, own), Object.assign({ party_id: 'b', balance_minor: -500 }, D.facts({ late_band: 'd0_30', side: 'customer' }))];
/* the side cut (app/dues-side.js): a supplier paid ahead stands on the pay side only */
const side = { window: null, bkDuesAdvance: (row) => !!row.advance, bkDuesRows: (which) => (which === 'rcv' ? [{ party_id: 'c' }, { party_id: 'v', advance: true }] : [{ party_id: 's' }]) };
side.window = side;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'dues-side.js'), 'utf8'), side);
ok('customers: without the supplier paid ahead', side.CBDuesSide.rows('rcv', {}).map((row) => row.party_id).join() === 'c');
ok('suppliers: with the supplier paid ahead', side.CBDuesSide.rows('pay', {}).map((row) => row.party_id).join() === 's,v');
ok('a pressed tile leaves out who paid ahead', D.pressedRows(rows, 'd0_30').map((row) => row.party_id).join() === 'a');
ok('no tile pressed: everybody', D.pressedRows(rows, null).length === 2);
ok('last contact in words', D.contactWords({ kind: 'call', day: '02 Jan 27' }) === 'Called 02 Jan 27' && D.contactWords(null) === '');
ok('a promise ahead: the next step is to wait until that day', D.nextWords({ next_step: { step: 'wait', day: '02 Jan 27' } }) === 'Wait until 02 Jan 27');
ok('a passed promise says call, late and quiet says remind, nothing late says nothing', D.nextWords({ next_step: { step: 'call' } }) === 'Call' && D.nextWords({ next_step: { step: 'remind' } }) === 'Remind' && D.nextWords({}) === '');

console.log('\n  ' + (fail ? '✗ ' : '✓ ') + pass + ' passed · ' + (pass + fail) + ' checks');
process.exit(fail ? 1 : 0);
