/**
 * cal-days-1226.test.cjs — the "Days" filter beside the day grid (public/app/chart-draw-days.js, REQ-SHOP-HOLIDAYS H1, H1b, H3), run outside the browser.
 * HAND FIGURES  REQ cases: a shop in Tamil Nadu with five payments in 2027 (100, 200, 300, 400, 500): holidays 14 Jan, 26 Jan, 29 Oct = 200 + 400 + 500 = 1,100; busy 29 Oct = 500;
 *               holidays and busy ticked together still 1,100 (29 Oct counted once). New South Wales: 100.00 on each Monday of October 2026 = 4 payments, 400.00; 05 Oct is Labour Day.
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
ctx.CBLocale = { date: (ts, opts) => new Intl.DateTimeFormat('en-AU', opts).format(new Date(ts)) };
vm.createContext(ctx);
for (const file of ['engine/chart-draw.js', 'app/chart-draw-calendar.js', 'app/chart-draw-days.js']) vm.runInContext(read(file), ctx);
const calendar = ctx.CBDraw.calendar, days = calendar.days;
const plain = (value) => JSON.parse(JSON.stringify(value));

const tn = {
  state: 'ready', from: '2027-01-01', to: '2027-12-31',
  days: { '2027-01-14': { name: 'Pongal' }, '2027-01-26': { name: 'Republic Day' }, '2027-10-29': { name: 'Diwali' } },
  busy: { '2027-10-29': { name: 'Diwali' } }
};
const rows = [['2027-01-13', 10000], ['2027-01-14', 20000], ['2027-01-17', 30000], ['2027-01-26', 40000], ['2027-10-29', 50000]].map(([day, minor]) => ({ day, minor }));
const dayOf = (row) => row.day;
const total = (list) => list.reduce((sum, row) => sum + row.minor, 0);
const kept = (choice) => { const out = days.fit(rows, dayOf, choice, tn); return [out.fit.length, total(out.fit), out.out.length]; };

assert.deepStrictEqual(plain(days.kinds('2027-10-29', tn)), ['d5', 'holiday', 'busy']);
assert.deepStrictEqual(plain(days.kinds('2027-01-13', tn)), ['d3', 'other']);
ok('a day is found under each thing it is');
const shut = Object.assign({}, tn, { closed: { '2027-01-17': true } });
const sum = (choice) => total(days.fit(rows, dayOf, choice, shut).fit);
assert.deepStrictEqual([sum({ closed: true }), sum({ other: true }), sum({ holiday: true, closed: true, busy: true, other: true })], [30000, 10000, 150000]);
ok('REQ S2, S4, S6: closed 300.00, other 100.00, every kind together 1,500.00');
const own = Object.assign({}, shut, { special: { '2027-01-13': true } });
assert.deepStrictEqual(plain(days.kinds('2027-01-13', own)), ['d3', 'special']);
assert.deepStrictEqual([total(days.fit(rows, dayOf, { special: true }, own).fit), total(days.fit(rows, dayOf, { other: true }, own).fit)], [10000, 0]);
ok('a special day is a kind of its own: 100.00, and no longer other');
assert.deepStrictEqual(kept({ holiday: true }), [3, 110000, 2]);
assert.deepStrictEqual(kept({ busy: true }), [1, 50000, 4]);
assert.deepStrictEqual(kept({ holiday: true, busy: true }), [3, 110000, 2], 'counted once, not 1,600.00');
assert.deepStrictEqual(kept({ weekdays: [4] }), [1, 20000, 4], 'a holiday Thursday is under Thursdays');
assert.deepStrictEqual(kept({ days: ['2027-01-17'], holiday: true }), [4, 140000, 1], 'a single day joins the ticks');
assert.deepStrictEqual(kept({}), [5, 150000, 0]);
ok('holidays 1,100.00; busy 500.00; both together 1,100.00; nothing ticked keeps all');

const nsw = { state: 'ready', from: '2026-07-01', to: '2027-12-31', days: { '2026-10-05': { name: 'Labour Day' } } };
const mondays = ['05', '12', '19', '26'].map((d) => ({ day: '2026-10-' + d, minor: 10000 }));
const october = { from: '2026-10-01', to: '2026-10-31' };
assert.strictEqual(total(days.fit(mondays, dayOf, { weekdays: [1] }, nsw).fit), 40000);
assert.strictEqual(total(days.fit(mondays, dayOf, { holiday: true }, nsw).fit), 10000);
assert.strictEqual(total(days.fit(mondays, dayOf, { weekdays: [1], holiday: true }, nsw).fit), 40000);
const said = days.sentence({ weekdays: [1] }, nsw, october, { count: 4, value: '400.00' });
assert.strictEqual(said, 'Mondays: 4, 400.00. 1 of these 4 Mondays is a public holiday.');
ok('Mondays 400.00 and ' + JSON.stringify(said));
const before = days.sentence({ weekdays: [1] }, nsw, { from: '2025-12-01', to: '2025-12-31' }, null);
assert.ok(!/of these/.test(before) && /Public holidays are listed from 01 July? 2026 to 31 Dec 2027\./.test(before), before);
ok('a period the list does not cover gets no holiday count, only what the list covers');

const holder = () => ({ innerHTML: '', querySelector: () => ({ addEventListener() {} }) });
const t = holder();
days.table(t, mondays.concat([{ day: '2026-10-06', minor: 5000 }]), { dayOf, value: (row) => row.minor, sum: (list) => list.reduce((a, b) => a + b, 0), format: (minor) => (minor / 100).toFixed(2), average: (minor, n) => Math.round(minor / n), shop: nsw, range: october });
const line = (label) => new RegExp('<th scope="row">' + label + '</th><td>(\\d+)</td><td>(\\d+)</td><td>([\\d.]+)</td><td>([\\d.]*)</td>').exec(t.innerHTML).slice(1);
assert.deepStrictEqual(line('Monday'), ['4', '4', '400.00', '100.00']);
assert.deepStrictEqual(line('Tuesday'), ['4', '1', '50.00', '12.50']);
assert.deepStrictEqual(line('Total'), ['31', '5', '450.00', '14.52']);
assert.deepStrictEqual(line('of these, public holidays'), ['1', '1', '100.00', '100.00']);
ok('by day of the week: Monday 400.00, Tuesday 50.00, total 450.00; the holiday 100.00 stands below, not added');
assert.ok(t.innerHTML.includes('<th scope="row">Wednesday</th><td>4</td><td></td><td>—</td><td>—</td>'), 'a day with nothing paid: an empty count and dashes');
let pressed = null;
const both = { innerHTML: '', querySelector: () => ({ addEventListener: (kind, fn) => { if (kind === 'click') pressed = fn; } }) };
let chosen = null;
days.control(both, {}, nsw, (next) => { chosen = next; });
assert.ok(/data-days-week="6,7"[^>]*>Weekend</.test(both.innerHTML) && /data-days-week="1,2,3,4,5"[^>]*>Weekdays</.test(both.innerHTML));
const button = { getAttribute: (name) => (name === 'data-days-week' ? '6,7' : null) };
pressed({ target: { closest: () => button } });
assert.deepStrictEqual(plain(chosen.weekdays), [6, 7]);
ok('Weekend ticks Saturday and Sunday');
assert.ok(calendar(mondays, { id: 'w', day: dayOf, value: (row) => row.minor, format: String }).includes('Mon, 05 Oct 2026: '), 'a day is read with two digits');
ok('the day is read out as Mon, 05 Oct 2026');

for (const [state, words] of [['none', 'No holidays entered yet'], ['unread', 'Days of the week only here.']]) {
  const h = holder();
  days.control(h, {}, { state }, () => {});
  assert.ok(h.innerHTML.includes(words), state);
  assert.ok(days.sentence({ holiday: true }, { state }, october, null).includes(words), 'the sentence says it too: ' + state);
  assert.strictEqual(/data-days="busy"/.test(h.innerHTML), false);
}
ok('no list: said beside the choice; a seat that cannot read it: days of the week only');

const grid = calendar(mondays, { id: 'd', day: dayOf, value: (row) => row.minor, format: String, dim: days.fit(mondays, dayOf, { holiday: true }, nsw).dim });
assert.strictEqual(grid.split('aria-disabled="true"').length - 1, 30);
ok('the calendar draws the 30 other days of October pale and not pressable');
console.log(ran + ' checks passed');
