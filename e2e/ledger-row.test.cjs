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

require('../public/app/cap-books-ledger-order.js'); /* the one rule for which side an account normally stands on */
global.bkTCarryHTML = (testId, day, words, amount) => '<div data-testid="' + testId + '">' + words + ' <b>' + amount + '</b></div>';
const firstOf = (opening, nature, at) => side.rows({ account: { nature } }, { opening, debit: [], credit: [], whole: true }, at, 'AUD');
/* a zero opening stands on the account's normal side: 2400 Customer deposits (a liability) on the credit side, 1300 Customers (an asset) on the debit side */
assert.ok(firstOf({ side: 'debit', minor: 0 }, 'liability', 'credit').includes('tac-opening-credit">Balance b/d (opening balance) <b>A$0.00'));
assert.ok(!firstOf({ side: 'debit', minor: 0 }, 'liability', 'debit').includes('tac-opening-'));
assert.ok(firstOf({ side: 'debit', minor: 0 }, 'asset', 'debit').includes('tac-opening-debit'));
assert.ok(!firstOf({ side: 'debit', minor: 0 }, 'asset', 'credit').includes('tac-opening-'));
/* a real opening stands on its own side, whatever the account's normal side */
assert.ok(firstOf({ side: 'debit', minor: 50000 }, 'liability', 'debit').includes('<b>A$500.00'));
assert.ok(!firstOf({ side: 'debit', minor: 50000 }, 'liability', 'credit').includes('tac-opening-'));
assert.ok(firstOf({ side: 'credit', minor: 50000 }, 'asset', 'credit').includes('<b>A$500.00'));
assert.ok(!firstOf({ side: 'credit', minor: 50000 }, 'asset', 'debit').includes('tac-opening-'));
assert.strictEqual(side.nameOf({ party_name: '', other: { name: 'Cash' } }), 'Cash');
assert.ok(side.rows({}, { debit: [], whole: true }, 'debit', 'AUD').includes('tac-sort-debit-date'));
ok('the opening stands on its side only; a line is named by its party, else the other account; an empty side keeps its headings');

global.bkDate = (day) => day;
global.bkTMarksHTML = (item, id) => '<span data-testid="' + id + '">reversed by</span>';
const held = { line: { entry_id: 'e1', entry_no: 'JV-1', date: '2026-12-01', party_name: 'Acme' }, minor: 100 };
const drawn = side.rows({ lines: [held.line] }, { debit: [held], whole: true }, 'debit', 'AUD', 'e1');
assert.ok(/tac-row lrt-row hit/.test(drawn));
assert.ok(drawn.includes('tac-rev-debit-0'));
ok('the line the page asked to see is marked, and keeps the marks of the old line');

const classes = new Set(['lg-chartonly']);
global.document = { querySelector: () => null, documentElement:{ classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), add: (name) => classes.add(name), remove: (name) => classes.delete(name) } } };
global.BK = { lt: { sel: { party: 'p1' } } };
global.cbStoreRead = () => 'line';
row.slot({ querySelectorAll: () => [], insertAdjacentHTML: () => {}, querySelector: () => null });
assert.strictEqual(classes.has('lg-chartonly'), false);
ok('a party ledger shows its entries though a chart was chosen');
