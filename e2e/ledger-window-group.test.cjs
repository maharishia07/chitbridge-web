// @guard
'use strict';
/**
 * The ledger window's groups (public/app/books-ledger-window.js): day, weekday, month and name give the same entries and the same sum; the newest month; and the one top row has one home (public/app/top-row.js).
 * CARD      14-accounting/books
 */
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const window_ = require('../public/app/books-ledger-window.js');

let failed = 0;
function check(name, run) {
  try { run(); console.log('  ok    ' + name); } catch (failure) { failed++; console.log('  FAIL  ' + name + ' :: ' + String(failure.message).split('\n')[0]); }
}
/* 1 July 2026 is a Wednesday, 6 July a Monday, 8 July a Wednesday, 3 August a Monday */
const entry = (day, minor, who) => ({ key: day + minor, day, minor, line: { date: day, party_name: who } });
const lines = [entry('2026-07-01', 100, 'B'), entry('2026-07-06', 200, ''), entry('2026-07-08', 300, 'A'), entry('2026-08-03', 400, 'B')];
window_.set({ currency: 'AUD' });
const said = (by) => window_.groupsOf(lines, by, 'date').map((group) => [group.key, group.lines.length, group.minor]);

check('by weekday: Monday first, a row counted once', () => assert.deepStrictEqual(said('weekday'), [['1', 2, 600], ['3', 2, 400]]));
check('by day: one group a day, oldest first', () => assert.deepStrictEqual(said('day').map((g) => g[0]), ['2026-07-01', '2026-07-06', '2026-07-08', '2026-08-03']));
check('by month and by name: as before', () => assert.deepStrictEqual([said('month'), said('party')], [[['2026-07', 3, 600], ['2026-08', 1, 400]], [['A', 1, 300], ['B', 2, 500], ['', 1, 200]]]));
check('every grouping adds up to the same entries', () => ['day', 'weekday', 'month', 'party'].forEach((by) => assert.strictEqual(said(by).reduce((sum, g) => sum + g[2], 0), 1000, by)));
check('the newest month with entries', () => assert.deepStrictEqual([window_.newestMonth(lines), window_.newestMonth([])], ['2026-08', '']));
check('the top row has one home: no other file draws its buttons', () => {
  const dir = path.join(__dirname, '..', 'public', 'app');
  const others = fs.readdirSync(dir).filter((name) => name.endsWith('.js') && name !== 'top-row.js' && /data-cbtr-(open|menu|pick)/.test(fs.readFileSync(path.join(dir, name), 'utf8')));
  assert.deepStrictEqual(others, []);
});
console.log(failed ? failed + ' failed' : 'all passed');
process.exitCode = failed ? 1 : 0;
