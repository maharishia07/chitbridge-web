/* app/bank-group-window.js — one payee's payments in a WINDOW over the bank page: the control chart, the calendar beside its lines, the one answer (25 Dec 2026). The board (bank-group-board.js) still decides what Accept posts and does the posting.
 * OWNS      the window (open, close, repaint, its keys) · what is shown (All · High value · Suspicious) · the month box (a chosen month is the only one shown and the only one that can be added) · bgwCut (flagged lines are added only from Suspicious, picked by hand) · the month tie between calendar and lines
 * CALLED BY bank-group-board.js (bgbBoardHtml, bgbSets, bgbAccept, bgbRun); tests e2e/bank-group-window.test.cjs
 * FLOW      the open group ──▶ flags (bank-groups.js bgpFlags) ──▶ chart (CBDraw.control) + calendar and lines (bgcOpenHtml) ──▶ the board's answer and Accept, inside the window
 * ⭐ NOTHING OPENS BY ITSELF: only the group's "Open payments window" button (bgwOpen). The calendar's own device switch is not needed.
 * ⭐ NOTHING IS CALCULATED OR POSTED HERE: flags, sums and the post are the board's and the engines'.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (which lines can be picked for the one answer)
 */
'use strict';
const BGW_ID = 'bgw_sheet';
/* the flags that hold a line back from an ordinary Accept: the same amount twice in a day, or far above the payee's usual */
const BGW_HOLDS = ['dup', 'high'];
/* which pane is leading the month tie just now, so the other one's scroll does not lead back */
let bgwLeading = '', bgwLeadTimer = 0;
/** the board's own state */
const bgwBoard = () => GROUP_BOARD;
/** the group's button: open it as the payments window */
function bgwOpen(key) {
  if (typeof bwnOn === 'function' && bwnOn()) return bwnOpen(key); /* bankwin: the findings' door opens the new window too */
  const board = bgwBoard();
  if (board.open !== key) bgbToggle(key);
  board.wantWin = key;
  bankStmtPaint();
}
/** the window was asked for on the open payee group of Needs you, and the drawing parts it needs are here (not yet: they are loaded and the board painted again) */
function bgwOn() {
  const board = bgwBoard();
  if (typeof bwnOn === 'function' && bwnOn()) return false; /* the new window (bank-window.js) takes its place */
  if (!board.open || board.wantWin !== board.open || board.view !== 'payee' || board.tab !== 'needs' || !bgcDrawReady()) return false;
  return !!CBDraw.control;
}
/** the open payee's waiting lines, kept as a group even when one or none is left */
function bgwGroup(key) {
  const items = bgbNeedItems().filter(bulkEligible).filter((item) => bgpWordsOf(item) === key);
  const listed = bgbGroups(bgbNeedItems()).filter((one) => one.key === key)[0];
  return listed || { key, label: key, items, count: items.length, total_minor: bgbSetFigures(items).total, guess: '' };
}
const bgwWhole = (group) => group.items.map((item) => bgbItem(item.key) || item);
/** the flags of the group's lines, read over every money-out line of the statement */
function bgwFlags(group) {
  const whole = bgwWhole(group), all = bgcAllLines(whole);
  return bgpFlags(whole, all.map(bgcDayOf).sort().pop() || '', all);
}
const bgwHas = (flags, key, codes) => (flags[key] || []).some((flag) => codes.indexOf(flag.code) >= 0);
/** the line's day is in the month chosen in the month box; no month chosen: every line */
const bgwInMonth = (item) => !bgwBoard().only || bgcDayOf(item).startsWith(bgwBoard().only);
/* the Days ticks (chart-draw-days.js, device switch cb_bank_days): a second part of the one cut, beside the month */
const bgwDaysOn = () => typeof CBDraw !== 'undefined' && !!(CBDraw.calendar && CBDraw.calendar.days && CBDraw.calendar.days.on());
const bgwDaysFit = (lines) => (bgwDaysOn() ? CBDraw.calendar.days.fit(lines, bgcDayOf, bgwBoard().days || {}, bgcShop(lines)).fit : lines);
/** the ONE cut of month and days: every list of lines in the window is read through it, so a hidden line is never ticked or added */
const bgwMonthLines = (lines) => bgwDaysFit(lines.filter(bgwInMonth));
/** the one cut on what can be added: only lines of the chosen month; flagged lines only from Suspicious, the others only outside it. Without the window: no cut. Both of bgbSets' branches go through here */
function bgwCut(items, group) {
  if (bgwBoard().win !== group.key) return items;
  const flags = bgwFlags(group), want = bgwBoard().show === 'suspicious';
  return bgwMonthLines(items).filter((item) => bgwHas(flags, item.key, BGW_HOLDS) === want);
}
/** the lines on screen under the chosen month and filter (the amount limits cut them further) */
function bgwShown(whole, flags) {
  const show = bgwBoard().show;
  const inMonth = bgwMonthLines(whole);
  if (show === 'all') return inMonth;
  return inMonth.filter((item) => bgwHas(flags, item.key, show === 'high' ? ['high'] : BGW_HOLDS));
}
/** what starts ticked: All ticks every line that is not held back; High value and Suspicious tick nothing (a held line is picked by hand) */
function bgwDefaultPicks(group) {
  if (bgwBoard().show !== 'all') return {};
  const flags = bgwFlags(group);
  return Object.fromEntries(bgbInAmount(bgwMonthLines(bgwWhole(group))).filter((item) => !bgwHas(flags, item.key, BGW_HOLDS)).map((item) => [item.key, true]));
}
/** the window has just opened on a group */
function bgwBegin() {
  const board = bgwBoard();
  Object.assign(board, { win: board.open, as: 'calendar', show: 'all', side: 'above', month: '', only: '', days: {}, daysOpen: false, weekOpen: false, calTop: 0, top: 0, odd: {}, move: 'none', seen: '', nothing: null, asked: false, ran: [], off: {} });
  board.sel = bgwDefaultPicks(bgwGroup(board.open));
}
/** the ticks All stands with: every unflagged line in view, but for those the person unticked by hand */
function bgwTicks(group, off) {
  return Object.fromEntries(Object.keys(bgwDefaultPicks(group)).filter((key) => !(off || {})[key]).map((key) => [key, true]));
}
/** the amount line or a box moved: in All the lines back in view are ticked again (Suspicious and High value keep what was picked by hand) */
function bgwRetick() {
  const board = bgwBoard();
  if (board.show === 'all') board.sel = bgwTicks(bgwGroup(board.open), board.off);
}
/** both limits set in one move: the sentence counts every tick the move hid, and the lines back in view are ticked again */
function bgwMoveLine(over, under) {
  const board = bgwBoard(), ticked = Object.keys(board.sel);
  bgbLimitSet('over', over);
  bgbLimitSet('limit', under);
  board.dropped = ticked.filter((key) => !bgbInAmount([bgbItem(key)].filter(Boolean)).length).length; /* sum-ok: a count of ticks the move hid */
  bgwRetick();
}
/** the Days ticks moved: a ticked payment now hidden is unticked and counted; in All, back in view it is ticked again unless unticked by hand */
function bgwDays(choice) {
  if (bgbPosting()) return;
  const board = bgwBoard(), group = bgwGroup(board.open), ticked = Object.keys(board.sel);
  Object.assign(board, { days: choice, odd: {}, move: 'none', seen: '', nothing: null, asked: false, top: 0, calTop: 0 });
  const shown = new Set(bgwMonthLines(bgwWhole(group)).map((item) => item.key));
  board.dropped = ticked.filter((key) => !shown.has(key)).length; /* sum-ok: a count of ticks the days hid */
  board.sel = board.show === 'all' ? bgwTicks(group, board.off) : Object.fromEntries(ticked.filter((key) => shown.has(key)).map((key) => [key, true]));
  bgwPaint();
}
/** the lines the statement was read into, before any pick */
function bgwStatedLines() {
  const page = typeof BANK_PAGE === 'undefined' ? null : BANK_PAGE, read = page && (page.parsedRaw || page.parsed);
  return (read || {}).lines || [];
}
/** the period the days are counted over: the days the statement covers, inside the chosen month when one is chosen */
function bgwDaysRange(lines) {
  const stated = bgwStatedLines().map((line) => String(line.date).slice(0, 10)).filter(Boolean);
  const days = (stated.length ? stated : lines.map(bgcDayOf)).sort(), month = bgwBoard().only;
  if (!days.length) return null;
  const range = { from: days[0], to: days[days.length - 1] };
  if (month) Object.assign(range, { from: range.from > month + '-01' ? range.from : month + '-01', to: range.to < month + '-31' ? range.to : month + '-31' });
  return range;
}
/** the Days control, shut until asked for, and the sentence that stands while something is ticked */
function bgwDaysHtml() {
  if (!bgwDaysOn()) return '';
  const part = (name, key, words, inside) => '<details class="' + name + '" data-testid="' + key + '"' + (bgwBoard()[name === 'bgw-days' ? 'daysOpen' : 'weekOpen'] ? ' open' : '') + ' data-part="' + (name === 'bgw-days' ? 'daysOpen' : 'weekOpen') + '" ontoggle="bgwDaysToggle(this.dataset.part,this.open)"><summary data-testid="' + key + '-head">' + bgbEsc(words) + '</summary>' + inside + '</details>';
  return part('bgw-days', 'bank-group-days', tx('Days'), '<div class="bgw-days-in"><div data-days-box></div>' + part('bgw-days-week', 'bank-group-days-week', tx('By day of the week'), '') + '</div>') + '<p class="bgw-days-said" data-testid="bank-group-days-said" role="status"></p>';
}
/** the weekday table stands in the chart's place while it is open (on a phone: above the chart) */
const bgwWeekOn = () => bgwDaysOn() && !!(bgwBoard().daysOpen && bgwBoard().weekOpen);
function bgwDaysToggle(which, open) {
  const board = bgwBoard();
  if (!!board[which] === open) return; /* a repaint draws an open one and reports it again */
  const before = bgwWeekOn();
  board[which] = open;
  if (before !== bgwWeekOn()) bgwPaint();
}
/** the shared part draws its ticks, sentence and weekday table into the window just painted */
function bgwDaysPaint(node, group) {
  const box = node.querySelector('[data-days-box]');
  if (!box) return;
  const part = CBDraw.calendar.days, board = bgwBoard(), whole = bgwWhole(group), shop = bgcShop(whole);
  const range = bgwDaysRange(whole), money = (values) => bgbMoney().sumMinor(values, bgbCur(), (value) => value); /* sum-ok: the lines' own amounts, added once through the money unit */
  const shown = bgbInAmount(bgwShown(whole, bgwFlags(group))), now = typeof CBShopTime !== 'undefined' ? CBShopTime.today() : '';
  part.control(box, board.days || {}, shop, bgwDays, { words: tx });
  node.querySelector('.bgw-days-said').textContent = part.sentence(board.days || {}, shop, range, { count: txn('{count} payment', '{count} payments', shown.length, {}), value: bgbAmount(bgbSetFigures(shown).total) }, { words: tx, today: now });
  if (bgwWeekOn()) part.table(node.querySelector('[data-days-table]'), whole.filter(bgwInMonth), {
    dayOf: bgcDayOf, value: (item) => item.line.debit_minor, sum: money, format: bgbAmount, shop, range, today: now, words: tx,
    /* equal shares of the total, one a day: the middle share is the average, to the nearest minor unit */
    average: (total, days) => bgbMoney().allocate({ amount_minor: total, currency: bgbCur() }, Array(days).fill(1))[Math.floor(days / 2)].amount_minor
  });
}
/** another filter: the picks, the odd lines and the sentence start again */
function bgwShow(show) {
  if (bgbPosting()) return;
  const board = bgwBoard();
  Object.assign(board, { show, odd: {}, move: 'none', seen: '', nothing: null, asked: false, top: 0, calTop: 0, month: board.only, off: {} });
  board.sel = bgwDefaultPicks(bgwGroup(board.open));
  bgwPaint();
}
/** the line pulled on the chart: the same At least / Under as the boxes, through the board's one setter */
function bgwLimits(limits) {
  if (bgbPosting()) return;
  const asText = (minor) => (minor === null || minor === undefined ? '' : String(CBUiMoney.minorToMajor(minor, bgbCur())));
  bgwMoveLine(asText(limits.atLeast), asText(limits.under));
  bgwPaint();
}
function bgwSide(side) {
  bgwBoard().side = side;
  bgwPaint();
}
/** Keep above / under the line: the same amount, the other side */
function bgwSwap() {
  const board = bgwBoard(), level = board.over || board.limit, side = board.side === 'below' ? 'above' : 'below';
  if (bgbPosting()) return;
  board.side = side;
  bgwMoveLine(side === 'above' ? level : '', side === 'below' ? level : '');
  bgwPaint();
}
/** the button: with something missing it says what, else it asks and adds */
function bgwPress(key) {
  const button = document.querySelector('#' + BGW_ID + ' [data-testid="bank-group-accept"]');
  if (!button || button.getAttribute('aria-disabled') !== 'true') return bgbAccept(key);
  bgwBoard().asked = true;
  bgwPaint();
}
/** why picked payments stay, in this window's words */
function bgwStayWords(keys, stays) {
  const left = keys.filter((key) => stays[key]), invoice = left.filter((key) => (bgbItem(key) || {}).needs === 'tax_invoice').length, other = left.length - invoice; /* sum-ok: a count of payments */
  const said = invoice ? [txn('{count} payment needs a tax invoice and stays here.', '{count} payments need a tax invoice and stay here.', invoice, {})] : [];
  if (other) said.push(txn('{count} payment has a question open and stays here.', '{count} payments have a question open and stay here.', other, {}));
  return said.join(' ');
}
const bgwPoint = (item, flags, shown) => ({ key: item.key, day: bgcDayOf(item), minor: item.line.debit_minor, held: bgwHas(flags, item.key, BGW_HOLDS), shown: shown.has(item.key) });
/** one dot a payment still waiting (of the chosen month); the two lines are read from every payment of this payee, the added ones too */
function bgwChartHtml(group, flags, lines) {
  const board = bgwBoard(), shown = new Set(lines.map((item) => item.key)), whole = bgwWhole(group);
  const basis = bgcAllLines(whole).filter((item) => bgpWordsOf(item) === group.key);
  const minor = (text) => (String(text).trim() ? bulkLimitMinor(text) : null);
  return CBDraw.control(bgwMonthLines(whole).map((item) => bgwPoint(item, flags, shown)), {
    id: 'bank-group', limits: { atLeast: minor(board.over), under: minor(board.limit) }, side: board.side, month: board.only ? '' : board.month, seen: board.seen,
    basis: basis.map((item) => bgwPoint(item, flags, shown)), format: bgbAmount, codes: { side: 'BKS014-C37', line: 'BKS014-C37' },
    onLimits: bgwLimits, onSide: bgwSide, onDay: bgwDay
  });
}
/** a dot pressed: its day is outlined on the calendar and its lines are brought into view */
function bgwDay(day) {
  bgcJump = day;
  bgcSet('seen', day);
}
/** All · High value · Suspicious, and the month to show (all months, or one) */
function bgwFiltersHtml(lines) {
  const board = bgwBoard(), busy = bgbPosting() ? ' disabled' : '';
  const press = (show, words) => '<button data-cbsid="BKS014-C36" type="button" class="seg2-btn" data-testid="bank-group-show" data-show="' + show + '" aria-pressed="' + (board.show === show) + '" onclick="bgwShow(this.dataset.show)"' + busy + '>' + bgbEsc(words) + '</button>';
  const months = [...new Set(lines.map((item) => bgcDayOf(item).slice(0, 7)).concat(board.only || []))].sort();
  const name = (month) => CBLocale.date(Date.parse(month + '-01T00:00:00Z'), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const pick = '<select data-cbsid="BKS014-C36" data-testid="bank-group-month" aria-label="' + bgbEsc(tx('Month')) + '" onchange="bgwMonth(this.value)"><option value="">' + bgbEsc(tx('All months')) + '</option>' +
    months.map((month) => bgbOption(month, board.only, name(month))).join('') + '</select>';
  const side = '<button data-cbsid="BKS014-C37" type="button" class="bks-btn" data-testid="bank-group-side" onclick="bgwSwap()"' + busy + '>' + bgbEsc(board.side === 'below' ? tx('Keep under the line') : tx('Keep above the line')) + '</button>';
  const show = '<div class="bgb-views" role="group" aria-label="' + bgbEsc(tx('Show')) + '">' + press('all', tx('All')) + press('high', tx('High value')) + press('suspicious', tx('Suspicious')) + '</div>';
  return show + side + bgbBoxesHtml() + pick;
}
/** while lines are being added to the open window only the bar moves: a whole redraw for each part of the run is what held the page (Athi, 25 Dec) */
const bgwRunning = () => !!(bgwBoard().win && bgbPosting() && (bgwBoard().ran || []).length);
/** the bar and its words drawn again where they stand; false when the window has none yet */
function bgwProgressPaint() {
  const node = document.querySelector('#' + BGW_ID + ' [data-testid="bank-group-progress"]');
  if (node) node.outerHTML = bgwProgressHtml();
  return !!node;
}
/** a run starts: the window is left as drawn (drawing it again took a second), its controls are shut off and the bar is put at the foot */
function bgwStart() {
  const node = document.getElementById(BGW_ID), foot = node && node.querySelector('.bgw-foot');
  if (!foot) return;
  node.querySelectorAll('button, input, select').forEach((control) => { control.disabled = true; });
  if (!bgwProgressPaint()) foot.insertAdjacentHTML('afterbegin', bgwProgressHtml());
}
/** during a run a paint asked for is the bar alone */
const bgwOnlyBar = () => bgwRunning() && bgwProgressPaint();
/** where the foot was scrolled to, and back (the finished window has no foot) */
const bgwFootAt = (node) => { const foot = node.querySelector('.bgw-foot'); return foot ? foot.scrollTop : 0; };
const bgwFootTo = (node, top) => { const foot = node.querySelector('.bgw-foot'); if (foot) foot.scrollTop = top; };
/** the words of a view in which nothing can be ticked */
const bgwHeldWords = (count) => txn('This one is held.', 'These {count} are held.', count, {});
/** how many lines the view shows when every one of them is held, else 0: then there is nothing to tick here */
function bgwDead(lines, held) {
  return lines.length && lines.every((item) => held[item.key]) ? lines.length : 0;
}
/** a view with nothing to tick says so, with the way on */
function bgwDeadHtml() {
  const count = bgwBoard().dead;
  if (!count) return '';
  return '<div class="bgw-held" role="status" data-testid="bank-group-held">' + bgbEsc(bgwHeldWords(count)) + ' <button data-cbsid="BKS014-C36" type="button" class="bks-btn" data-testid="bank-group-held-see" data-show="suspicious" onclick="bgwShow(this.dataset.show)">' + bgbEsc(tx('Look at them and authorise')) + '</button></div>';
}
/** how many only went to the owner, in words */
const bgwSentWords = (count) => txn('{count} payment sent to the owner to approve.', '{count} payments sent to the owner to approve.', count, {});
/** "in the books" is said only when every payment of this payee on the statement is: one may wait elsewhere (guessed, sent to the owner) */
function bgwDoneWords(group) {
  const results = bulkSheet().ctl.view().results || {}, mine = bgcAllLines([]).filter((item) => bgpWordsOf(item) === group.key);
  if (mine.length && mine.every((item) => bgwInBooks(item, results[item.key]))) return txf('All payments of {name} are in the books.', { name: group.label });
  const sent = mine.filter((item) => results[item.key] && results[item.key].held).length; /* sum-ok: a count of lines */
  const left = typeof bulkLeft === 'function' ? mine.filter((item) => bulkLeft()[item.key] && !bgwInBooks(item, results[item.key])).length : 0; /* sum-ok: a count of lines */
  if (left) return txn('{count} payment is left for you.', '{count} payments are left for you.', left, {}); /* never "nothing is left" after a run that left lines */
  return [txf('Nothing of {name} is left under Needs you.', { name: group.label }), sent ? bgwSentWords(sent) : ''].filter(Boolean).join(' ');
}
/** no payment of this payee waits here: said in the middle, with the one way back */
function bgwDoneHtml(group) {
  if (group.items.length) return '';
  return '<div class="bgw-done" role="status" data-testid="bank-group-done"><b>' + bgbEsc(bgwDoneWords(group)) + '</b><button data-cbsid="CMP005" type="button" class="bkp-pri" data-testid="bank-group-back" onclick="bgwClose()">' + bgbEsc(tx('Back to Bank')) + '</button></div>';
}
/** a grey tick pressed: why this line is held, and where it is added */
function bgwWhyHeld(key) {
  const flags = bgwFlags(bgwGroup(bgwBoard().open)), why = (flags[key] || []).filter((flag) => BGW_HOLDS.indexOf(flag.code) >= 0).map(bgcFlagWords).join('; ');
  toast(txf('Held: {why}. Add it from Suspicious.', { why }));
}
/** in the books: never a line that only went to the owner to approve (its result is ok and held) */
const bgwInBooks = (item, result) => !(result && result.held) && bgtIsDone(item, result);
/** what a finished run did: how many it added, and whether some went to the owner instead */
function bgwRanWords(keys, results) {
  const done = keys.filter((key) => results[key] && results[key].ok && !results[key].held).length, sent = keys.filter((key) => results[key] && results[key].held).length; /* sum-ok: a count of lines */
  const added = done || !sent ? txn('{count} payment added.', '{count} payments added.', done, {}) : '';
  return [added, sent ? bgwSentWords(sent) : ''].filter(Boolean).join(' ');
}
/** while a run adds lines: how far it is; after it: how many it added */
function bgwProgressHtml() {
  const keys = bgwBoard().ran || [];
  if (!keys.length) return '';
  const results = bulkSheet().ctl.view().results || {}, done = keys.filter((key) => results[key] && results[key].ok).length; /* sum-ok: a count of lines */
  const words = bgbPosting() ? txf('Adding {done} of {total}…', { done, total: keys.length }) : bgwRanWords(keys, results);
  const bar = bgbPosting() && typeof ui !== 'undefined' ? ui.progress.bar({ label: words, now: done, max: keys.length }) : '';
  return '<div class="bulk-chips bgw-progress" role="status" data-testid="bank-group-progress">' + bgbEsc(words) + bar + '</div>';
}
/** the left of the bottom row: what the button would add, and how many are held back */
function bgwSummaryHtml(group, flags) {
  const figures = bgbSetFigures(bgbSets(group).rest), held = bgwMonthLines(bgwWhole(group)).filter((item) => bgwHas(flags, item.key, BGW_HOLDS)).length; /* sum-ok: a count of payments */
  const words = [txf('{count} to accept', { count: figures.count }), bgbAmount(figures.total), txf('{count} held as suspicious', { count: held })];
  return '<b class="bgw-sum" data-testid="bank-group-summary" aria-live="polite">' + bgbEsc(words.join(' · ')) + '</b>';
}
/** the finished window: its name, Close, the sentence; no chart, no calendar, no answer row */
function bgwDoneBox(group, done) {
  const close = '<button data-cbsid="CMP005" type="button" class="bks-btn" data-testid="bank-group-close" onclick="bgwClose()">' + bgbEsc(tx('Close')) + '</button>';
  return '<div class="bgw-box" data-testid="bank-group-window"><div class="bgw-head"><span class="grow"><b data-testid="bank-group-title">' + bgbEsc(group.label) + '</b></span>' + close + '</div>' + done + (typeof bgbLeftHtml === 'function' ? bgbLeftHtml() : '') + '</div>';
}
/** a month as the statement itself prints it, the whole account: opens, in, out, closes. null (no line) when a line of the month has no printed balance, or opens + in - out is not closes */
function bgwStatement(parsed, month) {
  const lines = ((parsed || {}).lines || []).filter((line) => month && String(line.date).startsWith(month));
  if (!lines.length || lines.some((line) => !Number.isSafeInteger(line.balance_minor) || line.amount_missing)) return null;
  const first = lines[0], opens = first.balance_minor - (first.credit_minor || 0) + (first.debit_minor || 0); /* sum-ok: the balance printed before the month's first line, as the reader works the opening */
  const side = (field) => CBDraw.calendar.months(lines, { day: (line) => String(line.date).slice(0, 10), value: (line) => line[field] || 0, sum: (values) => bgbMoney().sumMinor(values, bgbCur(), (value) => value) })[0].total; /* sum-ok: the calendar's own month total, through the money unit */
  const figures = { opens, in: side('credit_minor'), out: side('debit_minor'), closes: lines[lines.length - 1].balance_minor };
  return figures.opens + figures.in - figures.out === figures.closes ? figures : null; /* sum-ok: a check against the printed balance, no figure comes out of it */
}
/** the one line over the panes when a month is chosen; in all months it does not stand */
function bgwStatementHtml() {
  const month = bgwBoard().only, page = typeof BANK_PAGE === 'undefined' ? null : BANK_PAGE, read = page && (page.parsedRaw || page.parsed), found = bgwStatement(read, month);
  if (!found) return '';
  const words = Object.fromEntries(Object.entries(found).map(([name, minor]) => [name, bgbAmount(minor)]));
  words.month = CBLocale.date(Date.parse(month + '-01T00:00:00Z'), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return '<div class="bgw-statement" data-testid="bank-group-statement">' + bgbEsc(txf('Statement, {month}, whole account: opens {opens}, in {in}, out {out}, closes {closes}', words)) + '</div>';
}
/** a chosen month with nothing left in it (all added): one sentence and the way on, in place of two empty panes; else '' */
function bgwEmptyMonthHtml(group) {
  const month = bgwBoard().only, inMonth = bgwWhole(group).filter(bgwInMonth);
  if (inMonth.length && !bgwMonthLines(bgwWhole(group)).length) {
    return '<div class="bgw-held" role="status" data-testid="bank-group-no-days">' + bgbEsc(tx('No payments on the days chosen.')) + ' <button data-cbsid="BKS014-C36" type="button" class="bks-btn" data-testid="bank-group-all-days" onclick="bgwDays({})">' + bgbEsc(tx('All days')) + '</button></div>';
  }
  if (!month || inMonth.length) return '';
  const name = CBLocale.date(Date.parse(month + '-01T00:00:00Z'), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return '<div class="bgw-held" role="status" data-testid="bank-group-empty-month">' + bgbEsc(txf('Nothing left in {month}.', { month: name })) +
    ' <button data-cbsid="BKS014-C36" type="button" class="bks-btn" data-testid="bank-group-all-months" onclick="bgwMonth(\'\')">' + bgbEsc(tx('All months')) + '</button></div>';
}
/** the whole window: head and filters stay, the chart under them, the two panes scroll, the answer stays at the foot */
function bgwHtml(group) {
  bgbHoldLeave();
  const board = bgwBoard(), flags = bgwFlags(group), whole = bgwWhole(group);
  const done = bgwDoneHtml(group);
  if (done) return bgwDoneBox(group, done);
  const lines = bgbOrdered(bgbInAmount(bgwShown(whole, flags))), figures = bgbSetFigures(lines);
  board.held = Object.fromEntries(whole.filter((item) => (board.show !== 'suspicious' && bgwHas(flags, item.key, BGW_HOLDS))).map((item) => [item.key, true]));
  board.noAll = board.show === 'suspicious';
  board.dead = bgwDead(lines, board.held);
  const title = '<b data-testid="bank-group-title">' + bgbEsc(group.label) + '</b> <small>' + bgbEsc(txn('{count} payment', '{count} payments', figures.count, {}) + ' · ' + bgbAmount(figures.total)) + '</small>';
  const close = '<button data-cbsid="CMP005" type="button" class="bks-btn" data-testid="bank-group-close" onclick="bgwClose()"' + (bgbPosting() ? ' disabled' : '') + '>' + bgbEsc(tx('Close')) + '</button>';
  return '<div class="bgw-box" data-testid="bank-group-window"><div class="bgw-head"><span class="grow">' + title + '</span>' + close + '</div>' +
    '<div class="bgw-filters">' + bgwFiltersHtml(whole) + bgbChipsHtml(bgwMonthLines(whole), lines) + bgwDaysHtml() + '</div>' + bgwStatementHtml() +
    (bgwWeekOn() ? '<div class="bgw-week" data-days-table></div>' : '') + '<div class="bgw-chart' + (bgwWeekOn() ? ' bgw-away' : '') + '" data-testid="bank-group-chart">' + bgwChartHtml(group, flags, lines) + '</div>' +
    '<div class="bgw-mid">' + (bgwEmptyMonthHtml(group) || bgcOpenHtml(lines, bgbLineHtml, board, '', { html: bgbSortHtml(), whole, bare: true })) + '</div>' +
    '<div class="bgw-foot">' + bgwSummaryHtml(group, flags) + bgwDeadHtml() + bgwProgressHtml() + (typeof bulkQuestionHtml === 'function' ? bulkQuestionHtml() : '') + bgbLeftHtml() + '<div class="bgw-answer">' + bgbActionsHtml(group, bulkChart()) + '</div></div></div>';
}
/** what a repaint must not lose: the control that had the keyboard */
function bgwFocused(node) {
  const active = document.activeElement;
  if (!active || !node.contains(active)) return '';
  if (active.id) return '#' + CSS.escape(active.id);
  if (!active.dataset.testid) return '';
  const mark = ['key', 'show', 'sort', 'all'].filter((name) => active.dataset[name] !== undefined).map((name) => '[data-' + name + '="' + CSS.escape(active.dataset[name]) + '"]').join('');
  return '[data-testid="' + active.dataset.testid + '"]' + mark;
}
/** a toast behind a modal window is not seen: the page's toast box rides in the window while it is open */
function bgwToast(into) {
  const host = document.getElementById('toast');
  if (host && host.parentNode !== into) into.appendChild(host);
}
/** the window's own dialog: never the page's shared sheet, so a question or another sheet does not replace it */
function bgwNode() {
  let node = document.getElementById(BGW_ID);
  if (!node) {
    node = document.createElement('dialog');
    node.id = BGW_ID;
    node.className = 'bgw';
    node.setAttribute('aria-label', tx('Payments of one payee'));
    node.addEventListener('keydown', bgwKeydown);
    node.addEventListener('cancel', (event) => { event.preventDefault(); bgwClose(); });
    node.addEventListener('close', () => { if (bgwBoard().win && !node.open) bgwClose(); });
    node.addEventListener('click', (event) => { if (event.target === node) bgwClose(); });
    window.addEventListener('popstate', bgwClose);
    document.body.appendChild(node);
  }
  return node;
}
/** Escape closes the window, here and nowhere else (a question above it has the keys to itself: it is its own dialog) */
function bgwKeydown(event) {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  bgwClose();
}
/** the page's message box is moved out before the window is redrawn, so it is not wiped */
function bgwKeepToast(node) {
  const toastBox = document.getElementById('toast');
  if (toastBox && node.contains(toastBox)) document.body.appendChild(toastBox);
}
/** draw the window for the open group, or take it away */
function bgwPaint() {
  if (typeof bwnOn === 'function' && bwnOn()) return; /* bankwin: no window of its own, and the run's lines (ran) are the new window's to say */
  const board = bgwBoard();
  if (!board.open || !bgwOn()) return bgwShut();
  if (bgwOnlyBar()) return;
  if (board.win !== board.open) bgwBegin();
  board.as = 'calendar'; /* what is posted follows the picks (bgcPicking): the window never paints in any other form */
  const node = bgwNode(), focused = bgwFocused(node), footTop = bgwFootAt(node);
  node.dataset.show = board.show;
  bgwKeepToast(node);
  node.innerHTML = bgwHtml(bgwGroup(board.open));
  if (!node.open) node.showModal();
  bgwDaysPaint(node, bgwGroup(board.open));
  bgwToast(node);
  bgwFootTo(node, footTop);
  const back = focused ? node.querySelector(focused) : null;
  if (back) back.focus({ preventScroll: true });
  queueMicrotask(() => bgwTie(node));
}
/** the board painted: the window follows it */
const bgwLater = () => { if (typeof document !== 'undefined' && typeof queueMicrotask === 'function') queueMicrotask(bgwPaint); };
/** take the window away and give the keyboard back to the group's Open button */
function bgwShut() {
  const board = typeof GROUP_BOARD === 'undefined' ? null : bgwBoard();
  const node = document.getElementById(BGW_ID), key = board && board.win;
  if (board) Object.assign(board, { win: '', held: null, dead: 0, noAll: false, show: 'all', only: '', ran: [] });
  if (!node || !node.open) return;
  bgwToast(document.body);
  node.close();
  node.innerHTML = '';
  const opener = [...document.querySelectorAll('[data-testid="bank-group-open"]')].find((one) => one.dataset.group === key);
  if (opener) opener.focus({ preventScroll: true });
}
/** close: not while lines are being added; an answer not yet accepted is asked about first (filters and ticks are not work) */
function bgwClose() {
  if (!bgwBoard().win) return;
  if (bgbPosting()) return bgwPaint();
  const out = () => { const open = bgwBoard().open; bgwShut(); if (open) bgbToggle(open); };
  if (bgbMoved() && typeof CBUnsaved !== 'undefined' && CBUnsaved.leave) return CBUnsaved.leave(out, bgwPaint);
  out();
}
/** the confirm of a held line says so: what is authorised, line by line, with why it was held */
function bgwConfirm(group, keys, waits) {
  if (bgwBoard().show !== 'suspicious' && !bgwBoard().authorise) return null;
  const flags = bgwFlags(group);
  const rows = keys.filter((key) => !waits[key]).map((key) => { const item = bgbItem(key); return '<li>' + bgbEsc(bkDate(item.line.date) + ' ' + bgbAmount(item.line.debit_minor) + ': ' + (flags[key] || []).map(bgcFlagWords).join('; ')) + '</li>'; });
  return { title: tx('Authorise and add?'), yes: tx('Yes, authorise and add'), extra: '<ul data-testid="bank-group-authorise">' + rows.join('') + '</ul>' };
}
/** the words on the button that adds */
const bgwAcceptWords = (count) => (bgwBoard().show === 'suspicious' ? tx('Authorise and add') : txf('Accept {count}', { count }));
/** after the question is answered No, the keyboard goes back to the button */
function bgwFocusAccept() {
  const button = document.querySelector('#' + BGW_ID + ' [data-testid="bank-group-accept"]');
  if (button) button.focus({ preventScroll: true });
}
/** the month at the top of a pane: of the calendar's month tables, or of the list's rows */
function bgwMonthAtTop(pane, selector, monthOf) {
  const edge = pane.getBoundingClientRect().top + 24;
  const first = [...pane.querySelectorAll(selector)].find((one) => one.getBoundingClientRect().bottom > edge);
  return first ? monthOf(first) : '';
}
/** bring a pane to a month (its first table or its first row) */
function bgwScrollTo(pane, target) {
  if (target) pane.scrollTop += target.getBoundingClientRect().top - pane.getBoundingClientRect().top;
}
/** the chart alone is drawn again (its month box moved) */
function bgwChartAgain(node) {
  const board = bgwBoard(), group = bgwGroup(board.open), flags = bgwFlags(group);
  const host = node.querySelector('.bgw-chart');
  if (host) host.innerHTML = bgwChartHtml(group, flags, bgbInAmount(bgwShown(bgwWhole(group), flags)));
}
/** one pane was scrolled to another month: the other pane and the chart follow. In amount order the list is not in month order, so it stays */
function bgwFollow(node, from, month) {
  const board = bgwBoard();
  if (!month || month === board.month || (bgwLeading && bgwLeading !== from)) return;
  bgwLeading = from;
  clearTimeout(bgwLeadTimer);
  bgwLeadTimer = setTimeout(() => { bgwLeading = ''; }, 300);
  board.month = month;
  const calendar = node.querySelector('.bgc-cal'), list = node.querySelector('[data-testid="bank-group-list"]');
  if (from !== 'calendar') bgwScrollTo(calendar, calendar.querySelector('[data-cbcal-month="' + month + '"]'));
  if (from !== 'list' && board.sort === 'date') bgwScrollTo(list, list.querySelector('[data-day^="' + month + '"]'));
  bgwChartAgain(node);
}
/** tie the two panes of a freshly drawn window */
function bgwTie(node) {
  const board = bgwBoard(), calendar = node.querySelector('.bgc-cal'), list = node.querySelector('[data-testid="bank-group-list"]');
  if (!calendar || !list) return;
  calendar.scrollTop = board.calTop || 0;
  calendar.onscroll = () => { board.calTop = calendar.scrollTop; bgwFollow(node, 'calendar', bgwMonthAtTop(calendar, '[data-cbcal-month]', (table) => table.dataset.cbcalMonth)); };
  list.addEventListener('scroll', () => { if (board.sort === 'date') bgwFollow(node, 'list', bgwMonthAtTop(list, '[data-day]', (row) => row.dataset.day.slice(0, 7))); });
}
/** the month box: that month's lines and no others, or all months again; the picks start again as for another filter */
function bgwMonth(month) {
  if (bgbPosting()) return;
  bgwBoard().only = month;
  bgwShow(bgwBoard().show);
}
if (typeof module !== 'undefined') module.exports = { bgwTicks, bgwRanWords, bgwDoneHtml, bgwDead, bgwRunning, bgwCut, bgwShown, bgwMonthLines, bgwChartHtml, bgwEmptyMonthHtml, bgwStatement, bgwDefaultPicks, bgwHas, BGW_HOLDS };
