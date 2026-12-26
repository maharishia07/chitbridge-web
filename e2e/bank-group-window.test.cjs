'use strict';
// @type: unit
/**
 * bank-group-window.test.cjs - the one cut of the payments window (25 Dec): a line flagged as a possible duplicate or far above usual is added only from Suspicious, picked by hand.
 * OWNS      the proof, by hand figures, that All never picks or adds a flagged line, Suspicious adds only flagged ones and ticks nothing, and without the window nothing is cut
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const app = (name) => path.join(__dirname, '..', 'public', 'app', name);
const line = (key, date, minor) => ({ key, line: { date, narration: 'PUMPHOUSE CARD PURCHASE', debit_minor: minor } });
/* HAND FIGURES: 61.60 twice on 11 Aug (a possible duplicate), 418.00 against a middle of 58.30 (far above usual); the other three are 44.00 + 55.00 + 50.00 = 149.00 */
const items = [line('d1', '2026-08-11', 6160), line('d2', '2026-08-11', 6160), line('a', '2026-08-18', 4400), line('b', '2026-09-02', 5500), line('h', '2026-09-09', 41800), line('c', '2026-09-20', 5000)];
const board = { win: 'k', show: 'all' }, group = { key: 'k', items };
Object.assign(global, { GROUP_BOARD: board, bgbItem: (key) => items.filter((item) => item.key === key)[0], bgcAllLines: (lines) => lines, bgcDayOf: (item) => item.line.date, bgbInAmount: (lines) => lines, bkQuiet: () => {} });
global.bgpFlags = require(app('bank-groups.js')).bgpFlags;
const win = require(app('bank-group-window.js'));
const keys = (lines) => lines.map((item) => item.key).join();
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
assert.strictEqual(keys(win.bgwCut(items, group)), 'a,b,c');
assert.strictEqual(Object.keys(win.bgwDefaultPicks(group)).join(), 'a,b,c', 'All starts with the unflagged lines ticked');
ok('All: the flagged lines are neither ticked nor added');
board.show = 'suspicious';
assert.strictEqual(keys(win.bgwCut(items, group)), 'd1,d2,h');
assert.deepStrictEqual(win.bgwDefaultPicks(group), {}, 'a held line is picked by hand');
ok('Suspicious: only the flagged lines, nothing ticked');
board.show = 'all';
assert.strictEqual(Object.keys(win.bgwTicks(group, {})).join(), 'a,b,c', 'the line moved and back: every unflagged line in view is ticked again');
assert.strictEqual(Object.keys(win.bgwTicks(group, { b: true })).join(), 'a,c', 'what was unticked by hand stays unticked');
assert.strictEqual(Object.keys(win.bgwTicks(group, { d1: false })).join(), 'a,b,c', 'never a flagged one');
ok('the ticks after a move: all unflagged in view, less those unticked by hand');
board.show = 'suspicious';
board.show = 'high';
assert.strictEqual(keys(win.bgwShown(items, { h: [{ code: 'high' }], d1: [{ code: 'dup' }] })), 'h');
assert.strictEqual(keys(win.bgwCut(items, group)), 'a,b,c', 'nothing held is added from High value');
ok('High value shows the far-above-usual lines and adds none of them');
board.win = '';
assert.strictEqual(win.bgwCut(items, group).length, 6);
ok('without the window nothing is cut');
/* HAND, the month box: September holds b, h and c; h is held. Chosen: only those are shown, ticked (b, c) and addable; August's three are none of them */
Object.assign(board, { win: 'k', show: 'all', only: '2026-09' });
assert.strictEqual(keys(win.bgwShown(items, {})), 'b,h,c');
assert.strictEqual(Object.keys(win.bgwDefaultPicks(group)).join(), 'b,c');
assert.strictEqual(keys(win.bgwCut(items, group)), 'b,c', 'a line of a month not shown is never added');
Object.assign(board, { win: '', only: '' });
ok('one month chosen: only its lines are shown, ticked and added');
/* HAND, the chart over the panes: September chosen draws the three September dots and no August one; the two usual levels are still read from all six payments */
Object.assign(board, { win: 'k', show: 'all', only: '2026-09', over: '', limit: '' });
Object.assign(global, { bgpWordsOf: () => 'k', bgbAmount: String, CBDraw: { control: (points, options) => ({ points, options }) } });
const chart = win.bgwChartHtml(group, {}, win.bgwShown(items, {}));
assert.strictEqual(keys(chart.points), 'b,h,c', 'no dot of a month not chosen');
assert.strictEqual(chart.options.basis.length, 6);
assert.strictEqual(chart.options.month, '', 'no box round a chart that is one month already');
assert.strictEqual(keys(win.bgwMonthLines(items)), 'b,h,c', 'the one month cut, also the "of N" of the limits line');
Object.assign(board, { only: '' });
assert.strictEqual(keys(win.bgwChartHtml(group, {}, items).points), 'd1,d2,a,b,h,c', 'All months: every payment again');
Object.assign(board, { win: '' });
delete global.bgbAmount;
ok('the chart and the counts hold the chosen month only');
/* HAND, a month with nothing left (all added): one sentence and the way on; a month with lines, or All months, says nothing */
Object.assign(global, { bgbEsc: String, tx: (words) => words, txf: (words, v) => words.replace('{month}', v.month), CBLocale: { date: () => 'October 2026' } });
Object.assign(board, { win: 'k', only: '2026-10' });
const emptied = win.bgwEmptyMonthHtml(group);
assert.ok(emptied.indexOf('Nothing left in October 2026.') > 0 && emptied.indexOf('>All months<') > 0, emptied);
Object.assign(board, { only: '2026-09' });
assert.strictEqual(win.bgwEmptyMonthHtml(group), '');
Object.assign(board, { only: '' });
assert.strictEqual(win.bgwEmptyMonthHtml(group), '');
Object.assign(board, { win: '' });
ok('an emptied month says so, with the way back to all months');
/* HAND, the statement line: October 2026 opens 1,000.00, one 200.00 in and one 50.00 out, closes 1,150.00; September's line is not counted */
global.bgbMoney = () => require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.bgbCur = () => 'AUD';
global.CBDraw = { calendar: { months: (rows, options) => [{ total: options.sum(rows.map(options.value)) }] } };
const read = { lines: [
  { date: '2026-09-30', debit_minor: 0, credit_minor: 100000, balance_minor: 100000 },
  { date: '2026-10-02', debit_minor: 0, credit_minor: 20000, balance_minor: 120000 },
  { date: '2026-10-30', debit_minor: 5000, credit_minor: 0, balance_minor: 115000 }] };
assert.deepStrictEqual(win.bgwStatement(read, '2026-10'), { opens: 100000, in: 20000, out: 5000, closes: 115000 });
assert.strictEqual(win.bgwStatement(read, ''), null, 'all months: no line');
assert.strictEqual(win.bgwStatement(read, '2026-11'), null);
assert.strictEqual(win.bgwStatement({ lines: [read.lines[1], Object.assign({}, read.lines[2], { balance_minor: null })] }, '2026-10'), null, 'a line with no printed balance: no line, no guess');
assert.strictEqual(win.bgwStatement({ lines: [read.lines[1], Object.assign({}, read.lines[2], { balance_minor: 110000 })] }, '2026-10'), null, 'opens + in - out is not closes: no line');
ok('the statement line: the printed balances of the month, or nothing');
/* every redraw of the window is the two panes AT ONCE (25 Dec, a window seen in the Lines form with its list under the Accept row): even when the board says Lines, the bare (window) split is drawn and no Lines | Calendar switch */
Object.assign(global, { cbStoreRead: () => '', CBDraw: { bars: true, calendar: Object.assign(() => '<table></table>', { holidaysInAll: () => ({}) }) }, CBLocale: { weekInfo: () => null, hasWorkdayOverride: () => false }, bgbCur: () => 'AUD', bgbEsc: String, tx: String, txn: (one) => one, bgbAmount: String, bgbSetFigures: () => ({ count: 0, total: 0 }) });
const calendar = require(app('bank-group-calendar.js'));
const drawn = calendar.bgcOpenHtml([], () => '', { as: 'lines', open: 'k', wantWin: 'k', sel: {} }, '', { html: '', whole: items, bare: true });
assert.ok(drawn.indexOf('class="bgc-split"') >= 0 && drawn.indexOf('bank-group-as') < 0, 'two panes, no switch');
ok('the window is never drawn in the Lines form');
/* HAND: after the three unflagged lines are added, d1, d2 and h remain and all are held: the view has nothing to tick and says so; with one unflagged line left it does not */
assert.strictEqual(win.bgwDead([items[0], items[1], items[4]], { d1: true, d2: true, h: true }), 3);
assert.strictEqual(win.bgwDead([items[0], items[2]], { d1: true }), 0);
assert.strictEqual(win.bgwDead([], {}), 0);
ok('a view with every line held is known as one');
/* the window is redrawn whole only when no run is on: during a run the bar alone moves */
Object.assign(global, { bgbPosting: () => true });
Object.assign(board, { win: 'k', ran: ['a'] });
assert.strictEqual(win.bgwRunning(), true);
board.ran = [];
assert.strictEqual(win.bgwRunning(), false);
ok('a run of the window is known while its lines are being added');
/* nothing left: said only when no payment of the payee waits */
Object.assign(global, { bgbEsc: String, tx: (words) => words, txf: (words, v) => words.replace('{name}', v.name) });
const results = {}, done = { key: 'PUMPHOUSE CARD', label: 'PUMPHOUSE CARD', items: [] };
Object.assign(global, { bulkSheet: () => ({ ctl: { view: () => ({ results }) } }), bgcAllLines: () => items, bgpWordsOf: () => 'PUMPHOUSE CARD', bgtIsDone: (item, result) => !!(result && result.ok) });
items.forEach((item) => { results[item.key] = { ok: true }; });
assert.ok(win.bgwDoneHtml(done).indexOf('All payments of PUMPHOUSE CARD are in the books.') > 0);
delete results.h;
assert.ok(win.bgwDoneHtml(done).indexOf('Nothing of PUMPHOUSE CARD is left under Needs you.') > 0, 'one not in the books (guessed, or with the owner): the books are not claimed');
assert.strictEqual(win.bgwDoneHtml({ label: 'PUMPHOUSE CARD', items: [items[0]] }), '', 'a held line still waits: not said');
ok('nothing left is said only when nothing is left');
/* a line that went to the owner to approve is ok AND held: it is not in the books and is not counted as added */
global.txn = (one, many, count) => (count === 1 ? one : many).replace('{count}', count);
items.forEach((item) => { results[item.key] = { ok: true }; });
results.h = { ok: true, held: true };
assert.ok(win.bgwDoneHtml(done).indexOf('in the books') < 0 && win.bgwDoneHtml(done).indexOf('1 payment sent to the owner to approve.') > 0);
assert.strictEqual(win.bgwRanWords(['h'], results), '1 payment sent to the owner to approve.');
assert.strictEqual(win.bgwRanWords(['a', 'h'], results), '1 payment added. 1 payment sent to the owner to approve.');
ok('a line waiting for the owner is neither in the books nor added');
/* 25 Dec: a run that left lines. HAND: the payee has 1 line, it was left: the window never says it is in the books or that nothing is left */
global.bulkLeft = () => ({ a: 'Answer the questions about this statement first.' });
items.forEach((item) => { results[item.key] = { ok: true }; });
delete results.a;
assert.strictEqual(win.bgwDoneHtml(done).indexOf('Nothing'), -1);
assert.ok(win.bgwDoneHtml(done).indexOf('1 payment is left for you.') > 0 && win.bgwDoneHtml(done).indexOf('in the books') < 0);
delete global.bulkLeft;
ok('after a run that left lines the finished window says so, never that nothing is left');
console.log(ran + ' checks passed');
