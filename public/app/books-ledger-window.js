/* app/books-ledger-window.js — one ledger's entries in a WINDOW over the Ledgers page: the control chart of one side, the calendar beside its lines, both sides' totals at the foot (LW25-32 and 36, 25 Dec 2026).
 * OWNS      CBLedgerWindow.open(code, from, to) · the side switch (Money out / Money in on a cash or bank ledger, Debit / Credit on every other) · All / Same day, same amount / the amount limits / Largest first · the foot
 *           Group by day, weekday, month or customer from the Group button of top-row.js (switch word ledgergroup; kept on the device, cb_lw_group): a group is one line with its number of entries and total, a press opens its entries
 * CALLED BY cap-books-focus.js: the ledger box's own open button, only with bookForm('ledgerwin') on; tests e2e/books-ledger-window.test.cjs
 * FLOW      bkDrillReadAll(account) ──▶ sides ──▶ chart (CBDraw.control) + calendar (CBDraw.calendar) + lines, tied by day ──▶ foot
 * ⭐ SCREEN ONLY: nothing is picked, posted or saved. Every figure is the server's line or the server's closing balance; sums go through CBMoney.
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
  var START = { only: 'all', over: '', under: '', side: 'above', sort: 'date', seen: '', group: '' };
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

  /** the typed amount in minor units; null when the box is empty or is not an amount */
  function typed(text) {
    var clean = String(text || '').trim();
    if (!/^\d+(\.\d+)?$/.test(clean)) return null;
    var minor = moneyUnit().toMinor(Number(clean), view.currency);
    return minor > 0 ? minor : null; /* sum-ok: a test on a typed limit, nothing is added */
  }

  /** the side's lines the person asked for, in the order asked: At least keeps >=, Under keeps < */
  function shownLines(lines, state, dup) {
    var least = typed(state.over), most = typed(state.under);
    var kept = lines.filter(function (entry) {
      if (state.only === 'twins' && !dup[entry.key]) return false;
      return (least === null || entry.minor >= least) && (most === null || entry.minor < most); /* sum-ok: a compare with a typed limit */
    });
    return state.sort === 'amount' ? kept.slice().sort(function (one, two) { return two.minor - one.minor; }) : kept; /* sum-ok: ordering by amount */
  }

  var total = function (lines) { return moneyUnit().sumMinor(lines, view.currency, function (entry) { return entry.minor; }); }; /* sum-ok: the server's own line amounts, added once through the money unit */

  /** one press button of a row of choices */
  function press(code, testid, data, on, words) {
    return '<button data-cbsid="' + code + '" type="button" class="seg2-btn" data-testid="' + testid + '" ' + data + ' aria-pressed="' + on + '" onclick="CBLedgerWindow.press(this.dataset)">' + escape(words) + '</button>';
  }

  /** the title, the period and, beside them, the two sides with their counts; Close alone at the far end */
  /** a day from the one date helper: 'short' in rows (02 Jan 27), 'full' in the title; a page without the written forms keeps the shop's own order */
  function dayWords(value, form) {
    return typeof root.shopDay === 'function' ? root.shopDay(value, form) : root.bkDate(value);
  }

  function headHtml() {
    var switches = view.sides.map(function (side) {
      return press('BKS014-C36', 'ledger-window-side', 'data-what="ledger" data-value="' + side.key + '"', side.key === view.side.key, wording(side.words) + ' · ' + linesOf(view.reply, side).length);
    }).join('');
    var account = view.reply.account || {};
    var period = fill('{from} to {to}', { from: dayWords(view.from, 'full'), to: dayWords(view.to, 'full') });
    var whose = root.CBBooksSheet && root.CBBooksSheet.line ? root.CBBooksSheet.line(period, view.currency) : period; /* business · period · currency */
    return '<div class="bgw-head lw-top"><span class="lw-title"><b data-testid="ledger-window-title">' + escape(view.code + ' ' + (account.name || '')) + '</b> <small data-testid="ledger-window-whose">' + escape(whose) + '</small></span>' +
      '<span class="bgb-views" role="group" aria-label="' + escape(wording('Side')) + '">' + switches + '</span>' +
      '<button data-cbsid="CMP005" type="button" class="bks-btn lw-close" data-testid="ledger-window-close" data-what="close" onclick="CBLedgerWindow.press(this.dataset)">' + escape(wording('Close')) + '</button></div>';
  }

  /** one amount box, At least or Under */
  function boxHtml(field, label) {
    return '<label class="bulk-day">' + escape(wording(label)) + ' ' + root.CBUiMoney.input({ id: 'lw_' + field, tid: 'ledger-window-' + field, text: view.state[field], cur: view.currency, ph: wording(label), extra: 'data-cbsid="BKS014-C37" data-what="' + field + '" onchange="CBLedgerWindow.typed(this)"' }) + '</label>';
  }

  /** choices that stand together, in the look the bank page gives such a row (bank-hub.css .bgb-views), pressed state included */
  function choices(label, buttons) {
    return '<span class="bgb-views" role="group" aria-label="' + escape(wording(label)) + '">' + buttons + '</span>';
  }

  var groupable = function () { return typeof root.bookForm === 'function' && root.bookForm('ledgergroup'); };
  /** the grouping in force: none with the switch off, and none when not every entry of the period was read (a total from a part would be wrong) */
  var grouping = function () { return groupable() && !(view.reply && view.reply.next) ? view.state.group : ''; };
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

  /** Monday 1 … Sunday 7 of a written day */
  var weekdayOf = function (day) { return new Date(day + 'T12:00:00Z').getUTCDay() || 7; };

  /** what a line is grouped under */
  function groupKey(entry, by) {
    if (by === 'day') return entry.day;
    if (by === 'weekday') return String(weekdayOf(entry.day));
    return by === 'month' ? entry.day.slice(0, 7) : String(entry.line.party_id || entry.line.party_name || '');
  }

  /** the lines in groups, each { key, name, lines, minor }: by day, day of the week, month or who the entry names. Largest first puts the biggest total on top; else days and months in order, names by the alphabet. No name is always last */
  function groupsOf(lines, by, sort) {
    var held = new Map();
    lines.forEach(function (entry) {
      var key = groupKey(entry, by);
      if (!held.has(key)) held.set(key, { key: key, name: by === 'party' ? String(entry.line.party_name || '') : key, lines: [] });
      held.get(key).lines.push(entry);
    });
    var groups = Array.from(held.values());
    groups.forEach(function (group) { group.minor = total(group.lines); });
    return groups.sort(function (one, two) {
      if (!one.key !== !two.key) return one.key ? -1 : 1;
      if (sort === 'amount' && one.minor !== two.minor) return two.minor - one.minor; /* sum-ok: ordering by the groups' own totals */
      return by === 'party' ? one.name.localeCompare(two.name) : one.key.localeCompare(two.key);
    });
  }

  /** the day, "Monday", "Jul 2026", or the name, or "No name" */
  function groupTitle(group, by) {
    if (by === 'day') return dayWords(group.key, 'full');
    if (by === 'weekday') return root.CBLocale.date(Date.parse('2026-06-0' + group.key + 'T12:00:00Z'), { timeZone: 'UTC', weekday: 'long' }); /* 1 June 2026 was a Monday: the names come from the person's locale */
    if (by === 'month') return root.monthNames('short')[Number(group.key.slice(5, 7)) - 1].replace(/\b(Sept|June|July)\b/, function (word) { return word.slice(0, 3); }) + ' ' + group.key.slice(0, 4); /* three letters, as the date helper writes a month */
    return group.name || wording('No name');
  }

  /** the groups of the lines shown: one line each, its entries under it when open (a group holding the chosen day opens by itself) */
  function groupsHtml(shown, dup, by) {
    view.groups = groupsOf(shown, by, view.state.sort);
    return view.groups.map(function (group, at) {
      var chosen = view.opened[group.key];
      group.open = chosen === undefined ? group.lines.some(function (entry) { return entry.day === view.state.seen; }) : chosen;
      return '<button data-cbsid="BKS014-C36" type="button" class="lw-group" data-testid="ledger-window-group" data-what="fold" data-value="' + at + '" aria-expanded="' + group.open + '" onclick="CBLedgerWindow.press(this.dataset)"><b>' +
        escape(groupTitle(group, by)) + '</b><small>' + escape(root.txn('{count} entry', '{count} entries', group.lines.length, {})) + '</small><span class="num">' + escape(amount(group.minor)) + '</span></button>' +
        (group.open ? group.lines.map(function (entry) { return rowHtml(entry, dup); }).join('') : '');
    }).join('');
  }

  /** the Group button (top-row.js); when the period was not read whole, one sentence instead */
  function groupChoicesHtml() {
    if (!groupable() || !root.CBTopRow) return '';
    if (view.reply.next) return '<span class="bd-why" data-testid="ledger-window-nogroup">' + escape(wording('Too many entries to group here. Choose a shorter period.')) + '</span>';
    var options = [['', wording('Not grouped')], ['day', wording('Day')], ['weekday', wording('Weekday')], ['month', wording('Month')], ['party', wording(partyWord())]];
    return root.CBTopRow.html({ testid: 'ledger-window-top', menus: [{ key: 'group', testid: 'ledger-window-group-by', label: wording('Group'), value: view.state.group, options: options }] });
  }

  /** the heading of the entry list: how many entries are listed and how much they add up to */
  function countHtml(all, shown) {
    var sum = amount(total(shown)), count = shown.length === all.length ? root.txn('{count} entry', '{count} entries', all.length, {}) + ' · ' + sum : fill('{shown} of {all} entries · {total}', { shown: shown.length, all: all.length, total: sum });
    return '<div class="lw-head"><b data-testid="ledger-window-count">' + escape(count) + '</b>' + (view.state.only === 'twins' ? ' <small class="bd-why">' + escape(wording('Same day, same amount and the same words.')) + '</small>' : '') + '</div>';
  }

  /** what the person can narrow the side to */
  function filtersHtml() {
    var state = view.state;
    var only = press('BKS014-C36', 'ledger-window-all', 'data-what="only" data-value="all"', state.only === 'all', wording('All')) +
      press('BKS014-C36', 'ledger-window-twins', 'data-what="only" data-value="twins"', state.only === 'twins', wording('Same day, same amount'));
    var largest = press('BKS014-C36', 'ledger-window-largest', 'data-what="sort" data-value="' + (state.sort === 'amount' ? 'date' : 'amount') + '"', state.sort === 'amount', wording('Largest first'));
    return '<div class="bgw-filters">' + groupChoicesHtml() + choices('Show', only) +
      '<button data-cbsid="BKS014-C37" type="button" class="bks-btn" data-testid="ledger-window-swap" data-what="swap" onclick="CBLedgerWindow.press(this.dataset)">' + escape(wording(state.side === 'below' ? 'Keep under the line' : 'Keep above the line')) + '</button>' +
      '<span class="bulk-filters">' + boxHtml('over', 'At least') + boxHtml('under', 'Under') + '</span>' +
      '<span class="lw-order">' + choices('Sort by', largest) + '</span></div>';
  }

  /** one dot an entry of this side; the usual and limit lines are read from every entry of the side (no limit under 20) */
  function chartHtml(all, shown) {
    var on = {};
    shown.forEach(function (entry) { on[entry.key] = true; });
    var point = function (entry) { return { key: entry.key, day: entry.day, minor: entry.minor, held: false, shown: !!on[entry.key] }; };
    var state = view.state;
    return '<div class="bgw-chart" data-testid="ledger-window-chart">' + root.CBDraw.control(all.map(point), {
      id: 'ledger-window', plain: true, limits: { atLeast: typed(state.over), under: typed(state.under) }, side: state.side, seen: state.seen, basis: all.map(point), format: amount,
      codes: { side: 'BKS014-C37', line: 'BKS014-C37' }, onLimits: onLimits, onSide: onSide, onDay: seeDay
    }) + '</div>';
  }

  /** the calendar of the lines shown, one day one total */
  function calendarHtml(shown) {
    var week = typeof root.bgcWeek === 'function' ? root.bgcWeek() : {};
    return root.CBDraw.calendar(shown, Object.assign(week, {
      id: 'ledger-window', day: function (entry) { return entry.day; }, value: function (entry) { return entry.minor; },
      sum: function (values) { return moneyUnit().sumMinor(values, view.currency, function (value) { return value; }); }, /* sum-ok: the server's own amounts, added once through the money unit */
      format: amount, short: function (minor) { return root.CBLocale.number(root.CBUiMoney.minorToMajor(minor, view.currency), { maximumFractionDigits: 0 }); },
      count: function (count) { return root.txn('{count} entry', '{count} entries', count, {}); }, words: wording, seen: view.state.seen, selected: view.state.seen ? [view.state.seen] : [], codes: { day: 'BKS014-C32' }, onPick: seeDay
    }));
  }

  /** what makes a line pressable: the key bkTPress finds it by, and its chit when it has one */
  function pressable(line) {
    return ' data-cbsid="BKS014-C36" role="button" tabindex="0" data-key="' + escape(line.entry_id || line.entry_no || line.ref) + '" data-chit="' + escape(line.source_chit_id) + '" onclick="CBLedgerWindow.line(this)" onkeydown="bkTKey(event,this)"';
  }

  /** what a row says it was: the other account and who it names, in the words of the ledger list behind the window (cap-books.js bkLgOtherWords) */
  function otherWords(line) {
    var said = typeof root.bkLgOtherWords === 'function' ? root.bkLgOtherWords(line) : [line.other && line.other.name, line.party_name].filter(Boolean).join(' · ');
    return said || line.what || '';
  }

  /** date · the other account and who · document number · amount */
  function rowHtml(entry, dup) {
    var line = entry.line, other = otherWords(line);
    return '<div class="lw-row' + (view.state.seen === entry.day ? ' seen' : '') + '" data-testid="ledger-window-row" data-day="' + entry.day + '" ' + pressable(line) + '><span>' + escape(dayWords(line.date, 'short')) + '</span><span class="lw-what" title="' + escape(line.what || other) + '">' + escape(other) + '</span>' +
      '<span class="lw-ref">' + escape(line.ref || line.entry_no || '') + '</span><span class="num">' + escape(amount(entry.minor)) + '</span>' + (dup[entry.key] ? '<small class="lw-flag">' + escape(wording('Same day, same amount')) + '</small>' : '') + '</div>';
  }

  /** a line pressed does what it does in the T-account (cap-books-taccount.js bkTPress): a chit opens on the page, so the window shuts first; an entry opens under its line */
  function linePressed(row) {
    if (row.dataset.chit) close();
    else lightDay(row.dataset.day);
    root.bkTPress(row);
  }

  /** a line chosen in the list lights its day: the calendar's cell is marked and brought into view, nothing is drawn again (an opened entry stays open) */
  function lightDay(pickedDay) {
    var node = pickedDay && view && root.document.getElementById(ID);
    if (!node) return;
    view.state.seen = pickedDay;
    node.querySelectorAll('.lw-row').forEach(function (one) { one.classList.toggle('seen', one.dataset.day === pickedDay); });
    var chosenCell = null;
    node.querySelectorAll('[data-cbcal-day]').forEach(function (cell) {
      var own = cell.getAttribute('data-cbcal-day') === pickedDay;
      cell.setAttribute('aria-selected', String(own));
      if (own) chosenCell = cell;
    });
    if (chosenCell && view.tie) view.tie.show(chosenCell, pickedDay.slice(0, 7));
  }

  /** a side's total for the whole period: the read's own sum when it carries one, else the lines held */
  function sideTotal(side) {
    var carried = view.reply.totals;
    return carried ? Number(carried[side.field]) : total(linesOf(view.reply, side));
  }

  /** what was brought forward, both sides' totals and the balance, whatever side is shown or hidden by the boxes */
  function footHtml() {
    var parts = view.sides.slice().sort(function (one) { return one.key === 'dr' ? -1 : 1; }).map(function (side) { return '<span data-testid="ledger-window-total-' + side.key + '">' + escape(wording(side.words)) + ' <b>' + escape(amount(sideTotal(side))) + '</b></span>'; });
    var cut = view.reply.next ? '<span class="bd-why">' + escape(wording('Only the first entries of the period are read here.')) + '</span>' : '';
    var opened = '<span data-testid="ledger-window-opening">' + escape(wording('Brought forward')) + ' <b>' + escape(root.bkDrCr(view.reply.opening_minor, view.currency)) + '</b></span>';
    return '<div class="bgw-foot">' + opened + parts.join('') + saidHtml() + cut + '<span class="lw-balance" data-testid="ledger-window-balance">' + escape(wording('Balance')) + ' <b>' + escape(root.bkDrCr(view.reply.closing_minor, view.currency)) + '</b></span></div>';
  }

  /** REP-86: opened from a statement line: what its entries make (a Profit and loss line is the period's movement), and in one sentence the difference when the line said something else */
  function saidHtml() {
    if (!view.said) return '';
    var made = root.bkDrillFigure(view.reply, view.said.tab, view.currency), said = view.said.minor;
    var gap = said === null ? 0 : root.CBMoney.diffMinor(Math.abs(said), Math.abs(Number(made.minor)), view.currency);
    var figure = view.said.tab === 'pl' ? '<span data-testid="ledger-window-movement">' + escape(wording('movement in the period')) + ' <b>' + escape(root.bkDrCr(made.minor, view.currency)) + '</b></span>' : '';
    return figure + (gap ? '<span class="pe-bad" data-testid="ledger-window-differs">' + escape(fill('The line you pressed says {line} and these entries make {entries}: a difference of {difference}.', { line: amount(Math.abs(said)), entries: amount(Math.abs(Number(made.minor))), difference: amount(Math.abs(gap)) })) + '</span>' : '');
  }

  /** the whole window: head, narrowing, chart, calendar beside the lines, foot */
  function bodyHtml() {
    var all = linesOf(view.reply, view.side), dup = twins(all), shown = shownLines(all, view.state, dup);
    var by = grouping();
    var rows = (by ? groupsHtml(shown, dup, by) : shown.map(function (entry) { return rowHtml(entry, dup); }).join('')) || '<p class="cbcal-note">' + escape(wording('No entries to show.')) + '</p>';
    return '<div class="bgw-box" data-testid="ledger-window">' + headHtml() + filtersHtml() + chartHtml(all, shown) +
      '<div class="bgw-mid"><div class="bgc-split"><div class="bgc-grid"><div class="bgc-cal">' + calendarHtml(shown) + '</div><div class="bgc-side">' + countHtml(all, shown) + '<div class="bgc-list" data-testid="ledger-window-list" tabindex="0" aria-label="' + escape(wording('Entries')) + '">' + rows + '</div></div></div></div></div>' +
      footHtml() + '</div>';
  }

  /** draw it again where it stands: the panes keep their place, the control pressed keeps the keyboard */
  function paint() {
    var node = root.document.getElementById(ID);
    if (!node || !view || !view.reply) return;
    var kept = ['.bgc-cal', '.bgc-list'].map(function (css) { var pane = node.querySelector(css); return pane ? pane.scrollTop : 0; });
    var active = node.contains(root.document.activeElement) ? root.document.activeElement.dataset : null;
    var mark = active && active.testid ? '[data-testid="' + active.testid + '"]' + (active.value ? '[data-value="' + active.value + '"]' : '') : '';
    node.innerHTML = bodyHtml();
    node.querySelector('.bgc-list').__tReply = view.reply; /* bkTLineAt reads the pressed line from here */
    ['.bgc-cal', '.bgc-list'].forEach(function (css, at) { node.querySelector(css).scrollTop = kept[at]; });
    tiePanes(node);
    var back = mark && node.querySelector(mark);
    if (back) back.focus({ preventScroll: true });
  }

  /** the calendar and the list move together (month-follow.js, shared with the payments window); in amount order the list stays where it is */
  function tiePanes(node) {
    var calendar = node.querySelector('.bgc-cal');
    var at = root.CBMonthFollow.monthAtTop(calendar, '[data-cbcal-month]', function (table) { return table.dataset.cbcalMonth; }); /* the month the calendar stands on: a move within it moves nothing */
    view.tie = root.CBMonthFollow.tie({ calendar: calendar, list: node.querySelector('.bgc-list'), state: { month: at, calTop: calendar.scrollTop }, byDate: function () { return !grouping() && view.state.sort === 'date'; } });
  }

  /** a day pressed on the chart or the calendar: outlined in both, its first line brought into view */
  function seeDay(day) {
    view.state.seen = view.state.seen === day ? '' : day;
    paint();
    var list = root.document.querySelector('#' + ID + ' .bgc-list'), row = list && list.querySelector('[data-day="' + day + '"]');
    if (row) list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top;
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

  /** what a button changes in what is shown */
  function choose(data) {
    if (data.what === 'swap') swap();
    else if (data.what === 'fold') { var group = view.groups[Number(data.value)]; view.opened[group.key] = !group.open; }
    else if (data.what === 'group') { Object.assign(view, { opened: {} }); Object.assign(view.state, { group: data.value, seen: '' }); /* a new grouping starts closed: no day is chosen */ keepGroup(data.value); }
    else if (data.what === 'ledger') Object.assign(view, { side: view.sides.filter(function (side) { return side.key === data.value; })[0], state: Object.assign({}, START, { group: view.state.group }), opened: {} });
    else view.state[data.what] = data.value;
  }

  /** a button of the window */
  function pressed(data) {
    if (data.what === 'close') return close();
    choose(data);
    paint();
    if (data.what === 'group') wholeMonth();
    var list = (data.what === 'group' || data.what === 'sort') && grouping() && root.document.querySelector('#' + ID + ' .bgc-list');
    if (list) list.scrollTop = 0; /* the groups start at the top of their pane */
  }

  /** the calendar stands on the top of its month, so its title and every week show */
  function wholeMonth() {
    var calendar = root.document.querySelector('#' + ID + ' .bgc-cal');
    var month = calendar && root.CBMonthFollow.monthAtTop(calendar, '[data-cbcal-month]', function (table) { return table.dataset.cbcalMonth; });
    var table = month && calendar.querySelector('[data-cbcal-month="' + month + '"]');
    if (table) calendar.scrollTop += table.getBoundingClientRect().top - calendar.getBoundingClientRect().top;
  }

  /** the newest month among the lines shown, '' when there are none */
  function newestMonth(lines) {
    return lines.reduce(function (month, entry) { return entry.day.slice(0, 7) > month ? entry.day.slice(0, 7) : month; }, ''); /* sum-ok: a compare of days */
  }

  /** on opening, the calendar and the list both start at the newest month with entries (they stood months apart before: each at its own end) */
  function openAtNewest() {
    var node = root.document.getElementById(ID), month = node && newestMonth(linesOf(view.reply, view.side));
    if (!month || view.state.seen) return;
    [['.bgc-list', '[data-day^="' + month + '"]'], ['.bgc-cal', '[data-cbcal-month="' + month + '"]']].forEach(function (pane) {
      var box = node.querySelector(pane[0]), first = box && box.querySelector(pane[1]);
      if (first) box.scrollTop += first.getBoundingClientRect().top - box.getBoundingClientRect().top;
    });
  }

  /** an amount typed in one of the two boxes */
  function boxed(input) {
    view.state[input.dataset.what] = input.value;
    paint();
  }

  /** shut the window and give the keyboard back to what opened it */
  function close() {
    var node = root.document.getElementById(ID), opener = view && view.opener;
    view = null;
    if (node) node.remove();
    if (!opener || !opener.isConnected) return;
    if (opener.style.display === 'none') opener.style.display = 'block'; /* focus-pop.js hides its button while the window lies over its corner: a hidden control takes no focus */
    opener.focus({ preventScroll: true });
  }

  /** the page's look for a window (bank-hub.css .bgw), and the ledger's own rows; every rule names this window's id, so the payments window (the same classes) is not touched */
  /* the chosen day is marked here: bank-hub.css takes the calendar's own outline off in every .bgw window (the payments window has its own mark), so this window says it again */
  var ROW_STYLES = '#lw_sheet .cbcal td[aria-selected="true"] .cbcal-box{outline:2px solid var(--ink);outline-offset:-2px;border-color:var(--card)}.lw-row{cursor:pointer;display:grid;grid-template-columns:7.5em minmax(0,1fr) minmax(0,12em) auto;gap:2px 12px;padding:8px;border-bottom:1px solid var(--line)}.lw-row.seen{outline:2px solid var(--ink);outline-offset:-2px}' +
    '.lw-row .lw-what,.lw-row .lw-ref{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lw-row .lw-ref{color:var(--grey)}.lw-row .num{text-align:end;font-weight:600}.lw-row .lw-flag{grid-column:2/-1;color:var(--amber-i,var(--ink))}' +
    '#lw_sheet .lw-title{min-width:0;overflow-wrap:anywhere}#lw_sheet .lw-top .bgb-views,#lw_sheet .lw-close{flex:0 0 auto}#lw_sheet .lw-close{margin-inline-start:auto}@media (min-width:621px){#lw_sheet .lw-top{flex-wrap:nowrap}}#lw_sheet .bgc-side .lw-head{grid-column:1/-1;grid-row:1;font-size:12px;padding:0 8px}' +
    '#lw_sheet .seg2-btn,#lw_sheet .bgw-filters .mi{min-height:32px;font-size:14px}#lw_sheet .bgw-filters .mi{gap:4px;padding:0 10px;border-radius:999px}#lw_sheet .bgw-filters .mi input.mi-in{width:6.5em;padding:4px 0;font-size:14px}' +
    '.lw-row+.tac-open{font-size:13px}#lw_sheet .lw-group{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(7em,auto);gap:12px;align-items:baseline;width:100%;min-height:36px;padding:6px 4px;border:0;border-bottom:1px solid var(--line);background:none;color:var(--ink);font:inherit;text-align:start;cursor:pointer}#lw_sheet .lw-group b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#lw_sheet .lw-group small{color:var(--grey)}#lw_sheet .lw-group .num{text-align:end;font-weight:700}#lw_sheet .lw-balance{margin-inline-start:auto}#lw_sheet .lw-by{display:inline-flex;align-items:center;gap:6px;margin-inline-end:16px}#lw_sheet .lw-by small{color:var(--grey);font-size:13px}#lw_sheet .lw-order{margin-inline-start:16px}#lw_sheet .bgc-side{grid-template-rows:auto auto minmax(0,1fr)}@media (max-width:620px){.lw-row{grid-template-columns:auto minmax(0,1fr) auto}.lw-row .lw-ref{display:none}}';

  /** the last entry opened under a line, if any */
  function openedEntry() {
    var all = root.document.querySelectorAll('#' + ID + ' .tac-open');
    return all[all.length - 1] || null;
  }

  /** the window is the top thing on the page: no question or other dialog lies over it */
  function onTop() {
    return !!root.document.getElementById(ID) && root.document.querySelectorAll('dialog[open]').length < 2;
  }

  /** the ways out, set once a page: Escape through the shared helper (sheet-keys.js CBSheetKeys), an opened entry first and then the window; the browser's Back */
  function waysOut() {
    if (waysSet) return;
    waysSet = true;
    var nowhere = function () { return null; };
    root.addEventListener('popstate', close);
    if (!root.CBSheetKeys) return;
    root.CBSheetKeys.exit(null, { over: true, open: onTop, close: close, opener: nowhere });
    root.CBSheetKeys.exit(null, { over: true, open: function () { return onTop() && !!openedEntry(); }, close: function () { root.bkTClose(openedEntry().previousElementSibling); }, opener: nowhere });
  }

  /** the one dialog of the window, made on the first press */
  function sheet() {
    var node = root.document.getElementById(ID);
    if (node) return node;
    if (!root.document.getElementById('lw_css')) {
      var style = root.document.createElement('style');
      style.id = 'lw_css';
      style.textContent = ROW_STYLES;
      root.document.head.appendChild(style);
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
    parts().then(function () { if (root.CBTopRow) root.CBTopRow.bind(node, { pick: function (menu, value) { pressed({ what: menu, value: value }); }, remove: function (key) { pressed({ what: key, value: '' }); } }); });
    return node;
  }

  /** a short state of the window: reading, or why it could not be read */
  function note(words) {
    return '<div class="bgw-box"><div class="bgw-head"><span class="grow"><b>' + escape(view.code) + '</b></span><button data-cbsid="CMP005" type="button" class="bks-btn" data-testid="ledger-window-close" data-what="close" onclick="CBLedgerWindow.press(this.dataset)">' + escape(wording('Close')) + '</button></div><p class="bd-why" role="status">' + escape(words) + '</p></div>';
  }

  /** the shared top row (top-row.js), loaded once, with the first window */
  var rowLoading = null;
  function topRow() {
    if (root.CBTopRow || !root.document) return Promise.resolve();
    return rowLoading || (rowLoading = new Promise(function (done) {
      var node = root.document.createElement('script');
      node.src = '/app/top-row.js?v=' + (typeof root.CB_BUILD !== 'undefined' ? root.CB_BUILD : '');
      node.onload = node.onerror = function () { done(); }; /* a part that did not load leaves the window without the button, never without the entries */
      root.document.head.appendChild(node);
    }));
  }

  /** the scripts the window draws with: the chart and calendar, and the same-day rule of the bank page */
  function parts() {
    var rest = root.CBLate ? Promise.all([root.CBLate.ready('overview'), root.CBLate.ready('bank')]) : Promise.resolve();
    return Promise.all([rest, topRow()]);
  }

  /** open the window on one ledger for one period: every entry of the period is read before anything is drawn */
  function open(code, from, to, opener, line) {
    var mine = { code: code, from: from, to: to, opener: opener, said: line || null, state: Object.assign({}, START, { group: keptGroup() }), opened: {} };
    view = mine;
    var node = sheet();
    node.innerHTML = note(wording('Reading the entries…'));
    if (!node.open) node.showModal();
    return Promise.all([root.bkDrillReadAll(code, from, to), parts()]).then(function (got) {
      if (view !== mine) return;
      var reply = got[0], sides = sidesOf(code);
      Object.assign(mine, { reply: reply, currency: reply.currency, sides: sides, side: openSide(reply, sides) });
      paint();
      openAtNewest();
    }).catch(function (failure) {
      if (view === mine) node.innerHTML = note(root.bkErr(failure));
    });
  }

  root.CBLedgerWindow = { open: open, line: linePressed, press: pressed, typed: boxed, close: close };
  if (typeof module !== 'undefined') module.exports = { sidesOf: sidesOf, linesOf: linesOf, openSide: openSide, shownLines: shownLines, groupsOf: groupsOf, newestMonth: newestMonth, set: function (state) { view = state; } };
})(typeof window !== 'undefined' ? window : globalThis);
