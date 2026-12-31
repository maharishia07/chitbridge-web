/* app/books-ledger-window.js — one ledger's entries in a WINDOW over the Ledgers page: the control chart of one side, the calendar beside its lines, both sides' totals at the foot (LW25-32 and 36, 25 Dec 2026).
 * OWNS      CBLedgerWindow.open(code, from, to) · the side switch (Money out / Money in on a cash or bank ledger, Debit / Credit on every other) · the foot
 *           One row on top (top-row.js): Group, Filters, Close, then a chip for each thing chosen; what they keep is books-ledger-window-narrow.js, the days shown books-ledger-window-period.js, one line of the list books-ledger-window-rows.js
 *           The list is ordered by its own fixed headings (sort-heads.js); a pressed day keeps that day, with its chip
 *           Group by day, weekday, month or customer from the Group button of top-row.js (switch word ledgergroup; kept on the device, cb_lw_group): a group is one line with its number of entries and total, a press opens its entries
 * HOST      another list in this window says only what differs (bank-window.js: its own ticks, rows and foot); a host marked `plain` keeps the ledger's own look (books-analytics.js). `areas` = the Area menu at the start of the top row
 * CALLED BY books-analytics.js · cap-books-focus.js: the ledger box's own open button, only with bookForm('ledgerwin') on; tests e2e/books-ledger-window.test.cjs
 * FLOW      bkDrillReadAll(account) ──▶ sides ──▶ chart (CBDraw.control) + calendar (CBDraw.calendar) + lines, tied by day ──▶ foot
 * ⭐ SCREEN ONLY: nothing is posted or saved here; another list (list(), a view with a host) brings its own ticks and foot (bank-window.js). Every figure is the server's line or the server's closing balance; sums go through CBMoney.
 * CARD      14-accounting/books
 * ID        BKS032
 * OWNER     cb-finance
 * RISK      ui (read only)
 */
'use strict';
(function (root) {
  var ID = 'lw_sheet';
  /* cash and bank ledgers, as the page's own kural names them */
  var CASH_CODE = /^1[45]/;
  var START = { only: 'all', over: '', under: '', side: 'above', sort: 'date', seen: '', day: '', from: '', to: '', group: '', days: null };
  var GROUP_KEY = 'cb_lw_group';
  var GROUPS = ['day', 'weekday', 'month', 'party'];
  /* what is open now: the reply, which side, and what the person narrowed it to */
  var view = null, waysSet = false;

  var wording = function (text) { return root.tx(text); };
  var fill = function (text, values) { return root.txf(text, values); };
  var escape = function (text) { return root.esc(String(text === null || text === undefined ? '' : text)); };
  var moneyUnit = function () { return root.CBMoney || require('../engine/money.js'); };
  var amount = function (minor) { return root.bkMoney(minor, view.currency); };

  /** the two sides of a ledger, in the words its kind uses: money out first on a cash or bank ledger, debit first elsewhere */
  function sidesOf(code) {
    var bank = CASH_CODE.test(String(code));
    var debit = { key: 'dr', field: 'dr_minor', words: bank ? 'Money in' : 'Debit' };
    var credit = { key: 'cr', field: 'cr_minor', words: bank ? 'Money out' : 'Credit' };
    return bank ? [credit, debit] : [debit, credit];
  }

  /** the lines of one side, each with its own amount and a key of its own */
  function linesOf(reply, side) {
    if (reply.entries) return reply.entries;
    return (reply.lines || []).map(function (line, at) { return { key: String(at), day: String(line.date).slice(0, 10), minor: Number(line[side.field]) || 0, line: line }; })
      .filter(function (entry) { return entry.minor > 0; });
  }

  /** the side with more entries (the first one when they are equal) */
  function openSide(reply, sides) {
    return linesOf(reply, sides[1]).length > linesOf(reply, sides[0]).length ? sides[1] : sides[0];
  }

  /** the lines that share a day, an amount and the same words with another line of this side (bank-groups.js bgpFlags, code dup) */
  function twins(lines) {
    var items = lines.map(function (entry) { return { key: entry.key, line: { date: entry.day, debit_minor: entry.minor, narration: entry.line.what || '' } }; });
    var flags = root.bgpFlags(items, '', items);
    var out = {};
    Object.keys(flags).forEach(function (key) { if (flags[key].some(function (flag) { return flag.code === 'dup'; })) out[key] = true; });
    return out;
  }

  /** what narrows and orders the lines has its own file */
  var narrow = function () { return root.CBLedgerNarrow || require('./books-ledger-window-narrow.js'); };
  var topPart = function () { return root.CBTopRow || (typeof require === 'function' ? require('./top-row.js') : null); };
  var typed = function (text) { return narrow().typed(text, view.currency); };
  var shownLines = function (lines, state, dup) { return narrow().shown(lines, state, dup, view.currency); };
  var period = function () { return root.CBLedgerPeriod || require('./books-ledger-window-period.js'); };

  var linePart = function () { return root.CBLedgerRows || require('./books-ledger-window-rows.js'); };
  var total = function (lines) { return moneyUnit().sumMinor(lines, view.currency, function (entry) { return entry.minor; }); }; /* sum-ok: the server's own line amounts, added once through the money unit */

  /** one press button of a row of choices */
  function press(code, testid, data, on, words) {
    return '<button data-cbsid="' + code + '" type="button" class="seg2-btn" data-testid="' + testid + '" ' + data + ' aria-pressed="' + on + '" onclick="CBLedgerWindow.press(this.dataset)">' + escape(words) + '</button>';
  }

  /** a day from the one date helper: 'short' in rows (02 Jan 27), 'full' in the title; a page without the written forms keeps the shop's own order */
  function dayWords(value, form) {
    return typeof root.shopDay === 'function' ? root.shopDay(value, form) : root.bkDate(value);
  }

  /** the title, then Group, Filters and Close on the same row (rowHtml is the shared top row) */
  function headHtml(rowHtml) {
    var account = view.reply.account || {}, range = period().span(view);
    var days = fill('{from} to {to}', { from: dayWords(range.from, 'full'), to: dayWords(range.to, 'full') }), title = view.host ? view.host.title : view.code + ' ' + (account.name || '');
    var whose = root.CBBooksSheet && root.CBBooksSheet.line ? root.CBBooksSheet.line(days, view.currency) : days; /* business · period · currency */
    if (view.host) whose = view.host.whose;
    return '<div class="bgw-head lw-top lw-bar"><span class="lw-title"><b data-testid="ledger-window-title">' + escape(title) + '</b> <small data-testid="ledger-window-whose">' + escape(whose) + '</small></span>' + turnHtml() + rowHtml +
      '<button data-cbsid="CMP005" type="button" class="bks-btn lw-close" data-testid="ledger-window-close" data-what="close" onclick="CBLedgerWindow.press(this.dataset)">' + escape(wording('Close')) + '</button></div>';
  }

  var groupable = function () { return typeof root.bookForm === 'function' && root.bookForm('ledgergroup'); };
  /** the grouping in force: none with the switch off, and none when not every entry of the period was read (a total from a part would be wrong) */
  var grouping = function () { return groupable() && !(view.reply && view.reply.next) && !flat() ? view.state.group : ''; };
  /** one day kept, or one month grouped by month: the entries stand as they are */
  function flat() {
    if (view.state.day) return true;
    var range = view.state.group === 'month' && view.from ? period().span(view) : null;
    return !!range && range.from.slice(0, 7) === range.to.slice(0, 7);
  }
  /** the grouping chosen on this device */
  function keptGroup() {
    var saved = typeof root.cbStoreRead === 'function' ? root.cbStoreRead(GROUP_KEY, '', { where: 'books-ledger-window', root: root }) : '';
    return GROUPS.indexOf(saved) >= 0 ? saved : '';
  }
  function keepGroup(value) {
    try { root.localStorage.setItem(GROUP_KEY, value); } catch (failure) { if (root.cbQuiet) root.cbQuiet('ledger-window:group', failure); /* a shut store: the choice lasts while the window is open */ }
  }

  /** who the group is named after, in the ledger's own kind */
  function partyWord() {
    var nature = ((view.reply && view.reply.account) || {}).nature;
    if (nature === 'income') return 'Customer';
    return nature === 'expense' ? 'Supplier' : 'Name';
  }

  /** the lines in groups (books-ledger-window-narrow.js), each with its own total */
  var groupsOf = function (lines, by, sort) { return narrow().groupsOf(lines, by, sort, total); };

  /** the groups of the lines shown: one line each, its entries under it when open (a group holding the chosen day opens by itself) */
  function groupsHtml(shown, dup, by) {
    view.groups = groupsOf(shown, by, view.state.sort);
    return view.groups.map(function (group, at) {
      var chosen = view.opened[group.key];
      group.open = chosen === undefined ? group.lines.some(function (entry) { return entry.day === view.state.seen; }) : chosen;
      return '<button data-cbsid="BKS014-C36" type="button" class="lw-group" data-testid="ledger-window-group" data-what="fold" data-value="' + at + '" aria-expanded="' + group.open + '" onclick="CBLedgerWindow.press(this.dataset)"><b>' +
        escape(narrow().groupTitle(group, by, dayWords)) + '</b><small>' + escape(root.txn('{count} entry', '{count} entries', group.lines.length, {})) + '</small><span class="num">' + escape(amount(group.minor)) + '</span></button>' +
        (group.open ? group.lines.map(function (entry) { return rowHtml(entry, dup); }).join('') : '');
    }).join('');
  }

  /** the Group menu; when the period was not read whole, none (groupSaidHtml says why) */
  function groupMenus() {
    if (!groupable() || view.reply.next) return [];
    var options = [['', wording('Not grouped')], ['day', wording('Day')], ['weekday', wording('Weekday')], ['month', wording('Month')], ['party', wording(partyWord())]];
    return [{ key: 'group', testid: 'ledger-window-group-by', label: wording('Group'), value: view.state.group, options: view.host && !view.host.plain ? options.slice(0, 4) : options }];
  }
  var groupSaidHtml = function () { return groupable() && view.reply.next ? '<span class="bd-why" data-testid="ledger-window-nogroup">' + escape(wording('Too many entries to group here. Choose a shorter period.')) + '</span>' : ''; };

  /** the groups' own name for their heading */
  var groupWord = function (by) { return { day: 'Day', weekday: 'Weekday', month: 'Month', party: partyWord() }[by] || ''; };
  /** what the shared row is drawn from: Group and Filters, and a chip for each thing chosen */
  function topContext() {
    return { state: view.state, currency: view.currency, amount: amount, whenHtml: period().whenHtml(view), when: period().words(view, dayWords), day: view.state.day ? dayWords(view.state.day, 'full') : '' };
  }
  /** always on the top line, over the chart, the calendar and the list: each side with its count for the days shown (one with none stays pressable), and the month before and after; a host's own list has neither */
  function turnHtml() {
    if (view.host && !view.host.plain) return '';
    var range = period().span(view);
    var sides = view.sides.length > 1 ? view.sides.map(function (side) {
      return press('BKS014-C36', 'ledger-window-side', 'data-what="ledger" data-value="' + side.key + '"', side.key === view.side.key, wording(side.words) + ' · ' + period().inSpan(linesOf(view.reply, side), range).length);
    }).join('') : '';
    return '<span class="lw-turn">' + (sides ? '<span class="lw-sides" role="group" aria-label="' + escape(wording('Side')) + '">' + sides + '</span>' : '') + period().stepHtml(view) + '</span>';
  }
  /** Group and Filters, for the head's row */
  function rowOnTopHtml(context) {
    return topPart() ? topPart().html({ testid: 'ledger-window-top', menus: (view.areas ? [view.areas.menu] : []).concat(groupMenus(), narrow().menus(context)) }) : '';
  }
  /** the chips under the head, and why something is not there: nothing when there is nothing to say */
  function chipsHtml(context) {
    var chosen = narrow().chips(context);
    var row = chosen.length && topPart() ? topPart().html({ testid: 'ledger-window-chips', chips: chosen }) : '';
    var failed = view.failed ? '<span class="bd-why" role="status" data-testid="ledger-window-readfail">' + escape(view.failed) + '</span>' : '';
    var reading = view.reading ? '<span class="bd-why" role="status">' + escape(wording('Reading the entries…')) + '</span>' : '';
    var said = row + failed + reading + groupSaidHtml();
    return said ? '<div class="lw-chips">' + said + '</div>' : '';
  }

  /** one dot an entry of this side; the usual and limit lines are read from every entry of the side (no limit under 20) */
  function chartHtml(all, shown) {
    if (view.host && !view.host.plain && all.length < 3) return '';
    var drawn = {}, host = view.host;
    shown.forEach(function (entry) { drawn[entry.key] = true; });
    var point = function (entry) { return { key: entry.key, day: entry.day, minor: entry.minor, held: !!host && !!host.held && host.held(entry.key), shown: !!drawn[entry.key] && (!host || !host.on || host.on(entry.key)) }; };
    var state = view.state;
    var range = period().span(view);
    return '<div class="bgw-chart" data-testid="ledger-window-chart">' + root.CBDraw.control(period().inSpan(all, range).map(point), {
      id: 'ledger-window', plain: !host || !!host.plain, from: range.from, to: range.to, onMonth: seeMonth, limits: { atLeast: typed(state.over), under: typed(state.under) }, side: state.side, seen: state.seen, basis: all.map(point), format: amount,
      codes: { side: 'BKS014-C37', line: 'BKS014-C37' }, onLimits: onLimits, onSide: onSide, onDay: seeDay
    }) + '</div>';
  }

  /** the calendar of the lines shown, one day one total */
  function calendarHtml(shown) {
    var week = typeof root.bgcWeek === 'function' ? root.bgcWeek() : {}, host = view.host;
    return root.CBDraw.calendar(shown, Object.assign(week, {
      id: 'ledger-window', day: function (entry) { return entry.day; }, value: function (entry) { return entry.minor; },
      sum: function (values) { return moneyUnit().sumMinor(values, view.currency, function (value) { return value; }); }, /* sum-ok: the server's own amounts, added once through the money unit */
      format: amount, short: function (minor) { return root.CBLocale.number(root.CBUiMoney.minorToMajor(minor, view.currency), { maximumFractionDigits: 0 }); },
      count: function (count) { return root.txn('{count} entry', '{count} entries', count, {}); }, words: wording, seen: view.state.seen, selected: view.state.day ? [view.state.day] : [], codes: { day: 'BKS014-C32' }, onPick: function (day) { seeDay(day); } /* the calendar hands the day's entries as well: they are no line's key */
    }, host && host.calendar ? host.calendar() : {})) + (host && host.note ? host.note() : ''); /* a host's own marks, through the calendar's options */
  }

  /** one line of the list (books-ledger-window-rows.js), with this window's amount and day words */
  var rowHtml = function (entry, dup) { return linePart().rowHtml(view, entry, dup, { amount: amount, dayWords: dayWords }); };

  /** a line pressed does what it does in the T-account (cap-books-taccount.js bkTPress): a chit opens on the page, so the window shuts first; an entry opens under its line */
  function linePressed(row) {
    if (row.dataset.chit) close();
    else linePart().lightDay(view, row.dataset.day, ID);
    root.bkTPress(row);
  }

  /** the foot: this list's own (a host), else the ledger's (books-ledger-window-period.js) */
  function footHtml(all, shown) {
    if (view.host) return view.host.footHtml(shown, all);
    return period().ledgerFoot(view, shown, all, { amount: amount, total: total, side: function (side) { return view.reply.totals ? Number(view.reply.totals[side.field]) : total(linesOf(view.reply, side)); } }, dayWords); /* a side's total: the read's own sum when it carries one, else the lines held */
  }

  /** the whole window: head and its row, chips, chart, calendar beside the lines, foot */
  function bodyHtml() {
    var all = linesOf(view.reply, view.side), twinned = twins(all), kept = shownLines(period().inSpan(all, period().span(view)), view.state, twinned);
    var shown = view.state.day ? kept.filter(function (entry) { return entry.day === view.state.day; }) : kept; /* the calendar keeps every day, so another can be pressed */
    if (view.host && view.host.shown) view.host.shown(shown);
    view.mixed = new Set(all.map(function (entry) { return linePart().otherAccount(entry.line); })).size > 1;
    var groupedBy = grouping(), context = topContext();
    var rows = (groupedBy ? groupsHtml(shown, twinned, groupedBy) : shown.map(function (entry) { return rowHtml(entry, twinned); }).join('')) || '<p class="cbcal-note">' + escape(wording('No entries to show.')) + '</p>';
    return '<div class="bgw-box" data-testid="ledger-window">' + headHtml(rowOnTopHtml(context)) + chipsHtml(context) + chartHtml(all, shown) +
      '<div class="bgw-mid"><div class="bgc-split"><div class="bgc-grid"><div class="bgc-cal">' + calendarHtml(kept) + '</div><div class="bgc-side">' + (view.host && view.host.headingHtml && !groupedBy ? view.host.headingHtml(view.state.sort) : narrow().headingHtml(view.state.sort, groupedBy, groupWord(groupedBy))) + '<div class="bgc-list" data-testid="ledger-window-list" tabindex="0" aria-label="' + escape(wording('Entries')) + '">' + rows + '</div></div></div></div></div>' +
      footHtml(all, shown) + '</div>';
  }

  /** how to find again, after a redraw, the control that has the keyboard: '' when it is not in the window */
  function focusMark(node) {
    var active = node.contains(root.document.activeElement) ? root.document.activeElement.dataset : null;
    if (!active || !active.testid) return '';
    return '[data-testid="' + active.testid + '"]' + (active.value ? '[data-value="' + active.value + '"]' : '');
  }

  /** draw it again where it stands: the panes keep their place, the control pressed keeps the keyboard */
  function paint() {
    var node = root.document.getElementById(ID);
    if (!node || !view || !view.reply || view.waiting) return;
    var kept = ['.bgc-cal', '.bgc-list'].map(function (css) { var pane = node.querySelector(css); return pane ? pane.scrollTop : 0; });
    var mark = focusMark(node);
    var openKey = root.CBTopRow ? root.CBTopRow.openKey(node) : '';
    node.innerHTML = bodyHtml();
    fillPanel(node, openKey);
    node.querySelector('.bgc-list').__tReply = view.reply; /* bkTLineAt reads the pressed line from here */
    ['.bgc-cal', '.bgc-list'].forEach(function (css, at) { node.querySelector(css).scrollTop = kept[at]; });
    tiePanes(node);
    var back = mark && node.querySelector(mark);
    if (back) back.focus({ preventScroll: true });
  }

  /** the Days ticks go into the Filters popup, and a popup that stood open stays open over the redraw */
  function fillPanel(node, openKey) {
    narrow().daysControl(node, view.state, period().inSpan(linesOf(view.reply, view.side), period().span(view)), function (choice) { pressed({ what: 'days', value: choice }); }, paint);
    if (openKey && root.CBTopRow) root.CBTopRow.reopen(node, openKey);
  }

  /** the calendar and the list move together (month-follow.js, shared with the payments window); in amount order the list stays where it is */
  function tiePanes(node) {
    var calendar = node.querySelector('.bgc-cal');
    var at = root.CBMonthFollow.monthAtTop(calendar, '[data-cbcal-month]', function (table) { return table.dataset.cbcalMonth; }); /* the month the calendar stands on: a move within it moves nothing */
    view.tie = root.CBMonthFollow.tie({ calendar: calendar, list: node.querySelector('.bgc-list'), state: { month: at, calTop: calendar.scrollTop }, byDate: function () { return !grouping() && view.state.sort === 'date'; } });
  }

  /** the first line of a pressed day is brought into view: inside the list where it scrolls, else on the page (a phone, the panes stacked) */
  function bringDay(day) {
    var list = root.document.querySelector('#' + ID + ' .bgc-list'), row = list && list.querySelector('.lw-row[data-day="' + day + '"]');
    if (!row) return;
    if (list.scrollHeight > list.clientHeight + 1) list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    else row.scrollIntoView({ block: 'center' });
  }

  /** a day pressed on the chart or the calendar keeps that day in the list, with its chip; pressed again, every day is back */
  function seeDay(day, key) {
    if (view.host && view.host.pick) { view.host.pick(day, key); view.state.seen = day; paint(); return root.queueMicrotask(function () { bringDay(day); }); } /* after the calendar has taken the focus back, which would scroll it away on a phone */
    var kept = view.state.day === day ? '' : day;
    view.state.day = view.state.seen = kept;
    paint();
  }

  /** a month's name under the points: that month */
  function seeMonth(month) {
    pressed({ what: 'when', value: month });
  }

  /** other days asked for: shown at once when they are read, else read first. A read that fails keeps what is on screen and says so */
  function when(value) {
    var mine = view, range = period().pick(mine, value), wanted = mine.host ? null : period().need(mine, range);
    var apply = function () { Object.assign(mine.state, { from: range.from, to: range.to, day: '', seen: '' }); mine.opened = {}; };
    var pick = mine.picks = (mine.picks || 0) + 1; /* the last pick wins: an older read that ends later is dropped */
    Object.assign(mine, { failed: '', reading: !!wanted });
    if (!wanted) return apply();
    var started = Date.now();
    root.bkDrillReadAll(mine.code, wanted.from, wanted.to).then(function (reply) {
      if (view !== mine || mine.picks !== pick) return;
      if (reply.next) { Object.assign(mine, { reading: false, failed: wording('Too many entries to read the whole year here, so these days stay.') }); return paint(); }
      Object.assign(mine, { reply: reply, held: wanted, reading: false });
      var node = root.document.getElementById(ID);
      if (node) node.setAttribute('data-read-ms', String(Date.now() - started)); /* what the wider read cost, for the walk to report */
      apply();
      paint();
    }).catch(function (failure) {
      if (view !== mine || mine.picks !== pick) return;
      mine.reading = false;
      mine.failed = fill('Other days could not be read, so these stay: {why}', { why: root.bkErr(failure) });
      paint();
    });
  }

  var asText = function (minor) { return minor === null || minor === undefined ? '' : String(root.CBUiMoney.minorToMajor(minor, view.currency)); };
  /** a limit line dragged on the chart becomes the same box */
  function onLimits(limits) {
    view.state.over = asText(limits.atLeast);
    view.state.under = asText(limits.under);
    paint();
  }
  /** the chart says which side of the line it keeps */
  function onSide(side) {
    view.state.side = side;
    paint();
  }

  /** Keep above / under the line: the same amount, the other side of it */
  function swap() {
    var state = view.state, level = state.over || state.under, side = state.side === 'below' ? 'above' : 'below';
    Object.assign(state, { side: side, over: side === 'above' ? level : '', under: side === 'below' ? level : '' });
  }

  /** the other side of the ledger: its own narrowing starts again, the days and the grouping stay */
  function otherSide(key) {
    var kept = { group: view.state.group, from: view.state.from, to: view.state.to };
    Object.assign(view, { side: view.sides.filter(function (side) { return side.key === key; })[0], state: Object.assign({}, START, kept), opened: {} });
  }

  /** a chip's × */
  function unset(key) {
    if (key === 'when') when('');
    else if (key === 'day') view.state.day = view.state.seen = '';
    else view.state[key] = START[key];
  }

  var CHOICES = {
    swap: function () { swap(); },
    fold: function (value) { var group = view.groups[Number(value)]; view.opened[group.key] = !group.open; },
    group: function (value) { Object.assign(view, { opened: {} }); Object.assign(view.state, { group: value, seen: '', day: '' }); /* a new grouping starts closed: no day is chosen */ keepGroup(value); },
    ledger: otherSide,
    area: function (value) { view.areas.pick(value); }, /* another list takes this window */
    when: function (value) { when(value); },
    unset: unset
  };

  /** what a button changes in what is shown */
  function choose(data) {
    if (CHOICES[data.what]) CHOICES[data.what](data.value);
    else view.state[data.what] = data.value;
  }

  /** a button of the window */
  function pressed(data) {
    if (data.what === 'close') return close();
    choose(data);
    paint();
    if (data.what === 'group') period().wholeMonth(root.document.getElementById(ID));
    var list = (data.what === 'group' || data.what === 'sort') && grouping() && root.document.querySelector('#' + ID + ' .bgc-list');
    if (list) list.scrollTop = 0; /* the groups start at the top of their pane */
  }

  /** an amount typed in one of the two boxes */
  function boxed(input) {
    var what = input.dataset.what;
    if (what === 'from' || what === 'to') when({ end: what, day: input.value });
    else view.state[what] = input.value;
    paint();
  }

  /** the window leaves the page and is forgotten */
  function drop() {
    view = null;
    var open = root.document.getElementById(ID);
    if (open) open.remove();
  }

  /** shut the window and give the keyboard back to what opened it */
  function close(forced) {
    var host = view && view.host;
    if (forced === true) return drop(); /* sign-out: nothing is asked and nothing behind it is painted again */
    if (host && host.mayClose && !host.mayClose(close)) return;
    var node = root.document.getElementById(ID), opener = view && view.opener;
    view = null;
    if (node) node.remove();
    if (host && host.closed) return host.closed();
    handBack(opener);
  }

  /** the keyboard goes back to what opened the window, where that is still on the page */
  function handBack(opener) {
    if (!opener || !opener.isConnected) return;
    if (opener.style.display === 'none') opener.style.display = 'block'; /* focus-pop.js hides its button while the window lies over its corner: a hidden control takes no focus */
    opener.focus({ preventScroll: true });
  }

  /** the last entry opened under a line, if any */
  function openedEntry() {
    var all = root.document.querySelectorAll('#' + ID + ' .tac-open');
    return all[all.length - 1] || null;
  }

  /** the window is the top thing on the page: no question or other dialog lies over it */
  function onTop() {
    return !!root.document.getElementById(ID) && root.document.querySelectorAll('dialog[open]').length < 2;
  }

  var popupOpen = function () { var node = root.document.getElementById(ID); return !!(node && node.querySelector && root.CBTopRow && root.CBTopRow.openKey(node)); };

  /** the ways out, set once a page: Escape through the shared helper (sheet-keys.js CBSheetKeys), an opened entry first and then the window; the browser's Back */
  function waysOut() {
    if (waysSet) return;
    waysSet = true;
    var nowhere = function () { return null; };
    root.addEventListener('popstate', close);
    if (!root.CBSheetKeys) return;
    root.CBSheetKeys.exit(null, { over: true, open: function () { return onTop() && !popupOpen(); }, close: close, opener: nowhere }); /* an open popup of the top row answers Escape itself */
    root.CBSheetKeys.exit(null, { over: true, open: function () { return onTop() && !!openedEntry(); }, close: function () { root.bkTClose(openedEntry().previousElementSibling); }, opener: nowhere });
  }

  /** the one dialog of the window, made on the first press */
  function sheet() {
    var node = root.document.getElementById(ID);
    if (node) return node;
    if (!root.document.getElementById('lw_css')) {
      var look = Object.assign(root.document.createElement('link'), { id: 'lw_css', rel: 'stylesheet', href: '/app/books-ledger-window.css?v=' + (typeof CB_BUILD !== 'undefined' ? CB_BUILD : '') }); /* the window's own rows, beside bank-hub.css .bgw */
      root.document.head.appendChild(look);
    }
    node = root.document.createElement('dialog');
    node.id = ID;
    node.className = 'bgw';
    node.setAttribute('data-pop', 'POP224');
    node.setAttribute('aria-label', wording('Entries of one ledger'));
    node.addEventListener('close', close);
    node.addEventListener('click', function (event) { if (event.target === node || event.target.closest('.tac-open a, .tac-open button')) close(); }); /* a link of an opened entry acts on the page behind */
    waysOut();
    root.document.body.appendChild(node);
    parts().then(function () { if (root.CBTopRow) root.CBTopRow.bind(node, { pick: function (menu, value) { pressed({ what: menu, value: value }); }, remove: function (key) { pressed({ what: 'unset', value: key }); } }); });
    return node;
  }

  /** a short state of the window: reading, or why it could not be read */
  function note(words) {
    return '<div class="bgw-box"><div class="bgw-head"><span class="grow"><b>' + escape(view.code) + '</b></span><button data-cbsid="CMP005" type="button" class="bks-btn" data-testid="ledger-window-close" data-what="close" onclick="CBLedgerWindow.press(this.dataset)">' + escape(wording('Close')) + '</button></div><p class="bd-why" role="status">' + escape(words) + '</p></div>';
  }

  /** the window's own further files (the shared top row, what narrows the lines), each loaded once with the first window */
  function part(name, global) {
    if (!root.document || !root.CBLate) return Promise.resolve();
    return root.CBLate.file(name, global).catch(function (failure) { if (typeof root.cbQuiet === 'function') root.cbQuiet('ledger window part ' + name, failure); /* a part that did not load leaves the window without the row, never without the entries */ });
  }

  /** the scripts the window draws with: the chart and calendar, and the same-day rule of the bank page */
  function parts() {
    var rest = root.CBLate ? Promise.all([root.CBLate.ready('overview'), root.CBLate.ready('bank')]) : Promise.resolve();
    return Promise.all([rest, part('top-row.js', 'CBTopRow'), part('sort-heads.js', 'CBSortHeads'), part('books-ledger-window-narrow.js', 'CBLedgerNarrow'), part('books-ledger-window-period.js', 'CBLedgerPeriod'), part('books-ledger-window-rows.js', 'CBLedgerRows')]);
  }

  /** open the window on one ledger for one period: every entry of the period is read before anything is drawn */
  function open(code, from, to, opener, line, areas) {
    var mine = { code: code, from: from, to: to, opener: opener, areas: areas, said: line || null, state: Object.assign({}, START, { group: keptGroup() }), opened: {} };
    view = mine;
    var node = sheet();
    node.innerHTML = note(wording('Reading the entries…'));
    if (!node.open) node.showModal();
    return Promise.all([root.bkDrillReadAll(code, from, to), parts()]).then(function (got) {
      if (view !== mine) return;
      var reply = got[0], sides = sidesOf(code);
      Object.assign(mine, { reply: reply, first: reply, held: { from: from, to: to }, currency: reply.currency, sides: sides, side: openSide(reply, sides) });
      paint();
      if (!mine.state.seen) period().openAtNewest(root.document.getElementById(ID), linesOf(mine.reply, mine.side));
    }).catch(function (failure) {
      if (view === mine) node.innerHTML = note(root.bkErr(failure));
    });
  }

  /** the window opened on 'Reading the entries…' for a list its caller has still to read; answers whether it still waits (false once shut or taken) */
  function reading(title, opener) {
    var mine = { code: title, opener: opener };
    view = mine;
    var node = sheet();
    node.innerHTML = note(wording('Reading the entries…'));
    if (!node.open) node.showModal();
    return function () { return view === mine; };
  }

  /** another list in the same window (bank-window.js): mine = { host, reply: { entries }, currency, from, to, areas?, opener? }; the host draws the rows' ticks and the foot */
  function list(mine) {
    var side = { key: 'one', words: '' };
    view = Object.assign(mine, { waiting: true /* its page may ask for a redraw before the window's own files are here: the first paint follows them */, code: '', held: { from: mine.from, to: mine.to }, sides: [side], side: side, opened: {}, state: Object.assign({}, START, { group: keptGroup() === 'party' ? '' : keptGroup() }) });
    var node = sheet();
    if (!node.open) node.showModal();
    return parts().then(function () { mine.waiting = false; if (view === mine) { paint(); period().openAtNewest(root.document.getElementById(ID), mine.reply.entries); } });
  }
  root.CBLedgerWindow = { list: list, reading: reading, repaint: paint, open: open, line: linePressed, press: pressed, typed: boxed, close: close };
  if (typeof module !== 'undefined') module.exports = { sidesOf: sidesOf, linesOf: linesOf, openSide: openSide, shownLines: shownLines, groupsOf: groupsOf, newestMonth: function (lines) { return period().newestMonth(lines); }, set: function (state) { view = state; } };
})(typeof window !== 'undefined' ? window : globalThis);
