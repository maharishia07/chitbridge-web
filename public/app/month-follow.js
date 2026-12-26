/* app/month-follow.js — a calendar beside a list of dated rows: scroll one and the other goes to the same month. Position only, nothing is filtered or read.
 * OWNS      CBMonthFollow.tie({ calendar, list, state, byDate, moved }) → { follow(from, month), go(month), show(item, month) } · monthAtTop(pane, selector, monthOf) · rowOfMonth(list, month)
 * ID        CMP103
 * CALLED BY bank-group-window.js (the payments window) · books-ledger-window.js (a ledger's window)
 * FLOW      a pane scrolls → the month at its top → the other pane goes to that month's first row or table · the list is left alone while its order is not by date (byDate() false)
 * CARD      14-accounting/books
 * OWNER     cb-finance
 * RISK      ui (read only)
 */
'use strict';

(function (root) {
  /** how long the pane that was moved leads: the scroll it causes in the other one is not read back as a move of its own */
  var LEAD_MS = 300;

  /** the month at the top of a pane: of the calendar's month tables, or of the list's rows */
  function monthAtTop(pane, selector, monthOf) {
    var edge = pane.getBoundingClientRect().top + 24;
    var first = Array.prototype.find.call(pane.querySelectorAll(selector), function (one) { return one.getBoundingClientRect().bottom > edge; });
    return first ? monthOf(first) : '';
  }

  /** bring a pane to a table or a row */
  function scrollTo(pane, target) {
    if (target) pane.scrollTop += target.getBoundingClientRect().top - pane.getBoundingClientRect().top;
  }

  /** the month's first row; for a month with no entry, the row of the next earlier day (whichever way the list runs); null when there is none earlier */
  function rowOfMonth(list, month) {
    var rows = Array.prototype.slice.call(list.querySelectorAll('[data-day]'));
    var own = rows.filter(function (row) { return row.dataset.day.slice(0, 7) === month; })[0];
    if (own) return own;
    var best = null;
    rows.forEach(function (row) { if (row.dataset.day.slice(0, 7) < month && (!best || row.dataset.day > best.dataset.day)) best = row; });
    return best;
  }

  /** tie the two panes of a freshly drawn window. `state` keeps { month, calTop } over redraws; `moved(month)` is told after both panes stand on it */
  function tieViews(parts) {
    var calendar = parts.calendar, list = parts.list, state = parts.state, leading = '', timer = null;
    function follow(from, month) {
      if (!month || month === state.month || (leading && leading !== from)) return;
      leading = from;
      clearTimeout(timer);
      timer = setTimeout(function () { leading = ''; }, LEAD_MS);
      state.month = month;
      if (from !== 'calendar') scrollTo(calendar, calendar.querySelector('[data-cbcal-month="' + month + '"]'));
      if (from !== 'list' && parts.byDate()) scrollTo(list, rowOfMonth(list, month));
      if (parts.moved) parts.moved(month);
    }
    calendar.scrollTop = state.calTop || 0;
    calendar.onscroll = function () { state.calTop = calendar.scrollTop; follow('calendar', monthAtTop(calendar, '[data-cbcal-month]', function (table) { return table.dataset.cbcalMonth; })); };
    list.addEventListener('scroll', function () { if (parts.byDate()) follow('list', monthAtTop(list, '[data-day]', function (row) { return row.dataset.day.slice(0, 7); })); });
    /* a month chosen elsewhere (a month box): both panes go there, whatever led before */
    /* show one item of the calendar (a day's cell) without the scroll that takes being read back as a move of the calendar */
    function show(item, month) {
      var box = item.getBoundingClientRect(), pane = calendar.getBoundingClientRect();
      if (box.top >= pane.top && box.bottom <= pane.bottom) return;
      leading = 'show';
      clearTimeout(timer);
      timer = setTimeout(function () { leading = ''; }, LEAD_MS);
      state.month = month;
      scrollTo(calendar, item);
    }
    return { follow: follow, show: show, go: function (month) { if (!month) return; leading = ''; state.month = ''; follow('month', month); } };
  }

  root.CBMonthFollow = { tie: tieViews, monthAtTop: monthAtTop, rowOfMonth: rowOfMonth };
  if (typeof module !== 'undefined') module.exports = root.CBMonthFollow;
})(typeof window !== 'undefined' ? window : globalThis);
