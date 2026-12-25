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

  /* ── what came back: painted as sent, one table (CBList.nextTable): a row per person, a Total row per currency ── */
  function dayWords(iso) {
    return root.CBUiField && typeof root.CBUiField.dateWords === 'function' ? root.CBUiField.dateWords(iso) : iso; /* the same words as the date box above it */
  }
  var HEADS = ['Person', 'Gross', 'Tax withheld', 'Super', 'Take home'];
  /** one cell; a figure cell carries its column's name, which a narrow screen shows beside the figure */
  function cell(tag, html, at) {
    var named = at > 0 && tag === 'td' ? ' data-label="' + safe(spoken(HEADS[at])) + '"' : EMPTY;
    return '<' + tag + (at > 0 ? ' class="r"' : '') + named + '>' + html + '</' + tag + '>';
  }
  function tableRow(cells, kind) {
    return '<tr' + (kind ? ' class="' + kind + '"' : '') + '>' + cells.map(function (html, at) { return cell(kind === 'head' ? 'th' : 'td', html, at); }).join(EMPTY) + '</tr>';
  }
  function figureCells(one) {
    return [one.gross_minor, one.withheld_minor, one.super_minor, one.net_minor].map(function (minor) { return figureHtml(minor, one.currency); });
  }
  function personRow(person) {
    return [safe(person.name || spoken('Unnamed'))].concat(figureCells(person));
  }
  function totalRow(row) {
    return [safe(spoken('Total')) + ' ' + safe(row.currency)].concat(figureCells(row));
  }
  var named = function (name) { return String(name || EMPTY).trim().toLowerCase(); };
  /** who the answer already lists: by id, and by name for a line kept without an id (a pasted or imported run names the person only) */
  function listed(answer) {
    var ids = {}, names = {};
    (answer.people || []).forEach(function (one) { if (one.employee_id) ids[one.employee_id] = true; else names[named(one.name)] = true; });
    return function (person) { return !!ids[person.id] || !!names[named(person.name)]; };
  }
  /** the people of the shop the answer has no line for: said quietly, so the table adds up to the people list */
  function quietRows(answer) {
    var has = listed(answer);
    var roster = (host().E && host().E.people) || [];
    return roster.filter(function (one) { return !has(one); }).map(function (one) {
      return [safe(one.name), '<span class="quiet">' + safe(spoken('No pay this year')) + '</span>', EMPTY, EMPTY, EMPTY];
    });
  }
  /** the whole answer: the year it read, the people, the totals; or the words for "not yet" and "nobody" */
  function answerHtml(answer) {
    if (!answer || answer.available === false) return '<p class="sub">' + safe(spoken('Pay runs are not kept per person in this shop yet.')) + '</p>';
    var year = answer.year ? '<p class="sub" data-testid="paysum-year">' + safe(spoken('Income year')) + ' ' + safe(answer.year.label) + ' · ' + safe(dayWords(answer.year.start)) + ' – ' + safe(dayWords(answer.year.end)) + '</p>' : EMPTY;
    if (!answer.people || !answer.people.length) return year + '<p class="sub" data-testid="paysum-none">' + safe(spoken('No pay run with a line for each person is posted in this year yet.')) + '</p>';
    return year + tableHtml('paysum-list', answer.people, answer.totals, quietRows(answer)) + '<p class="sub paysum-note">' + safe(spoken('Runs entered as totals only, and moved-in payroll, are not here.')) + '</p>';
  }
  /** one pay table: a row per person, the given quiet rows after them, a Total row per currency. The summary and the pay calendar's day both paint it */
  function tableHtml(testid, people, totals, quiet) {
    var body = people.map(personRow).concat(quiet || []).map(function (cells) { return tableRow(cells); });
    var foot = ((totals && totals.by_currency) || []).map(function (row) { return tableRow(totalRow(row), 'total'); });
    return '<table class="paysum-t" data-testid="' + testid + '"><thead>' + tableRow(HEADS.map(spoken), 'head') + '</thead><tbody>' + body.join(EMPTY) + '</tbody><tfoot>' + foot.join(EMPTY) + '</tfoot></table>';
  }

  /* ── the sheet ── */
  function sheetHtml() {
    return '<h2>' + safe(spoken('Payroll summary')) + '</h2><p class="sub">' + safe(spoken('Each person\u2019s pay for the income year, to the day you pick.')) + '</p>' +
      '<p><label class="sub">' + safe(spoken('To day')) + ' <input data-cbsid="EMP001-I23" class="inp" type="date" data-cbdate id="ps_date" data-testid="paysum-date"></label></p>' +
      '<div id="ps_out" class="paysum-out" role="status" data-testid="paysum-out"></div>' +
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
      outcome: function (answer) { el('ps_out').innerHTML = answerHtml(answer); el('ps_show').textContent = spoken('Update'); /* figures are showing: the button now reads as a refresh */ }
    });
  }
  function open() {
    host().sheet(sheetHtml());
    root.CBPayRun.wide();
    el('ps_show').onclick = function () { show(el('ps_show')); };
    el('ps_date').onchange = function () { if (el('ps_show').textContent === spoken('Update')) show(el('ps_show')); }; /* a new day after figures are showing reads again */
    el('ps_close').onclick = function () { host().closeSheet(); };
  }

  /** the bar button, drawn by cap-payrun.js next to Pay run (the one place that reads the switch) */
  function button() {
    return host().actRow('emp_paysum', '\uD83D\uDCCA', spoken('Payroll summary'), { ok: true }, EMPTY, 'EMP001-B29');
  }
  function wire() {
    if (el('emp_paysum')) el('emp_paysum').onclick = open;
  }

  root.CBPaySummary = { button: button, wire: wire, open: open, answerHtml: answerHtml, tableHtml: tableHtml };
})(typeof window !== 'undefined' ? window : globalThis);
