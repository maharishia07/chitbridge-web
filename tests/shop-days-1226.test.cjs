/**
 * shop-days-1226.test.cjs — the ONE reader of a shop's days (public/app/shop-days.js) feeding the Days filter (REQ-SHOP-HOLIDAYS S1-S3, S9, S11, S14, S22), run outside the browser.
 * HAND FIGURES  Tamil Nadu shop, five payments 100, 200, 300, 400, 500 on 13, 14, 17, 26 Jan and 29 Oct 2027: holidays 1,100.00, closed 300.00, busy 500.00.
 *               New South Wales: 100.00 on each Monday of October 2026 = 400.00; 05 Oct is Labour Day = 100.00.
 * CALLED BY ci.yml (the unit checks).
 */
// UNIT      26/Charts
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const ctx = { console, Intl, Date, esc: (s) => String(s == null ? '' : s) };
ctx.window = ctx;
vm.createContext(ctx);
for (const file of ['engine/chart-draw.js', 'app/chart-draw-calendar.js', 'app/chart-draw-days.js', 'app/shop-days.js']) vm.runInContext(read(file), ctx);
const reader = ctx.CBShopDays, days = ctx.CBDraw.calendar.days;

const own = [
  { date: '2026-01-26', name: 'Republic Day', kind: 'holiday', every_year: true },
  { date: '2027-01-14', name: 'Pongal', kind: 'holiday' },
  { date: '2027-10-29', name: 'Diwali', kind: 'holiday' },
  { date: '2027-10-29', name: 'Diwali', kind: 'busy' }
];
const tn = reader.of({ lists: null, state: '33', entries: own, closedWeekdays: [7], years: ['2027'] });
assert.strictEqual(tn.state, 'ready');
const rows = [['2027-01-13', 10000], ['2027-01-14', 20000], ['2027-01-17', 30000], ['2027-01-26', 40000], ['2027-10-29', 50000]].map(([day, minor]) => ({ day, minor }));
const total = (list) => list.reduce((sum, row) => sum + row.minor, 0);
const kept = (choice) => total(days.fit(rows, (row) => row.day, choice, tn).fit);
assert.strictEqual(kept({ holiday: true }), 110000);
assert.strictEqual(kept({ busy: true }), 50000);
assert.strictEqual(kept({ holiday: true, busy: true }), 110000);
assert.strictEqual(total(rows.filter((row) => tn.closed[row.day])), 30000);
ok('holidays 1,100.00, busy 500.00, both together 1,100.00; the weekly closed day holds 300.00');

assert.deepStrictEqual(Object.keys(reader.of({ lists: null, state: '', entries: own, years: ['2028'] }).days).sort(), ['2027-01-14', '2027-10-29', '2028-01-26']);
const leap = [{ date: '2024-02-29', name: 'Leap', kind: 'holiday', every_year: true }];
assert.deepStrictEqual(Object.keys(reader.of({ lists: null, state: '', entries: leap, years: ['2027', '2028'] }).days), ['2028-02-29']);
ok('every year counts for each year asked, 29 February only where it exists');

const lists = {
  NSW: { list_status: 'verified', days: ['2026-10-05', '2026-12-25', '2027-01-26'] },
  VIC: { list_status: 'unverified', days: ['2026-11-03', '2026-12-25', '2027-01-26'] }
};
const nsw = reader.of({ lists, from: '2026-07-01', state: 'NSW', years: ['2026'] });
assert.deepStrictEqual([nsw.from, nsw.to], ['2026-07-01', '2027-12-31']);
const mondays = ['05', '12', '19', '26'].map((d) => ({ day: '2026-10-' + d, minor: 10000 }));
assert.strictEqual(total(days.fit(mondays, (row) => row.day, { weekdays: [1] }, nsw).fit), 40000);
assert.strictEqual(total(days.fit(mondays, (row) => row.day, { holiday: true }, nsw).fit), 10000);
ok('New South Wales: Mondays 400.00, Labour Day 100.00');

const none = reader.of({ lists, from: '2026-07-01', state: '', years: ['2026'] });
assert.deepStrictEqual(Object.keys(none.days).sort(), ['2026-12-25', '2027-01-26']);
assert.deepStrictEqual([none.from, none.to], ['', '']);
assert.strictEqual(reader.of({ lists, from: '2026-07-01', state: 'VIC', years: ['2026'] }).days['2026-11-03'].unsure, true);
ok('no state: only the days every list holds, and no coverage claimed; an unconfirmed list says so');

assert.strictEqual(reader.of({ lists, from: '2026-07-01', state: 'NSW', removed: ['2026-10-05'], years: ['2026'] }).days['2026-10-05'], undefined);
const firm = reader.of({ lists, state: 'NSW', firm: true });
assert.strictEqual(firm.state, 'unread');
assert.deepStrictEqual(Object.keys(firm.days).sort(), ['2026-12-25', '2027-01-26']); /* the days every state holds, never one state's own */
assert.strictEqual(reader.of({ lists, state: null }).state, 'loading');
assert.strictEqual(reader.of({ lists: null, state: '', entries: [] }).state, 'none');
assert.strictEqual(reader.of({ lists: null, state: '', entries: [] }).busy, undefined);
ok('a day taken off, a firm seat, not answered yet, nothing entered');
/* one reader: a page reads the pack's holiday lists in one place only, and every page that draws a calendar is named here (a new one decides about the Days filter) */
const APP = path.join(__dirname, '..', 'public', 'app');
const naming = (pattern) => fs.readdirSync(APP).filter((file) => file.endsWith('.js') && pattern.test(fs.readFileSync(path.join(APP, file), 'utf8'))).sort();
assert.deepStrictEqual(naming(/payday_super\.holidays/), ['bank-group-calendar.js']);
assert.deepStrictEqual(naming(/CBDraw\.calendar\(/), ['bank-group-calendar.js', 'books-ledger-window.js', 'calendar-sample.js', 'chart-draw-calendar.js', 'risk-calendar.js']); /* risk-calendar.js draws through CBDraw.calendar: money falling due by day, the server's totals, no Days filter */
ok('one reader of the holiday lists; the calendar\'s callers are the named ones');
console.log(ran + ' checks passed');
