#!/usr/bin/env node
/* e2e/ledger-window-period.test.cjs — which days the ledger window shows (public/app/books-ledger-window-period.js), the headings that order it (sort-heads.js), and the groups by number of entries. No browser. */
'use strict';
const assert = require('assert'), path = require('path');
global.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.tx = (words) => words;
global.txf = (words, values) => words.replace(/\{(\w+)\}/g, (_, name) => values[name]);
global.esc = (text) => String(text);
global.bkFyFrom = () => '2026-07-01';
global.bkToday = () => '2026-12-27';
global.monthNames = () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const period = require('../public/app/books-ledger-window-period.js');
const heads = require('../public/app/sort-heads.js');
const narrow = require('../public/app/books-ledger-window-narrow.js');
const ok = (words) => console.log('  ok  ' + words);
const day = (value) => value;

/* opened from a month: September; the year runs from 1 July to today */
const view = { from: '2026-09-01', to: '2026-09-30', held: { from: '2026-09-01', to: '2026-09-30' }, state: { from: '', to: '' } };
assert.deepStrictEqual(period.yearOf(view), { from: '2026-07-01', to: '2026-12-27' });
assert.deepStrictEqual(period.yearOf({ from: '2026-03-01', to: '2026-03-31' }), { from: '2025-07-01', to: '2026-06-30' });
ok('the year is the one the window was opened in, up to today');

assert.deepStrictEqual(period.span(view), { from: '2026-09-01', to: '2026-09-30' });
assert.deepStrictEqual(period.pick(view, '2026-11'), { from: '2026-11-01', to: '2026-11-30' });
assert.deepStrictEqual(period.pick(view, ''), { from: '', to: '' });
assert.deepStrictEqual(period.pick(view, { end: 'from', day: '2026-10-05' }), { from: '2026-09-30', to: '2026-10-05' }, 'a From after To is turned round');
ok('a month, From and to, and back to the period opened');

assert.strictEqual(period.need(view, { from: '2026-09-10', to: '2026-09-20' }), null, 'inside what is read: no read');
assert.deepStrictEqual(period.need(view, { from: '2026-11-01', to: '2026-11-30' }), { from: '2026-07-01', to: '2026-12-27' }, 'outside: the whole year is read, once');
assert.strictEqual(period.need(view, { from: '', to: '' }), null);
assert.deepStrictEqual(period.inSpan([{ day: '2026-08-31' }, { day: '2026-09-01' }], period.span(view)).map((entry) => entry.day), ['2026-09-01']);
ok('a wider read is asked for only when the days lie outside what is read');

const chosen = (from, to) => period.words(Object.assign({}, view, { state: { from: from, to: to } }), day);
assert.strictEqual(chosen('', ''), '');
assert.strictEqual(chosen('2026-07-01', '2026-12-27'), 'Whole year');
assert.strictEqual(chosen('2026-10-01', '2026-10-31'), 'Oct 2026');
assert.strictEqual(chosen('2026-10-03', '2026-11-05'), '2026-10-03 to 2026-11-05');
ok('the label says the whole year, the month or the two days');

const asked = (sort) => heads.next(sort, { first: 'amount', second: 'smallest' });
assert.deepStrictEqual([asked('date'), asked('amount'), asked('smallest')], ['amount', 'smallest', 'amount']);
ok('a heading takes its first order, then turns it over');

const lines = [['a', '2026-07-01', 100], ['b', '2026-08-01', 900], ['b', '2026-08-02', 1]].map((row) => ({ day: row[1], minor: row[2], line: { party_name: row[0] } }));
const total = (held) => held.reduce((sum, entry) => sum + entry.minor, 0); /* sum-ok: hand figures of a case */
assert.deepStrictEqual(narrow.groupsOf(lines, 'month', 'count', total).map((group) => group.key), ['2026-08', '2026-07']);
assert.deepStrictEqual(narrow.groupsOf(lines, 'month', 'count-asc', total).map((group) => group.key), ['2026-07', '2026-08']);
assert.deepStrictEqual(narrow.groupsOf(lines, 'party', 'name-desc', total).map((group) => group.name), ['b', 'a']);
assert.deepStrictEqual(narrow.order(lines, 'name-desc').map((entry) => entry.line.party_name), ['b', 'b', 'a']);
ok('groups order by their number of entries and by name either way');
