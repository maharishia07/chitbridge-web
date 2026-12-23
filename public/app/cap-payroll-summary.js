/* public/app/cap-payroll-summary.js — People > Payroll summary: each person's pay for the income year to a day you pick, read from the people lines of posted pay runs (payroll build S07, 23 Dec 2026). Read only: nothing is saved.
 * ID        EMP001
 * OWNER     cb-people
 * RISK      privacy, money (what each person was paid; the api answers the owner and the in-house accountant only)
 * OWNS      the Payroll summary button (drawn by cap-payrun.js bar, only while the shop's payroll_suite switch is on) · the summary sheet (sheetHtml · rowHtml · totalsHtml · open)
 * CALLED BY public/app/cap-payrun.js (bar calls CBPaySummary.button); loaded by public/employees.html after cap-payrun.js
 * FLOW      button ──▶ the sheet ──▶ pick the day ──▶ Show ──▶ GET /api/people/payroll/ytd?as_at= ──▶ the income year, one row per person, the servers totals ──▶ or the servers sentence when it refuses
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * ⭐ NOTHING IS CALCULATED HERE: every figure is a whole minor-unit number the api sent, moved to major units by the one money unit and shown by fmtMoney (CBPayRun.figureOf, the one painter). No sum, no rate: e2e/payroll-summary-no-figure-logic.test.cjs fails if this file does arithmetic on a figure.
 * ⭐ NOT THE WAGES BOX OF THE RETURN: a run entered as totals only, and payroll moved in from another program, have no line for each person and are not in this list. The sheet says so in words, and never shows the W1 or W2 figure.
 * Host globals: CBEmployees.inPlace (call · sheet · closeSheet) · CBPayRun.figureOf · CBPayDetails.refusalHtml · CBAction · esc · tx.
 */
(function (root) {
  'use strict';
  var EMPTY = String();

  function spoken(text) {
    return typeof root.tx === 'function' ? root.tx(text) : text;
  }
  function safe(text) {
    return root.esc(text);
  }
  function host() {
    return root.CBEmployees.inPlace;
  }
  function el(id) {
    return root.document.getElementById(id);
  }
  function figureHtml(minor, cur) {
    return safe(root.CBPayRun.figureOf(minor, cur));
  }

  /* ── what came back: painted as sent ── */
  function rowHtml(person) {
    return '<li class="sub" style="margin-bottom:10px" data-testid="paysum-row"><b>' + safe(person.name || spoken('Unnamed')) + '</b><br>' + safe(spoken('Gross')) + ' ' + figureHtml(person.gross_minor, person.currency) +
      ' · ' + safe(spoken('Tax withheld')) + ' ' + figureHtml(person.withheld_minor, person.currency) + ' · ' + safe(spoken('Super')) + ' ' + figureHtml(person.super_minor, person.currency) +
      ' · ' + safe(spoken('Take home')) + ' ' + figureHtml(person.net_minor, person.currency) + '</li>';
  }
  function totalsHtml(totals) {
    return ((totals && totals.by_currency) || []).map(function (row) {
      return safe(spoken('Total')) + ' ' + safe(row.currency) + ': ' + safe(spoken('Gross')) + ' ' + figureHtml(row.gross_minor, row.currency) + ' · ' + safe(spoken('Tax withheld')) + ' ' + figureHtml(row.withheld_minor, row.currency) +
        ' · ' + safe(spoken('Super')) + ' ' + figureHtml(row.super_minor, row.currency) + ' · ' + safe(spoken('Take home')) + ' ' + figureHtml(row.net_minor, row.currency);
    }).join('<br>');
  }
  /** the whole answer: the year it read, the people, the totals; or the words for "not yet" and "nobody" */
  function answerHtml(answer) {
    if (!answer || answer.available === false) return '<p class="sub">' + safe(spoken('Pay runs are not kept per person in this shop yet.')) + '</p>';
    var year = answer.year ? '<p class="sub" data-testid="paysum-year">' + safe(spoken('Income year')) + ' ' + safe(answer.year.label) + ' · ' + safe(answer.year.start) + ' – ' + safe(answer.year.end) + '</p>' : EMPTY;
    if (!answer.people || !answer.people.length) return year + '<p class="sub" data-testid="paysum-none">' + safe(spoken('No pay run with a line for each person is posted in this year yet.')) + '</p>';
    return year + '<ul class="sx-count" style="list-style:none;padding:0" data-testid="paysum-list">' + answer.people.map(rowHtml).join(EMPTY) + '</ul><div class="sub" data-testid="paysum-totals">' + totalsHtml(answer.totals) + '</div>';
  }

  /* ── the sheet ── */
  function sheetHtml() {
    return '<h2>' + safe(spoken('Payroll summary')) + '</h2><p class="sub">' + safe(spoken('Each person\u2019s pay for the income year, to the day you pick. Runs entered as totals only, and payroll moved in from another program, have no line for each person and are not here.')) + '</p>' +
      '<p><label class="sub">' + safe(spoken('To day')) + ' <input data-cbsid="EMP001-I23" class="inp" type="date" data-cbdate id="ps_date" data-testid="paysum-date"></label></p>' +
      '<div id="ps_out" class="emp-out" role="status" data-testid="paysum-out"></div>' +
      '<p><button data-cbsid="EMP001-B27" type="button" class="act" id="ps_show" data-testid="paysum-show">' + safe(spoken('Show')) + '</button> ' +
      '<button data-cbsid="EMP001-B28" type="button" class="act quiet" id="ps_close" data-testid="paysum-close">' + safe(spoken('Close')) + '</button></p>';
  }
  function show(button) {
    var day = el('ps_date').value;
    if (!day) { el('ps_out').textContent = spoken('Pick the day first.'); return; }
    root.CBAction.run(button, function () { return host().call('GET', '/api/people/payroll/ytd?as_at=' + encodeURIComponent(day)); }, {
      key: 'paysum-show',
      done: spoken('Done.'),
      onFail: function (words, failure) { el('ps_out').innerHTML = root.CBPayDetails.refusalHtml(failure, 'paysum-refusal'); },
      outcome: function (answer) { el('ps_out').innerHTML = answerHtml(answer); }
    });
  }
  function open() {
    host().sheet(sheetHtml());
    el('ps_show').onclick = function () { show(el('ps_show')); };
    el('ps_close').onclick = function () { host().closeSheet(); };
  }

  /** the bar button, drawn by cap-payrun.js next to Pay run (the one place that reads the switch) */
  function button() {
    return host().actRow('emp_paysum', '\uD83D\uDCCA', spoken('Payroll summary'), { ok: true }, EMPTY, 'EMP001-B29');
  }
  function wire() {
    if (el('emp_paysum')) el('emp_paysum').onclick = open;
  }

  root.CBPaySummary = { button: button, wire: wire, open: open, answerHtml: answerHtml };
})(typeof window !== 'undefined' ? window : globalThis);
