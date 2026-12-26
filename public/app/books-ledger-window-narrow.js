/* app/books-ledger-window-narrow.js — what a ledger's window shows of its lines, and in which order: the Filters panel, the Sort choices, the chips and the list's column headings (Athi, 26 Dec).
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
  var SORTS = [['date', 'Oldest first'], ['newest', 'Newest first'], ['amount', 'Largest first'], ['smallest', 'Smallest first']];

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
    var read = typeof root.bgcStateAnswer === 'function' ? root.bgcStateAnswer() : null;
    var ended = function () {
      waiting = false;
      var now = shopOf(entries);
      failed = !!now && now.state === 'loading';
      again();
    };
    waiting = true;
    (read || Promise.resolve()).then(ended, ended);
  }

  /** the lines in the order asked; they arrive oldest first */
  function order(lines, sort) {
    if (sort === 'newest') return lines.slice().reverse();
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

  /** two groups in the order asked: by their totals, else days and months by date and names by the alphabet; no name is always last */
  function groupOrder(one, two, sort, by) {
    if (!one.key !== !two.key) return one.key ? -1 : 1;
    if ((sort === 'amount' || sort === 'smallest') && one.minor !== two.minor) return sort === 'amount' ? two.minor - one.minor : one.minor - two.minor; /* sum-ok: ordering by the groups' own totals */
    if (by === 'party') return one.name.localeCompare(two.name);
    return sort === 'newest' ? two.key.localeCompare(one.key) : one.key.localeCompare(two.key);
  }

  /** the Days ticks in words, '' when none is ticked */
  function daysWords(state) {
    var days = daysPart();
    if (!days || !state.days) return '';
    var choice = state.days, ticked = ['holiday', 'closed', 'busy', 'special', 'other'].some(function (name) { return choice[name]; });
    if (!ticked && !(choice.weekdays || []).length && !(choice.days || []).length) return '';
    return days.sentence(choice, { state: 'unread' }, {}, null, { words: wording }).split('. ')[0].replace(/\.$/, '');
  }

  /** what is chosen, each as a chip with its ×; context = { state, currency, amount } */
  function chips(context) {
    var state = context.state, out = [];
    var limit = function (key, words) {
      var minor = typed(state[key], context.currency);
      if (minor !== null) out.push({ key: key, words: fill(words, { amount: context.amount(minor) }) });
    };
    var days = daysWords(state);
    if (days) out.push({ key: 'days', words: days });
    limit('over', 'At least {amount}');
    limit('under', 'Under {amount}');
    if (state.only === 'twins') out.push({ key: 'only', words: wording('Same day, same amount') });
    return out.map(function (chip) { return Object.assign(chip, { remove: fill('Remove {x} filter', { x: chip.words }) }); });
  }

  /** one amount box of the panel */
  function boxHtml(context, field, label) {
    return '<label class="bulk-day">' + escape(wording(label)) + ' ' + root.CBUiMoney.input({ id: 'lw_' + field, tid: 'ledger-window-' + field, text: context.state[field], cur: context.currency, ph: wording(label), extra: 'data-cbsid="BKS014-C37" data-what="' + field + '" onchange="CBLedgerWindow.typed(this)"' }) + '</label>';
  }

  /** what stands behind Filters: the days (drawn into their holder after the row), the amount limits, above or under the line, same day same amount */
  function panelHtml(context) {
    var state = context.state;
    return '<div class="lw-days" data-testid="ledger-window-days"></div>' +
      '<div class="lw-limits">' + boxHtml(context, 'over', 'At least') + boxHtml(context, 'under', 'Under') +
      '<button data-cbsid="BKS014-C37" type="button" class="bks-btn" data-testid="ledger-window-swap" data-what="swap" onclick="CBLedgerWindow.press(this.dataset)">' + escape(wording(state.side === 'below' ? 'Keep under the line' : 'Keep above the line')) + '</button></div>' +
      '<button data-cbsid="BKS014-C36" type="button" class="cbdays-chip" data-testid="ledger-window-twins" data-what="only" data-value="' + (state.only === 'twins' ? 'all' : 'twins') + '" aria-pressed="' + (state.only === 'twins') + '" onclick="CBLedgerWindow.press(this.dataset)">' + escape(wording('Same day, same amount')) + '</button>';
  }

  /** the Filters and Sort menus of the top row */
  function menus(context) {
    var count = chips(context).length;
    return [
      { key: 'filters', testid: 'ledger-window-filters', label: wording('Filters'), count: count, panel: panelHtml(context) },
      { key: 'sort', testid: 'ledger-window-sort', label: wording('Sort'), value: context.state.sort, plain: true, options: SORTS.map(function (sort) { return [sort[0], wording(sort[1])]; }) }
    ];
  }

  /** one heading that orders the list: a press takes its first order, a second turns it over */
  function headHtml(sort, testid, words, first, second, firstMark, secondMark) {
    var mark = sort === first ? ' ' + firstMark : sort === second ? ' ' + secondMark : '';
    return '<button data-cbsid="BKS014-C36" type="button" class="lw-col" data-testid="' + testid + '" data-what="sort" data-value="' + (sort === first ? second : first) + '" onclick="CBLedgerWindow.press(this.dataset)">' + escape(wording(words)) + mark + '</button>';
  }

  /** the columns of the list: Date and Amount order it, the same orders as the Sort menu */
  function headingHtml(sort) {
    return '<div class="lw-cols">' + headHtml(sort, 'ledger-window-col-date', 'Date', 'date', 'newest', '▲', '▼') + '<span>' + escape(wording('Name')) + '</span><span>' + escape(wording('Entry')) + '</span>' +
      headHtml(sort, 'ledger-window-col-amount', 'Amount', 'amount', 'smallest', '▼', '▲') + '</div>';
  }

  /** draw the Days ticks into the panel's holder; onChange gets the new choice */
  function daysControl(node, state, entries, onChange, again) {
    var holder = node.querySelector('[data-testid="ledger-window-days"]'), days = daysPart();
    if (!holder || !holder.appendChild || !days) return;
    awaitShop(entries, again);
    days.control(holder, state.days || {}, shopOf(entries), onChange, { words: wording });
  }

  root.CBLedgerNarrow = { typed: typed, shown: shown, order: order, groupOrder: groupOrder, chips: chips, menus: menus, headingHtml: headingHtml, daysControl: daysControl, shopOf: shopOf, awaitShop: awaitShop };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBLedgerNarrow;
})(typeof window !== 'undefined' ? window : globalThis);
