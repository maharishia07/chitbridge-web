/* app/books-ledger-window-narrow.js — what a ledger's window shows of its lines, and in which order: the Filters panel, the Sort choices, the chips and the list's column headings (the owner, 26 Dec).
 * OWNS      CBLedgerNarrow: typed() · shown() · order() · menus() · chips() · headingHtml() · daysControl() · shopOf() · awaitShop()
 * CALLED BY books-ledger-window.js; the row itself is drawn by top-row.js, the Days ticks by chart-draw-days.js (CBDraw.calendar.days), never a second one
 * RULE      it narrows and orders the server's own lines; it adds no money. ▲ means oldest or smallest on top, ▼ newest or largest.
 * FLOW      the window's state ──▶ shown() picks and orders ──▶ menus() + chips() draw the row ──▶ a press changes the state and the window draws again
 * CARD      14-accounting/books
 * ID        BKS032
 * OWNER     cb-finance
 * RISK      ui (read only)
 */
'use strict';
(function (root) {
  var wording = function (text) { return root.tx(text); };
  var fill = function (text, values) { return root.txf(text, values); };
  var escape = function (text) { return root.esc(String(text === null || text === undefined ? '' : text)); };
  var moneyUnit = function () { return root.CBMoney || require('../engine/money.js'); };
  var daysPart = function () { return root.CBDraw && root.CBDraw.calendar && root.CBDraw.calendar.days; };
  /** the typed amount in minor units; null when the box is empty or is not an amount */
  function typed(text, currency) {
    var clean = String(text || '').trim();
    if (!/^\d+(\.\d+)?$/.test(clean)) return null;
    var minor = moneyUnit().toMinor(Number(clean), currency);
    return minor > 0 ? minor : null; /* sum-ok: a test on a typed limit, nothing is added */
  }

  /* the read of the shop's state, for the holiday list: under way, and whether it ended without an answer */
  var waiting = false, failed = false;

  /** the shop's own days (holidays, closed days) as the payments window reads them; nothing where that reader is not on the page */
  function shopOf(entries) {
    if (typeof root.bgcShop !== 'function') return undefined;
    var shop = root.bgcShop(entries.map(function (entry) { return { line: { date: entry.day } }; }));
    return failed && shop.state === 'loading' ? { state: 'failed', days: {} } : shop;
  }

  /** a list still being read: draw again when the read ends; one that ends without the shop's state is said so, never left reading */
  function awaitShop(entries, again) {
    var shop = shopOf(entries);
    if (waiting || !shop || shop.state !== 'loading') return;
    var read = typeof bgcStateAnswer === 'function' ? bgcStateAnswer() : null; /* a const of bank-group-calendar.js: it is not on the window */
    var ended = function () {
      waiting = false;
      var now = shopOf(entries);
      failed = !!now && now.state === 'loading';
      again();
    };
    waiting = true;
    (read || Promise.resolve()).then(ended, ended);
  }

  /** by who the line names, else its own words */
  function byName(lines, sort) {
    var direction = sort === 'name' ? 1 : -1;
    var named = function (entry) { return String((entry.line && (entry.line.party_name || entry.line.what)) || ''); };
    return lines.slice().sort(function (one, two) { return direction * named(one).localeCompare(named(two)); });
  }

  /** the lines in the order asked; they arrive oldest first. An order that belongs to the groups (count) leaves them as they came */
  function order(lines, sort) {
    if (sort === 'newest') return lines.slice().reverse();
    if (sort === 'name' || sort === 'name-desc') return byName(lines, sort);
    if (sort !== 'amount' && sort !== 'smallest') return lines;
    var turn = sort === 'amount' ? -1 : 1;
    return lines.slice().sort(function (one, two) { return turn * (one.minor - two.minor); }); /* sum-ok: ordering by amount */
  }

  /** the side's lines the person asked for, in the order asked: At least keeps >=, Under keeps <, Days as ticked */
  function shown(lines, state, dup, currency) {
    var least = typed(state.over, currency), most = typed(state.under, currency);
    var kept = lines.filter(function (entry) {
      if (state.only === 'twins' && !dup[entry.key]) return false;
      return (least === null || entry.minor >= least) && (most === null || entry.minor < most); /* sum-ok: a compare with a typed limit */
    });
    if (state.days && daysPart()) kept = daysPart().fit(kept, function (entry) { return entry.day; }, state.days, shopOf(kept)).fit;
    return order(kept, state.sort);
  }

  /** by their totals or their number of entries, when one of those orders is asked; 0 when not, or when they are equal */
  function bySize(one, two, sort) {
    if (sort === 'amount' || sort === 'smallest') return (sort === 'amount' ? -1 : 1) * (one.minor - two.minor); /* sum-ok: ordering by the groups' own totals */
    if (sort === 'count' || sort === 'count-asc') return (sort === 'count' ? -1 : 1) * (one.lines.length - two.lines.length); /* sum-ok: a count of lines */
    return 0;
  }

  /** two groups in the order asked: by size, else days and months by date and names by the alphabet; no name is always last */
  function groupOrder(one, two, sort, by) {
    if (!one.key !== !two.key) return one.key ? -1 : 1;
    var size = bySize(one, two, sort);
    if (size) return size;
    if (by === 'party') return (sort === 'name-desc' ? -1 : 1) * one.name.localeCompare(two.name);
    return sort === 'newest' ? two.key.localeCompare(one.key) : one.key.localeCompare(two.key);
  }

  /** Monday 1 … Sunday 7 of a written day */
  var weekdayOf = function (day) { return new Date(day + 'T12:00:00Z').getUTCDay() || 7; };

  /** what a line is grouped under */
  function groupKey(entry, by) {
    if (by === 'day') return entry.day;
    if (by === 'weekday') return String(weekdayOf(entry.day));
    return by === 'month' ? entry.day.slice(0, 7) : String(entry.line.party_id || entry.line.party_name || '');
  }

  /** the lines in groups, each { key, name, lines, minor }: by day, day of the week, month or who the entry names, in the order asked; `total` adds a group's lines. No name is always last */
  function groupsOf(lines, by, sort, total) {
    var held = new Map();
    lines.forEach(function (entry) {
      var key = groupKey(entry, by);
      if (!held.has(key)) held.set(key, { key: key, name: by === 'party' ? String(entry.line.party_name || '') : key, lines: [] });
      held.get(key).lines.push(entry);
    });
    var groups = Array.from(held.values());
    groups.forEach(function (group) { group.minor = total(group.lines); });
    return groups.sort(function (one, two) { return groupOrder(one, two, sort, by); });
  }

  /** the day, "Monday", "Jul 2026", or the name, or "No name" */
  function groupTitle(group, by, dayWords) {
    if (by === 'day') return dayWords(group.key, 'full');
    if (by === 'weekday') return root.CBLocale.date(Date.parse('2026-06-0' + group.key + 'T12:00:00Z'), { timeZone: 'UTC', weekday: 'long' }); /* 1 June 2026 was a Monday: the names come from the person's locale */
    if (by === 'month') return root.monthNames('short')[Number(group.key.slice(5, 7)) - 1].replace(/\b(Sept|June|July)\b/, function (word) { return word.slice(0, 3); }) + ' ' + group.key.slice(0, 4); /* three letters, as the date helper writes a month */
    return group.name || wording('No name');
  }

  /** the Days ticks in words, '' when none is ticked */
  function daysWords(state) {
    var days = daysPart();
    if (!days || !state.days) return '';
    var choice = state.days, ticked = ['holiday', 'closed', 'busy', 'special', 'other'].some(function (name) { return choice[name]; });
    if (!ticked && !(choice.weekdays || []).length && !(choice.days || []).length) return '';
    return days.sentence(choice, { state: 'unread' }, {}, null, { words: wording }).split('. ')[0].replace(/\.$/, '');
  }

  /** what is chosen, each as a chip with its ×; context = { state, currency, amount, when: the chosen days in words, day: the pressed day in words } */
  function chips(context) {
    var state = context.state, out = [];
    var limit = function (key, words) {
      var minor = typed(state[key], context.currency);
      if (minor !== null) out.push({ key: key, words: fill(words, { amount: context.amount(minor) }) });
    };
    if (context.when) out.push({ key: 'when', words: context.when });
    var days = daysWords(state);
    if (days) out.push({ key: 'days', words: days });
    limit('over', 'At least {amount}');
    limit('under', 'Under {amount}');
    if (state.only === 'twins') out.push({ key: 'only', words: wording('Same day, same amount') });
    if (context.day) out.push({ key: 'day', words: context.day });
    return out.map(function (chip) { return Object.assign(chip, { remove: fill('Remove {x} filter', { x: chip.words }) }); });
  }

  /** one amount box of the panel */
  function boxHtml(context, field, label) {
    return '<label class="bulk-day">' + escape(wording(label)) + ' ' + root.CBUiMoney.input({ id: 'lw_' + field, tid: 'ledger-window-' + field, text: context.state[field], cur: context.currency, ph: wording(label), extra: 'data-cbsid="BKS014-C37" data-what="' + field + '" onchange="CBLedgerWindow.typed(this)"' }) + '</label>';
  }

  /** one named row of the Filters panel */
  function rowHtml(name, inner) {
    return '<span class="lw-name">' + escape(wording(name)) + '</span><div>' + inner + '</div>';
  }

  /** what stands behind Filters: when, the days (drawn into their holder after the row), the amount limits, same day same amount, above or under the line; context.whenHtml is the window's (the side is on the window's top line) */
  function panelHtml(context) {
    var state = context.state;
    var only = '<button data-cbsid="BKS014-C36" type="button" class="cbdays-chip" data-testid="ledger-window-twins" data-what="only" data-value="' + (state.only === 'twins' ? 'all' : 'twins') + '" aria-pressed="' + (state.only === 'twins') + '" onclick="CBLedgerWindow.press(this.dataset)">' + escape(wording('Same day, same amount')) + '</button>';
    var line = '<button data-cbsid="BKS014-C37" type="button" class="bks-btn" data-testid="ledger-window-swap" data-what="swap" onclick="CBLedgerWindow.press(this.dataset)">' + escape(wording(state.side === 'below' ? 'Keep under the line' : 'Keep above the line')) + '</button>';
    return '<div class="lw-filters">' + rowHtml('When', context.whenHtml || '') + rowHtml('Days', '<div class="lw-days" data-testid="ledger-window-days"></div>') +
      rowHtml('Amount', '<div class="lw-limits">' + boxHtml(context, 'over', 'At least') + boxHtml(context, 'under', 'Under') + line + '</div>') + rowHtml('Only', only) + '</div>';
  }

  /** the Filters menu of the top row; the pressed day is its own label and is not counted as a filter */
  function menus(context) {
    var count = chips(context).filter(function (chip) { return chip.key !== 'day'; }).length; /* sum-ok: a count of the narrowing choices in force */
    return [{ key: 'filters', testid: 'ledger-window-filters', label: wording('Filters'), count: count, panel: panelHtml(context) }];
  }

  /** one heading that orders the list (sort-heads.js, the one helper) */
  function headHtml(sort, testid, words, first, second, firstMark, secondMark) {
    var heads = root.CBSortHeads || require('./sort-heads.js');
    return heads.button({ sort: sort, first: first, second: second, firstMark: firstMark, secondMark: secondMark, words: wording(words), testid: testid, cbsid: 'BKS014-C36', cls: 'lw-col', press: 'data-what="sort" onclick="CBLedgerWindow.press(this.dataset)"' });
  }

  /** the fixed headings: of the entries (Date, Name, Entry, Amount), or of the groups when `by` names them (their name, Entries, Amount) */
  function headingHtml(sort, by, groupWord) {
    var amount = headHtml(sort, 'ledger-window-col-amount', 'Amount', 'amount', 'smallest', '▼', '▲');
    if (by) {
      var first = by === 'party' ? 'name' : 'date', second = by === 'party' ? 'name-desc' : 'newest';
      var held = by === 'party' && sort === 'date' ? 'name' : sort; /* names stand by the alphabet until another order is asked */
      return '<div class="lw-cols grouped">' + headHtml(held, 'ledger-window-col-group', groupWord, first, second, '▲', '▼') + headHtml(sort, 'ledger-window-col-count', 'Entries', 'count', 'count-asc', '▼', '▲') + amount + '</div>';
    }
    return '<div class="lw-cols">' + headHtml(sort, 'ledger-window-col-date', 'Date', 'date', 'newest', '▲', '▼') + headHtml(sort, 'ledger-window-col-name', 'Name', 'name', 'name-desc', '▲', '▼') + '<span>' + escape(wording('Entry')) + '</span>' + amount + '</div>';
  }

  /** draw the Days ticks into the panel's holder; onChange gets the new choice */
  function daysControl(node, state, entries, onChange, again) {
    var holder = node.querySelector('[data-testid="ledger-window-days"]'), days = daysPart();
    if (!holder || !holder.appendChild || !days) return;
    awaitShop(entries, again);
    days.control(holder, state.days || {}, shopOf(entries), onChange, { words: wording });
  }

  root.CBLedgerNarrow = { typed: typed, shown: shown, order: order, groupOrder: groupOrder, groupsOf: groupsOf, groupTitle: groupTitle, chips: chips, menus: menus, headingHtml: headingHtml, daysControl: daysControl, shopOf: shopOf, awaitShop: awaitShop };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBLedgerNarrow;
})(typeof window !== 'undefined' ? window : globalThis);
