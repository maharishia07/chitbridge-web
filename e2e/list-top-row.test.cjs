#!/usr/bin/env node
/* e2e/list-top-row.test.cjs — a list's Group and Sort said as menus of the one top row, the page's own dropdown after them (public/app/list-top-row.js). No browser. */
'use strict';
const assert = require('assert');
let spec = null;
global.CBTopRow = { html: (given) => { spec = given; return 'row'; }, bind: () => { global.bound = (global.bound || 0) + 1; } };
const rows = require('../public/app/list-top-row.js');
const ok = (words) => console.log('  ok  ' + words);
const say = (words) => words;

const options = { key: 'daybook', group: { tid: 'db', options: [['day', 'Day'], ['month', 'Month']] }, toprow: { menus: () => [{ key: 'viewas' }] } };
assert.strictEqual(rows.html(options, { group: 'month', sort: { key: 'date', dir: -1 }, sorts: [{ id: 'rec', label: 'As recorded' }, { id: 'date', label: 'Date' }], t: say }), 'row');
assert.deepStrictEqual(spec.menus.map((menu) => menu.key), ['group', 'sort', 'viewas']);
assert.strictEqual(spec.menus[0].value, 'month');
assert.strictEqual(spec.menus[0].testid, 'db-group');
assert.deepStrictEqual(spec.menus[1].options, [['rec', 'As recorded'], ['date', 'Date ↓']]);
ok('Group, Sort with the arrow on the chosen order, then the page\'s dropdown');

rows.html({ key: 'x', group: { options: [['all', 'All']] }, toprow: {} }, { sorts: [{ id: 'one', label: 'One' }], t: say });
assert.deepStrictEqual(spec.menus, []);
ok('a list with one grouping and one order shows neither');

const box = {};
rows.bind(box, () => {});
rows.bind(box, () => {});
assert.strictEqual(global.bound, 1);
ok('a list is bound once, however often its line is drawn');
