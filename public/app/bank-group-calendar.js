/* app/bank-group-calendar.js — the open bank group as a calendar BESIDE its lines (first use of CBDraw.calendar, SPEC-group-calendar §7). Pressing a day picks that day's lines in the list; the one answer and Accept (the board's) act on the picked lines.
 * OWNS      bgcOpenHtml (Lines | Calendar; calendar left, list right) · the picks (board.sel), the day shown from a row (board.seen), the list's scroll · the flags in words (bank-groups.js bgpFlags finds them)
 * CALLED BY bank-group-board.js (bgbOpenHtml, bgbSets, bgbRun); tests e2e/chart-draw-calendar.test.cjs, e2e/walk-group-calendar.cjs
 * FLOW      the open group's lines (in the board's order, inside its amount limits) ──▶ CBDraw.calendar + one row a line ──▶ press a day: pick its lines and scroll to the first of them in the list · press a row: outline its day and bring it into view ──▶ the board's answer + Accept
 * ⭐ THE SWITCH IS OFF: only a device with localStorage cb_bank_calendar = '1' sees the control; without it the group is drawn exactly as before. It posts nothing itself.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (which lines are picked for the one answer; totals are CBMoney sums of the lines' own amounts)
 */
'use strict';
let bgcWaiting = false;
/* what a day on the calendar must clear to count as seen: the page's sticky top, and a little room at the foot */
const BGC_TOP_PX = 142, BGC_FOOT_PX = 24;
/* the board's own state object, handed in by the board when it paints (its view and pressed day are kept there) */
let bgcBoard = {};
/* the lines now on screen, the state of the shop for its holidays (read once), and what the next paint must scroll to or focus */
let bgcShown = [], bgcShopState = null, bgcStateAsked = false, bgcStateRead = null, bgcJump = '', bgcFocusKey = '', bgcShowDay = '';
/** the preview switch of this device */
function bgcSwitchedOn(board = bgcBoard) {
  return cbStoreRead('cb_bank_calendar', '') === '1' || (!!board.wantWin && board.wantWin === board.open); /* the payments window needs no switch of its own: it was asked for by its button */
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
/** the shop's own state from its profile; the board is painted again when it answers. null = not answered (asked again on a later paint after a failure), '' = the profile names none */
function bgcState() {
  if (bgcShopState === null && !bgcStateAsked && typeof CBStatePick !== 'undefined' && typeof api === 'function') {
    bgcStateAsked = true;
    bgcStateRead = CBStatePick.shopCode(api).then((code) => { bgcShopState = code || ''; bankStmtPaint(); }).catch((failure) => { bgcStateAsked = false; bkQuiet('bank-group-shop-state', failure); });
  }
  return bgcShopState;
}
/** the read of the shop's state now under way (or ended), null when none was asked: for a window that waits for it */
const bgcStateAnswer = () => bgcStateRead;
/** the pack's dated holiday lists by state, null when it has none */
function bgcStateLists() {
  const pack = typeof bkFyPack === 'function' ? bkFyPack() : null;
  return (pack && pack.payroll && pack.payroll.payday_super && pack.payroll.payday_super.holidays) || null;
}
/** a firm's seat in a client's books: the profile read here answers for the viewer, not the client */
const bgcFirm = () => typeof CBBooksActing !== 'undefined' && !!CBBooksActing.current();
/** what the one reader of the shop's days (shop-days.js) answers for these lines */
function bgcShop(lines) {
  const reader = typeof CBShopDays !== 'undefined' ? CBShopDays : require('./shop-days.js'), pack = typeof bkFyPack === 'function' ? bkFyPack() : null;
  const from = (pack && pack.payroll && pack.payroll.payday_super && pack.payroll.payday_super.from) || '';
  return reader.of({ lists: bgcStateLists(), from, state: bgcState(), firm: bgcFirm(), years: [...new Set(lines.map((item) => bgcDayOf(item).slice(0, 4)))] });
}
/** the holiday marks: every day the reader calls a holiday, by its name when it has one */
function bgcHolidays(lines) {
  const days = bgcShop(lines).days;
  return Object.fromEntries(Object.keys(days).map((day) => [day, days[day].name || true]));
}
/** the week's first day is the locale's; a day is "closed" only when the shop itself set its working days, never from a region's weekend */
function bgcWeek() {
  const info = CBLocale.weekInfo(), works = CBLocale.hasWorkdayOverride() ? CBLocale.workdays() : null;
  return { weekStart: (info && info.firstDay) || 1, closed: works ? [1, 2, 3, 4, 5, 6, 7].filter((day) => works.indexOf(day) < 0) : [] };
}
/** the calendar's flag marks: each day with a flagged line, and why */
function bgcFlagDays(lines, flags) {
  const byDay = {};
  lines.filter((item) => flags[item.key]).forEach((item) => { const words = byDay[bgcDayOf(item)] || (byDay[bgcDayOf(item)] = []); flags[item.key].forEach((flag) => { const said = bgcFlagWords(flag); if (words.indexOf(said) < 0) words.push(said); }); });
  Object.keys(byDay).forEach((day) => { byDay[day] = byDay[day].join('; '); });
  return byDay;
}
/** said under a calendar whose public holidays cannot be marked because the shop's state is not set; '' otherwise */
const bgcNoStateNote = () => (!bgcStateLists() || bgcState() !== '' || bgcFirm() ? '' : '<p class="cbcal-note" data-testid="bank-group-nostate">' + bgbEsc(tx('State holidays are not marked: your state is not set.')) + '</p>');
/** what the grid needs to know about a bank line: its day, its own minor amount, and how this page writes money (the cell's short figure is whole units, rounded by the one number formatter) */
function bgcOptions(lines, flags) {
  const currency = bgbCur(), days = [...new Set(lines.map(bgcDayOf))], picked = (day) => lines.filter((item) => bgcDayOf(item) === day).every((item) => bgcBoard.sel[item.key]);
  return Object.assign(bgcWeek(), {
    id: 'bank-group', multi: true, day: bgcDayOf, value: (item) => item.line.debit_minor, sum: (values) => bgbMoney().sumMinor(values, currency, (value) => value) /* sum-ok: the lines' own amounts, added once through the money unit */,
    format: bgbAmount, short: (minor) => CBLocale.number(CBUiMoney.minorToMajor(minor, currency), { maximumFractionDigits: 0 }),
    count: bgcBoard.win ? (count) => txn('{count} payment', '{count} payments', count, {}) : bgcCount, words: tx, holidays: bgcHolidays(lines), dim: bgcBoard.win && CBDraw.calendar.days && CBDraw.calendar.days.on() ? CBDraw.calendar.days.fit([], bgcDayOf, bgcBoard.days || {}, bgcShop(lines)).dim : undefined, flags: bgcFlagDays(lines, flags), selected: days.filter(picked), seen: bgcBoard.seen, codes: { day: 'BKS014-C32' },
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
  return CBDraw.bars(points, { height: 90, currency: bgbCur(), id: 'bank-group-months', tid: 'bank-group-months', aria: tx('Total each month') + '. ' + points.map((point) => point.title).join('; ') });
}
/** the calendar view is on for this board (the board then answers the picked lines only) */
function bgcPicking(board) {
  return !!board && bgcSwitchedOn(board) && board.as === 'calendar' && typeof CBDraw !== 'undefined' && !!CBDraw.calendar;
}
function bgcSet(field, value) {
  bgcBoard[field] = value;
  if (field === 'as') Object.assign(bgcBoard, { sel: {}, seen: '' });
  if (field === 'seen') bgcShowDay = value;
  bankStmtPaint();
}
/** what the person ticked off by hand stays off when the amount line moves (the window ticks the rest again); ticked on again, it is forgotten */
function bgcByHand(items, on) {
  const off = bgcBoard.off || (bgcBoard.off = {});
  items.forEach((key) => { if (on) delete off[key]; else off[key] = true; });
}
/** a day pressed on the calendar: its lines are picked (all picked already: unpicked), and the list scrolls to them */
function bgcPickDay(day, onDay) {
  const rows = onDay.filter((item) => !(bgcBoard.held || {})[item.key]); /* a line held as suspicious is not picked by its day */
  const all = rows.length && rows.every((item) => bgcBoard.sel[item.key]);
  rows.forEach((item) => { if (all) delete bgcBoard.sel[item.key]; else bgcBoard.sel[item.key] = true; });
  bgcByHand(rows.map((item) => item.key), !all);
  bgcBoard.seen = '';
  bgcJump = rows.length && !all ? day : '';
  bgcBoard.dropped = 0;
  bankStmtPaint();
}
/** one line's tick box */
function bgcTick(key, on) {
  if (on) bgcBoard.sel[key] = true; else delete bgcBoard.sel[key];
  bgcByHand([key], on);
  bgcFocusKey = key;
  bgcBoard.dropped = 0;
  bankStmtPaint();
}
/** every line, or none */
function bgcPickAll(on) {
  bgcByHand(bgcShown.map((item) => item.key), on);
  bgcBoard.sel = on ? Object.fromEntries(bgcShown.filter((item) => !(bgcBoard.held || {})[item.key]).map((item) => [item.key, true])) : {};
  bgcBoard.dropped = 0;
  bankStmtPaint();
}
function bgcSwitchHtml() {
  const press = (view, words) => '<button data-cbsid="BKS014-C31" type="button" class="seg2-btn" data-testid="bank-group-as" data-as="' + view + '" aria-pressed="' + ((bgcBoard.as || 'lines') === view) + '" onclick="bgcSet(\'as\',this.dataset.as)">' + bgbEsc(words) + '</button>';
  return '<div class="bgb-views" role="group" aria-label="' + bgbEsc(tx('Show as')) + '">' + press('lines', tx('Lines')) + press('calendar', tx('Calendar')) + '</div>';
}
/** one line of the list, the board's one row: picked, its day outlined from a row press, its flags and why it was left under it */
function bgcRowHtml(item, flags, holidays) {
  const day = bgcDayOf(item), why = typeof bulkLeft === 'function' ? bulkLeft()[item.key] : '';
  const under = (flags || []).map((flag) => '<span class="bgc-flag" data-flag="' + flag.code + '">' + bgbEsc(bgcFlagWords(flag)) + '</span>').join('') + (holidays[day] ? '<span class="bgc-flag bgc-hol">' + bgbEsc(tx('Public holiday')) + '</span>' : '') + (why ? '<span class="bgb-why">' + bgbEsc(why) + '</span>' : '');
  return bgbRowOfLine(item, { held: !!(bgcBoard.held || {})[item.key], on: !!bgcBoard.sel[item.key], seen: bgcBoard.seen === day, see: true, under });
}
/** the bar over the list: how many are picked and their total; with picks, the board's answer and Accept */
function bgcBarHtml(lines, actions) {
  const picked = lines.filter((item) => bgcBoard.sel[item.key]), figures = bgbSetFigures(picked);
  const press = (code, id, on, words) => '<button data-cbsid="' + code + '" type="button" class="bks-btn" data-testid="' + id + '" data-all="' + (on ? '1' : '') + '" onclick="bgcPickAll(this.dataset.all===\'1\')">' + bgbEsc(words) + '</button>';
  const head = picked.length ? txn('{count} line picked', '{count} lines picked', picked.length, {}) + ' · ' + bgbAmount(figures.total) : tx('Press a day or tick lines');
  return '<div class="bgc-act" data-testid="bank-group-bar"><div class="bgc-head"><b data-testid="bank-group-picked" aria-live="polite">' + bgbEsc(head) + '</b>' + (picked.length < lines.length && !bgcBoard.noAll ? press('BKS014-C35', 'bank-group-all', true, tx('Select all')) : '') + (picked.length ? press('BKS014-C33', 'bank-group-none', false, tx('Clear')) : '') + '</div>' + (picked.length ? actions : '') + '</div>';
}
/** every money-out line of the statement (the ones already added too), with the group's own, each once */
function bgcAllLines(lines) {
  const read = typeof BKSH !== 'undefined' && bulkSheet().ctl ? bulkSheet().ctl.view().items || [] : [];
  const all = read.filter((item) => item && item.line && item.line.debit_minor > 0).concat(lines); /* sum-ok: a compare, money out only */
  return [...new Map(all.map((item) => [item.key, item])).values()];
}
/** a day outlined from a row press is brought into view when its month is off screen (under the page's sticky top, or below the window) */
function bgcRevealDay(day) {
  const cell = day && document.querySelector('.bgc-cal [data-cbcal-day="' + day + '"]');
  if (!cell) return;
  const box = cell.getBoundingClientRect();
  if (box.top < BGC_TOP_PX || box.bottom > window.innerHeight - BGC_FOOT_PX) cell.scrollIntoView({ block: 'center' });
}
/** after the paint: the list keeps its place; a pressed day is scrolled to (the first of its lines in the order shown); a row's day is shown on the calendar; a ticked box keeps the focus */
function bgcAfterPaint() {
  bgcRevealDay(bgcShowDay);
  bgcShowDay = '';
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
/** calendar on the left, the lines in the order shown on the right (stacked on a narrow screen); tools = { html: sort and limits over the list, whole: the group's lines before the limits, so the flags read them all } */
function bgcSplitHtml(lines, actions, tools) {
  const all = bgcAllLines(tools.whole), flags = bgpFlags(lines, all.map(bgcDayOf).sort().pop() || '', all), options = bgcOptions(lines, flags);
  const rows = lines.map((item) => bgcRowHtml(item, flags[item.key], options.holidays)).join('');
  const note = bgcNoStateNote();
  if (typeof queueMicrotask === 'function' && typeof document !== 'undefined') queueMicrotask(bgcAfterPaint);
  return '<div class="bgc-split"><div class="bgc-grid"><div class="bgc-cal" data-testid="bank-group-calendar">' + (tools.bare ? '' : bgcMonthsHtml(lines, options)) + CBDraw.calendar(lines, options) + note + '</div>' +
    '<div class="bgc-side">' + bgcBarHtml(lines, actions) + tools.html + '<div class="bgc-list" role="group" data-testid="bank-group-list" tabindex="0" aria-label="' + bgbEsc(bgcBoard.sort === 'amount' ? tx('Lines, largest amount first') : tx('Lines in date order')) + '" onscroll="bgcBoard.top=this.scrollTop">' + rows + '</div></div></div></div>';
}
/** the open group's lines and the board's actions: as before when the switch is off or in the Lines view; in the calendar view, the split */
function bgcOpenHtml(lines, lineHtml, board, actions, tools) {
  bgcBoard = board || bgcBoard;
  const over = tools || { html: '', whole: lines };
  const plain = () => over.html + lines.map(lineHtml).join('') + (actions || '');
  if (!bgcSwitchedOn() || !bgcDrawReady()) return plain();
  if (bgcBoard.as !== 'calendar' && !over.bare) return bgcSwitchHtml() + plain(); /* the window (bare) is always the two panes, never the Lines form */
  bgcShown = lines;
  return (over.bare ? '' : bgcSwitchHtml()) + bgcSplitHtml(lines, actions, over);
}
if (typeof module !== 'undefined') module.exports = { bgcOpenHtml };
