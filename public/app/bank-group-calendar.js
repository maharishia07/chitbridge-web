/* app/bank-group-calendar.js — the open bank group as a calendar (first use of CBDraw.calendar, SPEC-group-calendar §7). A VIEW of the same lines: it answers nothing and posts nothing.
 * OWNS      bgcOpenHtml (Lines | Calendar, the month totals, the grid, the lines of the pressed day); the view and the pressed day live on the board's state (as, day), which the board clears with the group
 * CALLED BY bank-group-board.js (bgbOpenHtml); tests e2e/chart-draw-calendar.test.cjs, e2e/walk-group-calendar.cjs
 * FLOW      the open group's lines ──▶ CBDraw.bars + CBDraw.calendar ──▶ press a day ──▶ only that day's lines listed, with "Show all days"
 * ⭐ THE SWITCH IS OFF: only a device with localStorage cb_bank_calendar = '1' sees the control; without it the group is drawn exactly as before. Picks and the review line always read the whole group.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      plain (a view; totals are CBMoney sums of the lines' own amounts)
 */
'use strict';
let bgcWaiting = false;
/* the board's own state object, handed in by the board when it paints (its view and pressed day are kept there) */
let bgcBoard = {};
/** the preview switch of this device */
function bgcSwitchedOn() {
  return cbStoreRead('cb_bank_calendar', '') === '1';
}
/** the drawing parts load after the bank's own scripts: not there yet, the board is painted again when they are */
function bgcDrawReady() {
  if (typeof CBDraw !== 'undefined' && CBDraw.calendar && CBDraw.bars) return true;
  if (!bgcWaiting && typeof CBLate !== 'undefined') {
    bgcWaiting = true;
    CBLate.ready('overview').then(() => bankStmtPaint());
  }
  return false;
}
const bgcDayOf = (item) => String(item.line.date).slice(0, 10);
const bgcCount = (count) => txn('{count} line', '{count} lines', count, {});
/** the public holidays of the shop's pack, only the days every jurisdiction holds; a pack with no dated list marks nothing */
function bgcHolidays() {
  const pack = typeof bkFyPack === 'function' ? bkFyPack() : null;
  return CBDraw.calendar.holidaysInAll(pack && pack.payroll && pack.payroll.payday_super && pack.payroll.payday_super.holidays);
}
/** the week's first day is the locale's; a day is "closed" only when the shop itself set its working days, never from a region's weekend */
function bgcWeek() {
  const info = CBLocale.weekInfo(), works = CBLocale.hasWorkdayOverride() ? CBLocale.workdays() : null;
  return { weekStart: (info && info.firstDay) || 1, closed: works ? [1, 2, 3, 4, 5, 6, 7].filter((day) => works.indexOf(day) < 0) : [] };
}
/** what the grid needs to know about a bank line: its day, its own minor amount, and how this page writes money (the cell's short figure is whole units, rounded by the one number formatter) */
function bgcOptions() {
  const cur = bgbCur();
  return Object.assign(bgcWeek(), {
    id: 'bank-group', day: bgcDayOf, value: (item) => item.line.debit_minor, sum: (values) => bgbMoney().sumMinor(values, cur, (value) => value) /* sum-ok: the lines' own amounts, added once through the money unit */,
    format: bgbAmount, short: (minor) => CBLocale.number(CBUiMoney.minorToMajor(minor, cur), { maximumFractionDigits: 0 }),
    count: bgcCount, words: tx, holidays: bgcHolidays(), selected: bgcBoard.day || '', codes: { day: 'BKS014-C32' },
    onPick: (day) => bgcSet('day', day)
  });
}
/** the month totals as columns with their figures, the same totals the month captions carry */
function bgcMonthsHtml(items, options) {
  const points = CBDraw.calendar.months(items, options).map((month) => ({ key: month.key, label: month.label, value: month.total, title: month.title + ': ' + options.format(month.total) + ', ' + options.count(month.count) }));
  if (points.length < 2) return '';
  /* the static columns (one image, no inner buttons); each month's figure is in its caption below */
  return CBDraw.bars(points, { height: 90, id: 'bank-group-months', tid: 'bank-group-months', aria: tx('Total each month') + '. ' + points.map((point) => point.title).join('; ') });
}
function bgcSet(field, value) {
  GROUP_BOARD[field] = value;
  if (field === 'as') bgcBoard.day = '';
  bankStmtPaint();
}
function bgcSwitchHtml() {
  const press = (view, words) => '<button data-cbsid="BKS014-C31" type="button" class="seg2-btn" data-testid="bank-group-as" data-as="' + view + '" aria-pressed="' + ((bgcBoard.as || 'lines') === view) + '" onclick="bgcSet(\'as\',this.dataset.as)">' + bgbEsc(words) + '</button>';
  return '<div class="bgb-views" role="group" aria-label="' + bgbEsc(tx('Show as')) + '">' + press('lines', tx('Lines')) + press('calendar', tx('Calendar')) + '</div>';
}
/** the pressed day's words over its lines, and the way back */
function bgcPickedHtml(day, count) {
  return '<p data-testid="bank-group-day">' + bgbEsc(bkDate(day) + ' · ' + bgcCount(count)) + ' <button data-cbsid="BKS014-C33" type="button" class="bks-btn" data-testid="bank-group-alldays" onclick="bgcSet(\'day\',\'\')">' + bgbEsc(tx('Show all days')) + '</button></p>';
}
/** the open group's lines: as before when the switch is off; else the control, and in the calendar view the picture above the pressed day's lines */
function bgcOpenHtml(lines, lineHtml, board) {
  bgcBoard = board || bgcBoard;
  if (!bgcSwitchedOn() || !bgcDrawReady()) return lines.map(lineHtml).join('');
  if (bgcBoard.as !== 'calendar') return bgcSwitchHtml() + lines.map(lineHtml).join('');
  const options = bgcOptions(), day = bgcBoard.day, shown = day ? lines.filter((item) => bgcDayOf(item) === day) : lines;
  const picture = '<div data-testid="bank-group-calendar">' + bgcMonthsHtml(lines, options) + CBDraw.calendar(lines, options) + '</div>';
  return bgcSwitchHtml() + picture + (day ? bgcPickedHtml(day, shown.length) : '') + shown.map(lineHtml).join('');
}
if (typeof module !== 'undefined') module.exports = { bgcOpenHtml };
