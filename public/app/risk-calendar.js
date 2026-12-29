/* app/risk-calendar.js — the calendar in the late window: the late bills on the day each was due.
 * ID        LIB102
 * OWNER     cb-compliance
 * OWNS      the late list window's List | Calendar (CBRiskCalendar.inWindow · choose · onDay)
 * CALLED BY app/cap-books-risk.js (the window); switch word "risk-calendar" (books-form)
 * FLOW      press "Calendar" in the window ──▶ GET /api/books/dues?finance=1&side=customer&by_day=1 ──▶ CBDraw.calendar (one row a bill) ──▶ press a day ──▶ that day's bills
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; the only adding is the grid's own day and month totals, through CBMoney)
 */
'use strict';
(function (root) {
  /** the page's writers, as the window handed them over */
  var held = { say: null };
  /** the late list's own view: which of the two is chosen, kept while the page is open */
  var shown = { as: 'list' };
  if (typeof EP !== 'undefined' && !EP.booksDues) EP.booksDues = { m: 'GET', p: '/api/books/dues', ok: 'y' };

  var on = function () { return typeof root.bookForm === 'function' && root.bookForm('risk-calendar'); };

  /** "1 bill", "3 bills" */
  var billsWords = function (n) { return held.say.txf(n === 1 ? '{n} bill' : '{n} bills', { n: n }); };
  /** the bills that make the window's own sum: all late ones, or those of its age, of the customers the list holds */
  function windowBills(popup) {
    var mine = {};
    popup.rows.forEach(function (row) { mine[row.party_id] = true; });
    return popup.bills.filter(function (bill) { return mine[bill.party_id] && (popup.band === 'any' ? bill.late : bill.age === popup.band); });
  }
  /** the server's total for the bills the grid asks about: one day's, else their month's. The page adds nothing */
  function totalOf(sums) {
    return function (bills) {
      if (!bills.length) return 0;
      var oneDay = bills.every(function (bill) { return bill.due === bills[0].due; }); /* sum-ok: compares due dates, not amounts */
      return sums[oneDay ? bills[0].due : bills[0].due.slice(0, 7)];
    };
  }
  /** the month tables above the list; a press on a day narrows the list to that day's customers, a second press puts them back */
  function windowGrid(popup) {
    var says = held.say;
    if (popup.q) return '<p class="hint">' + says.esc(says.tx('Clear the search to see the calendar')) + '</p>'; /* the day totals are of everybody */
    if (popup.billsFailed) return '<p class="hint">' + says.esc(popup.billsFailed) + '</p>';
    if (!popup.bills) return '<p class="hint">' + says.esc(says.tx('Loading…')) + '</p>';
    var bills = windowBills(popup);
    if (!bills.length) return '<p class="hint">' + says.esc(says.tx('No bill here has a due day.')) + '</p>';
    return root.CBDraw.calendar(bills, {
      id: 'risk-window', words: says.tx, selected: popup.day,
      day: function (bill) { return bill.due; },
      value: function (bill) { return bill; },
      sum: totalOf(popup.sums[popup.band === 'any' ? 'late' : popup.band]),
      format: says.money,
      count: billsWords,
      onPick: function (day) { popup.day = day; paintWindow(popup); popup.list.refresh(root.rkShown(popup)); }
    });
  }
  /** the two choices and, when Calendar is chosen, the grid */
  function paintWindow(popup) {
    var slot = popup.dialog.querySelector('[data-rk-view]'), says = held.say;
    if (!slot) return;
    var choice = function (as, words) { return '<button type="button" class="optchip" data-cbsid="BKS031-B17" data-rk-as="' + as + '" aria-pressed="' + (shown.as === as) + '">' + says.esc(says.tx(words)) + '</button>'; };
    slot.innerHTML = '<p class="rk-days">' + choice('list', 'List') + choice('calendar', 'Calendar') + '</p>' + (shown.as === 'calendar' ? windowGrid(popup) : '');
    if (popup.dialog.classList) popup.dialog.classList.toggle('rk-cal', shown.as === 'calendar'); /* wide screens: calendar left, list right */
    var body = popup.dialog.querySelector('.mbody');
    if (body && !popup.day) body.scrollTop = 0; /* the month's name and arrows stay in view */
  }
  /** the open bills by day, read once for this window */
  function readWindow(popup) {
    popup.asked = true;
    api('booksDues', { query: { finance: '1', side: 'customer', by_day: '1', limit: '1' } }).then(
      function (answer) {
        var calendar = answer.calendar;
        if (calendar && calendar.sums) { popup.sums = calendar.sums; popup.bills = calendar.bills; }
        else popup.billsFailed = held.say.tx('The calendar is not ready yet');
        paintWindow(popup);
      },
      function (error) { var words = held.say.tx('Could not be read'); popup.billsFailed = typeof cbRefusalSaid === 'function' ? cbRefusalSaid(error, words) : words; paintWindow(popup); }
    );
  }
  /** called by the late list each time its rows are read: the choices stand at its top, with the switch on */
  function inWindow(popup, says) {
    if (!on() || !root.CBDraw || !root.CBDraw.calendar) return;
    held.say = says;
    popup.day = '';
    paintWindow(popup);
    if (shown.as === 'calendar' && !popup.asked) readWindow(popup);
  }
  /** List or Calendar was pressed */
  function choose(popup, as) {
    shown.as = as;
    popup.day = '';
    paintWindow(popup);
    popup.list.refresh(root.rkShown(popup));
    if (as === 'calendar' && !popup.asked) readWindow(popup);
  }
  /** the list's rows, narrowed to the customers with a bill due on the picked day */
  function onDay(popup, rows) {
    if (shown.as !== 'calendar' || !popup.day || !popup.bills) return rows;
    var that = {};
    windowBills(popup).forEach(function (bill) { if (bill.due === popup.day) that[bill.party_id] = true; });
    return rows.filter(function (row) { return that[row.party_id]; });
  }

  root.CBRiskCalendar = { inWindow: inWindow, choose: choose, onDay: onDay };
  if (typeof module !== 'undefined') module.exports = root.CBRiskCalendar;
})(typeof window !== 'undefined' ? window : globalThis);
