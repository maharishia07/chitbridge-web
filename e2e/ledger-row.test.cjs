#!/usr/bin/env node
/* e2e/ledger-row.test.cjs — the Ledgers' one-row head (public/app/ledger-row.js, ledger-row-t.js): the further periods, a span picked as a custom period, no running balance out of date order, the opening on its side. No browser. */
'use strict';
const assert = require('assert');
global.bookForm = (part) => part === 'ledgerrow';
global.tx = (words) => words;
global.esc = (text) => String(text);
global.bkFyFrom = () => '2026-07-01';
global.bkDvFmt = (day) => day.slice(0, 7);
global.bkToday = () => '2026-12-27';
global.bkMoney = (minor) => 'A$' + (minor / 100).toFixed(2);
const row = require('../public/app/ledger-row.js');
global.CBLedgerRow = row;
const side = require('../public/app/ledger-row-t.js');
const ok = (words) => console.log('  ok  ' + words);

const spans = row.spans('2026-12-27');
assert.deepStrictEqual(spans[0], ['r:2026-11-01:2026-11-30', 'Last month']);
assert.deepStrictEqual(spans[1], ['r:2025-07-01:2026-06-30', 'Last FY']);
assert.strictEqual(spans[2][0], 'r:2026-10-01:2026-10-31');
assert.strictEqual(row.spans('2027-01-05')[0][0], 'r:2026-12-01:2026-12-31');
ok('last month, last financial year and the months before, across the year end too');

let picked = null;
const period = row.period({ presets: [['fy', 'This FY'], ['custom', 'Custom']], onPick: (value, range) => { picked = [value, range]; } });
assert.strictEqual(period.presets[period.presets.length - 1][0], 'custom');
period.onPick('r:2026-11-01:2026-11-30');
assert.deepStrictEqual(picked, ['custom', { from: '2026-11-01', to: '2026-11-30' }]);
period.onPick('fy');
assert.deepStrictEqual(picked, ['fy', undefined]);
ok('a further period is picked as its own two dates');

assert.strictEqual(row.otherOrder({ state: () => ({ sort: { key: 'amount' } }) }), true);
assert.strictEqual(row.otherOrder({ state: () => ({ sort: { key: 'date' } }) }), false);
assert.strictEqual(row.otherOrder(null), false);
ok('a running balance is said only in date order');

const split = { opening: { side: 'credit', minor: 0 } };
assert.strictEqual(side.cap(split, 'debit', 'AUD'), '');
assert.ok(side.cap(split, 'credit', 'AUD').includes('Opening A$0.00'));
assert.strictEqual(side.nameOf({ party_name: '', other: { name: 'Cash' } }), 'Cash');
assert.strictEqual(side.rows({}, { debit: [], whole: true }, 'debit', 'AUD'), '');
ok('the opening stands on its side only; a line is named by its party, else the other account; an empty side shows nothing');
