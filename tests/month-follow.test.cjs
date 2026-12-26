'use strict';
/**
 * month-follow.test.cjs — the calendar beside a list of dated rows (public/app/month-follow.js): a move of one brings the other to the same month; a month with no entry leaves the list at the next
 * earlier one; in amount order the list is not moved; the pane that was moved leads, so the scroll it causes does not come back. 150 rows, as a ledger of more than one page.
 * Run: node tests/month-follow.test.cjs
 */
const assert = require('assert');
const F = require('../public/app/month-follow.js');

/** a pane with items H high (taller than the 24 px below the top edge that month-follow looks at): item i stands at H*i - scrollTop */
const H = 100;
function pane(items) {
  const listeners = [];
  const self = { scrollTop: 0, items: items, getBoundingClientRect: () => ({ top: 0 }),
    addEventListener: (_, run) => listeners.push(run), move: (top) => { self.scrollTop = top; listeners.concat(self.onscroll ? [self.onscroll] : []).forEach((run) => run()); } };
  items.forEach((item, at) => { item.getBoundingClientRect = () => ({ top: at * H - self.scrollTop, bottom: at * H + H - self.scrollTop }); });
  self.querySelectorAll = () => items;
  self.querySelector = (selector) => items.filter((item) => selector.indexOf('"' + item.dataset.cbcalMonth + '"') >= 0)[0] || null;
  return self;
}

/* 150 entries: 100 in January, none in February, 50 in March */
const days = [];
for (let i = 0; i < 100; i++) days.push('2026-01-' + String(1 + Math.floor(i / 4)).padStart(2, '0'));
for (let i = 0; i < 50; i++) days.push('2026-03-' + String(1 + Math.floor(i / 2)).padStart(2, '0'));
const rows = () => days.map((day) => ({ dataset: { day: day } }));
const months = () => ['2026-01', '2026-02', '2026-03'].map((month) => ({ dataset: { cbcalMonth: month } }));

let pass = 0;
const ok = (name, fine) => { assert.ok(fine, name); pass++; console.log('   ok   ' + name); };

{
  const list = pane(rows());
  ok('a month with entries: its first row', F.rowOfMonth(list, '2026-03').dataset.day === '2026-03-01');
  ok('a month with no entry: the next earlier entry', F.rowOfMonth(list, '2026-02').dataset.day === '2026-01-25');
  ok('a month before every entry: nothing to go to', F.rowOfMonth(list, '2025-12') === null);
  ok('a list that runs newest first answers the same', F.rowOfMonth(pane(rows().reverse()), '2026-02').dataset.day === '2026-01-25');
}

const timers = global.setTimeout;
let due = null;
global.setTimeout = (run) => { due = run; return 1; };
const led = () => { if (due) { due(); due = null; } };

const calendar = pane(months()), list = pane(rows()), moved = [];
let byDate = true;
const tied = F.tie({ calendar: calendar, list: list, state: { month: '2026-01', calTop: 0 }, byDate: () => byDate, moved: (month) => moved.push(month) });

calendar.move(2 * H);
ok('the calendar moved to March: the list goes to its first entry, past the first hundred', list.scrollTop === 100 * H && moved.join() === '2026-03');
list.move(list.scrollTop);
ok('the scroll that caused does not come back to the calendar', calendar.scrollTop === 2 * H && moved.length === 1);
led();
list.move(0);
ok('the list moved back: the calendar follows', calendar.scrollTop === 0 && moved.join() === '2026-03,2026-01');
led();
calendar.move(H);
ok('a month with no entry: the list stands at the next earlier day, on its first entry (25 January is entry 97)', list.scrollTop === 96 * H && calendar.scrollTop === H);
led();
byDate = false;
list.scrollTop = 200;
calendar.move(2 * H);
ok('in amount order the calendar moves and the list is left where it is', list.scrollTop === 200);
led();
list.move(0);
ok('and a move of the list moves nothing', calendar.scrollTop === 2 * H);
byDate = true;
tied.go('2026-01');
ok('a month chosen elsewhere takes both there', calendar.scrollTop === 0 && list.scrollTop === 0);
/* a line chosen on a day outside the shown month: the calendar is moved to it, and the list is left where the person pressed */
led();
calendar.getBoundingClientRect = () => ({ top: 0, bottom: H });
tied.show(calendar.items[0], '2026-01');
ok('a day already in sight moves nothing', calendar.scrollTop === 0);
tied.show(calendar.items[2], '2026-03');
calendar.move(calendar.scrollTop);
ok('a day of a month outside the shown one moves the calendar, and the list stays', calendar.scrollTop === 2 * H && list.scrollTop === 0);

global.setTimeout = timers;
console.log('\n' + pass + ' checks, 0 failed');
