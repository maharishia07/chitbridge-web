/* app/bank-group-calendar.js — the open bank group as a calendar BESIDE its lines (first use of CBDraw.calendar, SPEC-group-calendar §7). Pressing a day picks that day's lines in the list; the one answer and Accept (the board's) act on the picked lines.
 * OWNS      bgcOpenHtml (Lines | Calendar; calendar left, list right) · the picks (board.sel), the day shown from a row (board.seen), the list's scroll · the flags in words (bank-groups.js bgpFlags finds them)
 * CALLED BY bank-group-board.js (bgbOpenHtml, bgbSets, bgbRun); tests e2e/chart-draw-calendar.test.cjs, e2e/walk-group-calendar.cjs
 * FLOW      the open group's lines ──▶ CBDraw.calendar + one row a line ──▶ press a day: pick its lines and scroll to them · press a row: outline its day ──▶ the board's answer + Accept
 * ⭐ THE SWITCH IS OFF: only a device with localStorage cb_bank_calendar = '1' sees the control; without it the group is drawn exactly as before. It posts nothing itself.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (which lines are picked for the one answer; totals are CBMoney sums of the lines' own amounts)
 */
'use strict';
let bgcWaiting = false;
/* the board's own state object, handed in by the board when it paints (its view and pressed day are kept there) */
let bgcBoard = {};
/* the lines now on screen, the state of the shop for its holidays (read once), and what the next paint must scroll to or focus */
let bgcShown = [], bgcShopState = null, bgcJump = '', bgcFocusKey = '';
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
/** the shop's own state from its profile, asked once; the board is painted again when it answers. '' = unknown, so only national days are marked */
function bgcState() {
  if (bgcShopState === null && typeof CBStatePick !== 'undefined' && typeof api === 'function') {
    bgcShopState = '';
    CBStatePick.shopCode(api).then((code) => { bgcShopState = code; if (code) bankStmtPaint(); }).catch((failure) => bkQuiet('bank-group-shop-state', failure));
  }
  return bgcShopState || '';
}
/** the public holidays of the shop's pack: the days every jurisdiction holds, plus the shop's own state's when known; a pack with no dated list marks nothing */
function bgcHolidays() {
  const pack = typeof bkFyPack === 'function' ? bkFyPack() : null, lists = pack && pack.payroll && pack.payroll.payday_super && pack.payroll.payday_super.holidays;
  const days = CBDraw.calendar.holidaysInAll(lists), own = lists && lists[bgcState()];
  ((own && own.days) || []).forEach((day) => { days[day] = true; });
  return days;
}
/** the week's first day is the locale's; a day is "closed" only when the shop itself set its working days, never from a region's weekend */
function bgcWeek() {
  const info = CBLocale.weekInfo(), works = CBLocale.hasWorkdayOverride() ? CBLocale.workdays() : null;
  return { weekStart: (info && info.firstDay) || 1, closed: works ? [1, 2, 3, 4, 5, 6, 7].filter((day) => works.indexOf(day) < 0) : [] };
}
/** what the grid needs to know about a bank line: its day, its own minor amount, and how this page writes money (the cell's short figure is whole units, rounded by the one number formatter) */
function bgcOptions(lines, flags) {
  const cur = bgbCur(), days = [...new Set(lines.map(bgcDayOf))], picked = (day) => lines.filter((item) => bgcDayOf(item) === day).every((item) => bgcBoard.sel[item.key]);
  const byDay = {};
  lines.filter((item) => flags[item.key]).forEach((item) => { const words = byDay[bgcDayOf(item)] || (byDay[bgcDayOf(item)] = []); flags[item.key].forEach((flag) => { const said = bgcFlagWords(flag); if (words.indexOf(said) < 0) words.push(said); }); });
  Object.keys(byDay).forEach((day) => { byDay[day] = byDay[day].join('; '); });
  return Object.assign(bgcWeek(), {
    id: 'bank-group', multi: true, day: bgcDayOf, value: (item) => item.line.debit_minor, sum: (values) => bgbMoney().sumMinor(values, cur, (value) => value) /* sum-ok: the lines' own amounts, added once through the money unit */,
    format: bgbAmount, short: (minor) => CBLocale.number(CBUiMoney.minorToMajor(minor, cur), { maximumFractionDigits: 0 }),
    count: bgcCount, words: tx, holidays: bgcHolidays(), flags: byDay, selected: days.filter(picked), seen: bgcBoard.seen, codes: { day: 'BKS014-C32' },
    onPick: (day, rows) => bgcPickDay(day, rows)
  });
}
/** a flag as its reason */
function bgcFlagWords(flag) {
  const fill = { days: flag.days, usual: flag.usual };
  if (flag.code === 'dup') return tx('Possible duplicate: same day and amount');
  if (flag.code === 'high') return tx('Much higher than usual for this payee');
  if (flag.code === 'near') return txf('{days} days apart; usually every {usual}', fill);
  if (flag.code === 'late') return txf('{days} days after the last; usually every {usual}', fill);
  return txf('None for {days} days; usually every {usual}', fill);
}
/** the month totals as columns with their figures, the same totals the month captions carry */
function bgcMonthsHtml(items, options) {
  const points = CBDraw.calendar.months(items, options).map((month) => ({ key: month.key, label: month.label, value: month.total, title: month.title + ': ' + options.format(month.total) + ', ' + options.count(month.count) }));
  if (points.length < 2) return '';
  /* the static columns (one image, no inner buttons); each month's figure is in its caption below */
  return CBDraw.bars(points, { height: 90, id: 'bank-group-months', tid: 'bank-group-months', aria: tx('Total each month') + '. ' + points.map((point) => point.title).join('; ') });
}
/** the calendar view is on for this board (the board then answers the picked lines only) */
function bgcPicking(board) {
  return bgcSwitchedOn() && !!board && board.as === 'calendar' && typeof CBDraw !== 'undefined' && !!CBDraw.calendar;
}
function bgcSet(field, value) {
  bgcBoard[field] = value;
  if (field === 'as') Object.assign(bgcBoard, { sel: {}, seen: '' });
  bankStmtPaint();
}
/** a day pressed on the calendar: its lines are picked (all picked already: unpicked), and the list scrolls to them */
function bgcPickDay(day, rows) {
  const all = rows.length && rows.every((item) => bgcBoard.sel[item.key]);
  rows.forEach((item) => { if (all) delete bgcBoard.sel[item.key]; else bgcBoard.sel[item.key] = true; });
  bgcBoard.seen = '';
  bgcJump = rows.length && !all ? day : '';
  bankStmtPaint();
}
/** one line's tick box */
function bgcTick(key, on) {
  if (on) bgcBoard.sel[key] = true; else delete bgcBoard.sel[key];
  bgcFocusKey = key;
  bankStmtPaint();
}
/** every line, or none */
function bgcPickAll(on) {
  bgcBoard.sel = on ? Object.fromEntries(bgcShown.map((item) => [item.key, true])) : {};
  bankStmtPaint();
}
function bgcSwitchHtml() {
  const press = (view, words) => '<button data-cbsid="BKS014-C31" type="button" class="seg2-btn" data-testid="bank-group-as" data-as="' + view + '" aria-pressed="' + ((bgcBoard.as || 'lines') === view) + '" onclick="bgcSet(\'as\',this.dataset.as)">' + bgbEsc(words) + '</button>';
  return '<div class="bgb-views" role="group" aria-label="' + bgbEsc(tx('Show as')) + '">' + press('lines', tx('Lines')) + press('calendar', tx('Calendar')) + '</div>';
}
/** one line of the list: tick · date and the bank's words (press: outline its day) · amount; its flags and why it was left, under it */
function bgcRowHtml(item, flags, holidays) {
  const day = bgcDayOf(item), on = !!bgcBoard.sel[item.key], why = typeof BULK !== 'undefined' && BULK.left ? BULK.left[item.key] : '';
  const chips = (flags || []).map((flag) => '<span class="bgc-flag" data-flag="' + flag.code + '">' + bgbEsc(bgcFlagWords(flag)) + '</span>').join('') + (holidays[day] ? '<span class="bgc-flag bgc-hol">' + bgbEsc(tx('Public holiday')) + '</span>' : '') + (why ? '<span class="bgb-why">' + bgbEsc(why) + '</span>' : '');
  return '<li class="bgc-row' + (on ? ' on' : '') + (bgcBoard.seen === day ? ' seen' : '') + '" data-testid="bank-group-row" data-day="' + day + '">' +
    '<input data-cbsid="BKS014-C19" type="checkbox" data-testid="bank-group-line" data-key="' + bgbEsc(item.key) + '"' + (on ? ' checked' : '') + ' aria-label="' + bgbEsc(bkDate(item.line.date) + ' ' + bgbAmount(item.line.debit_minor)) + '" onchange="bgcTick(this.dataset.key,this.checked)">' +
    '<button data-cbsid="BKS014-C34" type="button" class="bgc-what" data-testid="bank-group-see" data-day="' + day + '" onclick="bgcSet(\'seen\',this.dataset.day)"><span class="bgc-date">' + bgbEsc(bkDate(item.line.date)) + '</span><span class="bgc-desc">' + bgbEsc(item.line.narration) + '</span></button>' +
    '<b class="bgc-amt">' + bgbEsc(bgbAmount(item.line.debit_minor)) + '</b>' + (chips ? '<span class="bgc-chips">' + chips + '</span>' : '') + '</li>';
}
/** the bar over the list: how many are picked and their total; with picks, the board's answer and Accept */
function bgcBarHtml(lines, actions) {
  const picked = lines.filter((item) => bgcBoard.sel[item.key]), figures = bgbSetFigures(picked);
  const press = (code, id, on, words) => '<button data-cbsid="' + code + '" type="button" class="bks-btn" data-testid="' + id + '" onclick="bgcPickAll(' + on + ')">' + bgbEsc(words) + '</button>';
  const head = picked.length ? txn('{count} line picked', '{count} lines picked', picked.length, {}) + ' · ' + bgbAmount(figures.total) : tx('Press a day or tick lines');
  return '<div class="bgc-act" data-testid="bank-group-bar"><div class="bgc-head"><b data-testid="bank-group-picked" aria-live="polite">' + bgbEsc(head) + '</b>' + (picked.length < lines.length ? press('BKS014-C35', 'bank-group-all', true, tx('Select all')) : '') + (picked.length ? press('BKS014-C33', 'bank-group-none', false, tx('Clear')) : '') + '</div>' + (picked.length ? actions : '') + '</div>';
}
/** the last day any line on this board's tab reaches, so a payment that stopped coming is seen */
function bgcAsOf(lines) {
  const all = typeof bgbNeedItems === 'function' && typeof bulkNeedItems === 'function' ? bgbNeedItems() : [];
  return all.concat(lines).map(bgcDayOf).sort().pop() || '';
}
/** after the paint: the list keeps its place; a pressed day is scrolled to; a ticked box keeps the focus */
function bgcAfterPaint() {
  const list = document.querySelector('[data-testid="bank-group-list"]');
  if (!list) return;
  list.scrollTop = bgcBoard.top || 0;
  const row = bgcJump ? list.querySelector('[data-day="' + bgcJump + '"]') : null;
  if (row && list.scrollHeight > list.clientHeight + 1) list.scrollTop = row.offsetTop - list.offsetTop;
  else if (row) row.scrollIntoView({ block: 'center' });
  const box = bgcFocusKey ? [...list.querySelectorAll('input[data-key]')].find((one) => one.dataset.key === bgcFocusKey) : null;
  if (box) box.focus({ preventScroll: true });
  bgcJump = bgcFocusKey = '';
}
/** calendar on the left, every line in date order on the right (stacked on a narrow screen) */
function bgcSplitHtml(lines, actions) {
  const flags = bgpFlags(lines, bgcAsOf(lines)), options = bgcOptions(lines, flags);
  const rows = lines.map((item) => bgcRowHtml(item, flags[item.key], options.holidays)).join('');
  const note = bgcState() ? '' : '<p class="cbcal-note" data-testid="bank-group-nostate">' + bgbEsc(tx('State holidays are not marked: your state is not set.')) + '</p>';
  if (typeof queueMicrotask === 'function' && typeof document !== 'undefined') queueMicrotask(bgcAfterPaint);
  return '<div class="bgc-split"><div class="bgc-grid"><div class="bgc-cal" data-testid="bank-group-calendar">' + bgcMonthsHtml(lines, options) + CBDraw.calendar(lines, options) + note + '</div>' +
    '<div class="bgc-side">' + bgcBarHtml(lines, actions) + '<ul class="bgc-list" data-testid="bank-group-list" tabindex="0" aria-label="' + bgbEsc(tx('Lines in date order')) + '" onscroll="bgcBoard.top=this.scrollTop">' + rows + '</ul></div></div></div>';
}
/** the open group's lines and the board's actions: as before when the switch is off or in the Lines view; in the calendar view, the split */
function bgcOpenHtml(lines, lineHtml, board, actions) {
  bgcBoard = board || bgcBoard;
  const plain = () => lines.map(lineHtml).join('') + (actions || '');
  if (!bgcSwitchedOn() || !bgcDrawReady()) return plain();
  if (bgcBoard.as !== 'calendar') return bgcSwitchHtml() + plain();
  bgcShown = lines;
  return bgcSwitchHtml() + bgcSplitHtml(lines, actions);
}
if (typeof module !== 'undefined') module.exports = { bgcOpenHtml };
