/* app/risk-calendar.js — the Credit calendar: what customers owe, on the day each bill is due.
 * ID        LIB102
 * OWNER     cb-compliance
 * OWNS      CBRiskCalendar.html(ctx) (the button and the place the calendar is drawn) · the press of that button and of a day
 * CALLED BY app/place-risk-credit.js (the Credit part's `above`); switch word "risk-calendar" (books-form)
 * FLOW      press "Calendar" ──▶ GET /api/books/dues?finance=1&side=customer&by_day=1 ──▶ CBDraw.calendar (one row a bill) ──▶ press a day ──▶ that day's bills
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; the only adding is the grid's own day and month totals, through CBMoney)
 */
'use strict';
(function (root) {
  var KEY = 'cb_risk_calendar';
  /** what one press reads and what is picked */
  var held = { say: null, answer: null, failed: '', day: '', rows: [] };
  if (typeof EP !== 'undefined' && !EP.booksDues) EP.booksDues = { m: 'GET', p: '/api/books/dues', ok: 'y' };

  var on = function () { return typeof root.bookForm === 'function' && root.bookForm('risk-calendar'); };
  var shownBefore = function () { return typeof root.cbStoreRead === 'function' && root.cbStoreRead(KEY, '', { where: 'risk-calendar' }) === '1'; };

  /** the button and the place the calendar is drawn; nothing with the switch off */
  function html(ctx) {
    if (!on() || !root.CBDraw || !root.CBDraw.calendar) return '';
    held.say = ctx.say;
    held.answer = null;
    if (shownBefore()) setTimeout(open, 0);
    return '<p><button type="button" class="btn" data-cbsid="BKS031-B17" data-rk-calendar aria-pressed="' + shownBefore() + '">' + ctx.say.esc(ctx.say.tx('Calendar')) + '</button></p><div data-rk-calendar-box data-testid="rk-calendar"></div>';
  }
  /** "1 bill", "3 bills" */
  var billsWords = function (n) { return held.say.txf(n === 1 ? '{n} bill' : '{n} bills', { n: n }); };
  /** one figure beside the grid, with its count of bills */
  function line(label, figure) {
    var says = held.say;
    return '<p class="hint">' + says.esc(says.tx(label)) + ': <b>' + says.esc(says.money(figure.minor)) + '</b>' + (figure.count ? ' · ' + says.esc(billsWords(figure.count)) : '') + '</p>';
  }
  /** the figures beside the grid, each the server's; a nought is not shown */
  function besides(answer) {
    var cal = answer.calendar, aged = (answer.aged_totals || {}).customer || {}, net = (answer.side_net || {}).customer || {};
    return [
      cal.late.amount_minor && line('Late', { minor: cal.late.amount_minor, count: cal.late.count }),
      cal.later.amount_minor && line('Later than 30 days', { minor: cal.later.amount_minor, count: cal.later.count }),
      aged.not_itemised_minor && line('Not itemised', { minor: aged.not_itemised_minor }),
      net.paid_ahead_minor && line('Paid ahead, not taken off any day', { minor: net.paid_ahead_minor })
    ].filter(Boolean).join('');
  }
  /** the bills of the picked day */
  function dayList() {
    var says = held.say;
    if (!held.day) return '';
    return '<p><b>' + says.esc(says.date(held.day)) + '</b></p><ul>' + held.rows.map(function (bill) {
      return '<li>' + says.esc(bill.name || '') + ' · ' + says.esc(says.money(bill.amount_minor)) + (bill.late ? ' · <span class="rk-neg">' + says.esc(says.tx('Late')) + '</span>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  /** draws the grid, the picked day and the figures, or why it cannot */
  function draw() {
    var box = document.querySelector('[data-rk-calendar-box]'), says = held.say;
    if (!box) return;
    if (held.failed) { box.innerHTML = '<p class="hint">' + says.esc(held.failed) + '</p>'; return; }
    if (!held.answer) return;
    var currency = held.answer.currency, bills = held.answer.calendar.bills;
    var grid = bills.length ? root.CBDraw.calendar(bills, {
      id: 'risk-credit', words: says.tx, selected: held.day,
      day: function (bill) { return bill.due; },
      value: function (bill) { return bill.amount_minor; },
      sum: function (values) { return root.CBMoney.sumMinor(values, currency, function (value) { return value; }); }, /* sum-ok: the grid's own day and month totals */
      format: says.money,
      count: billsWords,
      onPick: function (day, rows) { held.day = day; held.rows = rows; draw(); }
    }) : '<p class="hint">' + says.esc(says.tx('No open bill falls due up to 30 days from today.')) + '</p>';
    box.innerHTML = grid + dayList() + besides(held.answer);
  }
  /** reads the calendar, then draws */
  function open() {
    held.failed = '';
    held.day = '';
    var box = document.querySelector('[data-rk-calendar-box]');
    if (box) box.innerHTML = '<p class="hint">' + held.say.esc(held.say.tx('Loading…')) + '</p>';
    api('booksDues', { query: { finance: '1', side: 'customer', by_day: '1', limit: '1' } }).then(
      function (answer) {
        if (!answer.calendar) held.failed = held.say.tx('The calendar is not ready yet');
        else held.answer = answer;
        draw();
      },
      function (error) { var words = held.say.tx('Could not be read'); held.failed = typeof cbRefusalSaid === 'function' ? cbRefusalSaid(error, words) : words; draw(); }
    );
  }
  /** shows or hides the calendar, and remembers the choice on this device */
  function press(event) {
    var button = event.target.closest && event.target.closest('[data-rk-calendar]');
    if (!button) return;
    var show = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(show));
    try { root.localStorage.setItem(KEY, show ? '1' : '0'); } catch (failure) { if (typeof root.cbQuiet === 'function') root.cbQuiet('risk-calendar: the choice could not be saved', failure); }
    if (show) open();
    else document.querySelector('[data-rk-calendar-box]').innerHTML = '';
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', press);

  root.CBRiskCalendar = { html: html };
  if (typeof module !== 'undefined') module.exports = root.CBRiskCalendar;
})(typeof window !== 'undefined' ? window : globalThis);
