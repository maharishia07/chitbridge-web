/**
 * chart-draw-calendar.test.cjs — the ONE day grid (public/app/chart-draw-calendar.js, CBDraw.calendar) and its first use (bank-group-calendar.js), run outside the browser.
 * HAND FIGURES  300 lines of one payee, 25 a month, July 2026 to June 2027, line i = 4400 + 110 x (i mod 23) minor units. 300 = 13 x 23 + 1, so the i mod 23 add to 13 x 253 = 3,289;
 *               total = 300 x 4400 + 110 x 3289 = 1,681,790 minor units (A$16,817.90).
 * CALLED BY ci.yml (the unit checks).
 */
// UNIT      26/Charts
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('./lib/page-text.cjs');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const ctx = { console, Intl, Date, esc: (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]) };
ctx.window = ctx;
ctx.CBLocale = { date: (ts, opts) => new Intl.DateTimeFormat('en-AU', opts).format(new Date(ts)) };
vm.createContext(ctx);
vm.runInContext(read('engine/chart-draw.js'), ctx);
vm.runInContext(read('app/chart-draw-calendar.js'), ctx);
const calendar = ctx.CBDraw.calendar;

const rows = [];
for (let i = 0; i < 300; i += 1) rows.push({ day: new Date(Date.UTC(2026, 6 + Math.floor(i / 25), 1 + (i % 25))).toISOString().slice(0, 10), minor: 4400 + 110 * (i % 23) });
const opts = { id: 't', day: (r) => r.day, value: (r) => r.minor, format: (minor) => '$' + (minor / 100).toFixed(2), short: (v) => String(Math.round(v / 100)) };
const count = (html, needle) => html.split(needle).length - 1;
const widthOf = (html) => Number(/--cbcal-month:(\d+)px/.exec(html)[1]);

const months = calendar.months(rows, opts);
assert.strictEqual(months.length, 12);
assert.strictEqual(months[0].key + ' ' + months[11].key, '2026-07 2027-06');
assert.strictEqual(months.reduce((t, m) => t + m.total, 0), 1681790);
assert.strictEqual(months.reduce((t, m) => t + m.count, 0), 300);
ok('12 months, the month totals add back to A$16,817.90 and 300 lines');

const html = calendar(rows, opts);
assert.strictEqual(count(html, '<table role="grid"'), 12);
assert.strictEqual(count(html, 'role="gridcell"'), 365);
assert.strictEqual(count(html, 'tabindex="0"'), 1, 'one tab stop');
assert.strictEqual(count(html, 'aria-selected="true"'), 0);
assert.ok(html.indexOf('cbcal-compact') > 0, 'twelve months are small squares');
ok('a year is 12 grids, 365 day cells, one tab stop');

const one = calendar([rows[0]], opts);
assert.strictEqual(count(one, '<table'), 1);
assert.ok(one.indexOf('cbcal-figures') > 0 && one.indexOf('>44</i>') > 0 && one.indexOf('$44.00, 1 line') > 0);
ok('one row: its month only, the figure in the cell, the day said whole');

assert.ok(/No dated lines to show/.test(calendar([], opts)) && calendar([], opts).indexOf('<table') < 0);
const empty = calendar([], Object.assign({}, opts, { from: '2026-07-01', to: '2026-09-30' }));
assert.strictEqual(count(empty, '<table'), 3);
assert.ok(/No dated lines to show/.test(empty));
ok('no rows: a sentence; with a range, the empty months too');

assert.ok(/2 lines with no date/.test(calendar([rows[0], { day: '2026-02-31', minor: 1 }, { day: '', minor: 1 }], opts)));
ok('a row without a real day is said, never dropped silently');

assert.ok(calendar([{ day: '2027-02-09', minor: 6600 }, { day: '2027-02-09', minor: 6600 }], opts).indexOf('$132.00, 2 lines') > 0);
ok('two rows on a day are one cell with both counted');

const big = calendar([{ day: '2026-07-01', minor: 123456700 }], opts);
assert.ok(big.indexOf('cbcal-small') > 0 && big.indexOf('>1234567</i>') > 0 && big.indexOf('cbcal-long') < 0);
assert.ok(widthOf(big) > widthOf(one), 'a longer figure needs a wider month');
const ten = calendar([{ day: '2026-07-01', minor: 123456789000 }], opts);
assert.ok(ten.indexOf('cbcal-long') > 0 && ten.indexOf('>1234567890</i>') > 0, 'ten characters: drawn wide, hidden on a phone by the narrow rule');
assert.ok(calendar([{ day: '2026-07-01', minor: 1234567890100 }], opts).indexOf('<i class="cbcal-v"></i>') > 0, 'over ten characters the cell text is left out, never cut');
ok('the box follows the size of the figures');

/* 2026-07-01 is a Wednesday: two blank days before it in a Monday week, three in a Sunday week */
const lead = (weekStart) => count(calendar([rows[0]], Object.assign({}, opts, { weekStart })).split('<tbody>')[1].split('data-cbcal-day')[0], '<td></td>');
assert.strictEqual(lead(1) + ' ' + lead(7), '2 3');
ok('the week starts where the caller says (ISO 1 Monday .. 7 Sunday)');

const marks = calendar(rows, Object.assign({}, opts, { holidays: { '2027-01-26': true }, closed: [7], flags: { '2026-09-20': 'Sunday fill' }, selected: '2026-07-01' }));
assert.ok(marks.indexOf('Public holiday') > 0 && marks.indexOf('Sunday fill') > 0);
assert.ok(/data-cbcal-day="2026-07-05"[^>]*Closed day/.test(marks), 'Sunday 5 July is the closed day');
assert.strictEqual(count(marks, 'aria-selected="true"'), 1);
ok('holiday, closed day, flag and the pressed day are marked and said');

const lists = { NSW: { days: ['2027-01-26', '2027-06-14'] }, QLD: { days: ['2027-01-26', '2027-05-03'] } };
assert.strictEqual(Object.keys(calendar.holidaysInAll(lists)).join(), '2027-01-26');
assert.strictEqual(Object.keys(calendar.holidaysInAll(undefined)).length, 0);
ok('a national day is one every list holds; no list marks nothing');

const multi = calendar(rows, Object.assign({}, opts, { multi: true, selected: ['2026-07-01', '2026-08-02'], seen: '2026-07-03' }));
assert.strictEqual(count(multi, 'aria-selected="true"') + ' ' + count(multi, 'aria-multiselectable') + ' ' + count(multi, 'cbcal-seen"'), '2 12 1');
ok('several days can be pressed at once, and a day can be outlined from a row');

/* the first use: with the switch off the lines are exactly what they were */
const board = { console, String, module: { exports: {} }, cbStoreRead: (key, fallback) => fallback, CBDraw: ctx.CBDraw };
vm.createContext(board);
vm.runInContext(read('app/bank-group-calendar.js'), board);
const lines = [{ line: { date: '2026-07-01' } }, { line: { date: '2026-07-02' } }], line = (item) => '<label>' + item.line.date + '</label>';
assert.strictEqual(board.module.exports.bgcOpenHtml(lines, line), '<label>2026-07-01</label><label>2026-07-02</label>');
ok('switch off (the default): the open group is drawn as before, no control');

/* the sample data page: every case goes through the same contract */
const samples = require(path.join(__dirname, '..', 'public', 'app', 'calendar-sample-data.js'));
const shapes = samples.map((one) => count(calendar(one.rows, Object.assign({}, opts, { id: one.key, day: (r) => r.date, value: (r) => r.amount_minor }, one.params)), '<table'));
assert.strictEqual(samples.map((one) => one.key).join(), 'empty,one,year,large,marks');
assert.strictEqual(shapes.join(), '3,1,12,3,3');
assert.strictEqual(samples[2].rows.reduce((t, r) => t + r.amount_minor, 0), 1681790, 'the year case is the hand-figure set');
ok('the five sample cases draw their months through the parameter contract');

const src = read('app/chart-draw-calendar.js'), boardSrc = read('app/bank-group-board.js');
assert.ok(!/fmtMoney|bkMoney|toLocaleString|Intl\.NumberFormat/.test(src), 'the helper formats no money');
assert.ok(/chart-draw-calendar\.js/.test(pageText('accounts.html')) && /bank-group-calendar\.js/.test(pageText('accounts.html')));
assert.ok(/bgcOpenHtml\(lines, bgbLineHtml, GROUP_BOARD, actions, tools\)/.test(boardSrc));
assert.strictEqual(count(boardSrc, "sel: {}, seen: '', as: 'lines'"), 4, 'every place that closes or changes the group clears the picks');
ok('wiring: the helper formats nothing, the page loads both parts, the board asks the calendar and clears it');
console.log(ran + ' checks ok');
