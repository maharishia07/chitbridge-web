/* public/app/cap-payrun.js — People > Pay run: pick the pay day, type hours where pay is hourly, see what each person is paid, worked out by the server (payroll build S04, 23 Dec 2026). Work out is a preview (nothing saved); Post puts the worked-out run in the books.
 * ID        EMP001
 * OWNER     cb-people
 * RISK      privacy, money (what each person is paid; the api answers the owner and the in-house accountant only)
 * OWNS      varianceHtml (the server's change against the person's last posted line, S04) · figureOf (the one painter of a minor-unit figure, also used by cap-payroll-summary.js) · the Pay run button (bar, shown only while the shop's payroll_suite switch is on) · the Pay run sheet (sheetHtml · work · lineHtml · totalsHtml)
 * CALLED BY public/app/cap-employees.js (paintBar calls CBPayRun.bar); loaded by public/employees.html after cap-pay-details.js
 * FLOW      bar ──▶ GET /api/entities/policy (flags.payroll_suite) ──▶ the button ──▶ the sheet lists the people ──▶ Work out ──▶ POST /api/people/pay-calc ──▶ each line, or the servers sentence beside the person ──▶ the servers totals ──▶ Post ──▶ POST /api/people/pay-run (lines + period + basis) ──▶ posted · held for the owner · figures changed, work out again
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * ⭐ NOTHING IS CALCULATED HERE: every figure painted is a whole minor-unit number the api sent, moved to major units by the one money unit (CBMoney.toMajor) and shown by fmtMoney. No sum, no rate, no tax: e2e/payrun-no-figure-logic.test.cjs fails if this file does arithmetic on a figure.
 * ⭐ WHO MAY is the servers: this file restates no seat rule. A refusal (403, 409 off, a line refused) is painted as it came, with its code (CBPayDetails.refusalHtml, the one painter).
 * ⭐ POSTING (slice S05): Post sends the SAME lines with the pay period and the basis the last Work out answered; the server works the run out again and refuses (409 PAY_RUN_CHANGED) when a figure moved, so what is posted is always what was shown. A held run (202, the owner approves first) and a repeat (duplicate) are said in words; nothing here decides either.
 * Host globals: CBEmployees.inPlace (call · sheet · actRow · closeSheet · E) · CBPayDetails · CBMoney · fmtMoney · esc · tx · CBAction.
 */
(function (root) {
  'use strict';
  var EMPTY = String();
  var MAX_LINES = 200; /* the api takes 1 to 200 lines in one request */
  var state = { cur: EMPTY, basis: EMPTY }; /* basis: the stamp of the figures last worked out, sent back unread */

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
  /** a minor-unit figure the api sent, in a currency: the unit move is CBMoneys, the painting fmtMoneys; no currency, no figure */
  function figureOf(minor, cur) {
    if (!cur || !root.CBMoney || typeof minor !== 'number') return '\u2014';
    return root.fmtMoney(root.CBMoney.toMajor(minor, cur), cur);
  }
  /** the people this sheet lists: the ones switched on, in the order the list has them, at most what one request takes */
  function people() {
    return (host().E.people || []).filter(function (one) { return one.state !== 'off'; }).slice(0, MAX_LINES);
  }

  /* ── the sheet: the three days in one row, one line per person (name · hours), the worked figures under it, the actions held in view ── */
  function rowHtml(person, at) {
    var key = String(at);
    return '<li class="pr-row" data-testid="payrun-row-' + key + '"><b class="pr-name">' + safe(person.name) + '</b> ' +
      '<input data-cbsid="EMP001-I20" class="inp pr-hours" id="pr_h_' + key + '" inputmode="decimal" aria-label="' + safe(spoken('Hours') + ' ' + person.name) + '" data-testid="payrun-hours-' + key + '"> ' +
      '<div class="pr-result" id="pr_r_' + key + '" data-testid="payrun-result-' + key + '"></div></li>';
  }
  function dayBox(code, id, testid, words) {
    return '<label>' + safe(spoken(words)) + ' <input data-cbsid="' + code + '" class="inp" type="date" data-cbdate id="' + id + '" data-testid="' + testid + '"></label>';
  }
  function daysHtml() {
    return '<div class="pr-days">' + dayBox('EMP001-I19', 'pr_date', 'payrun-date', 'Pay day') + dayBox('EMP001-I21', 'pr_from', 'payrun-from', 'Pay period from') + dayBox('EMP001-I22', 'pr_to', 'payrun-to', 'to') + '</div>';
  }
  function footHtml() {
    var post = host().actRow('pr_post', '\u2713', spoken('Post this run'), { ok: true }, EMPTY, 'EMP001-B25');
    return '<div class="pr-foot"><div id="pr_out" class="emp-out" role="status" data-testid="payrun-out"></div>' +
      '<button data-cbsid="EMP001-B24" type="button" class="act" id="pr_work" data-testid="payrun-work">' + safe(spoken('Work out')) + '</button> ' + post + ' ' +
      '<button data-cbsid="EMP001-B26" type="button" class="act quiet" id="pr_close" data-testid="payrun-close">' + safe(spoken('Close')) + '</button></div>';
  }
  function sheetHtml(list) {
    return '<h2>' + safe(spoken('Pay run')) + '</h2><p class="sub">' + safe(spoken('Pick the pay day. Type hours for hourly pay.')) + '</p>' + daysHtml() +
      '<div class="pr-headrow" aria-hidden="true"><span>' + safe(spoken('Name')) + '</span><span class="pr-hours">' + safe(spoken('Hours')) + '</span></div>' +
      '<ul class="pr-list" data-testid="payrun-list">' + list.map(rowHtml).join(EMPTY) + '</ul>' +
      '<div id="pr_totals" class="pr-totals" role="status" data-testid="payrun-totals"></div>' + footHtml();
  }
  /** the request body: the pay day, and for each person their id and the hours when typed */
  function bodyOf(list) {
    return {
      pay_date: el('pr_date').value,
      extra_pay_period: false,
      lines: list.map(function (person, at) {
        var typed = el('pr_h_' + at).value.trim();
        return typed ? { person_id: person.id, hours: typed } : { person_id: person.id };
      })
    };
  }

  /** the post body: what Work out sent, the pay period typed, and the basis the server stamped on the figures shown */
  function postBodyOf(list) {
    var body = bodyOf(list);
    body.period_from = el('pr_from').value;
    body.period_to = el('pr_to').value;
    body.basis = state.basis;
    return body;
  }

  /* ── what came back: painted as sent ── */
  var FIGURES = [['Gross', 'gross_minor'], ['Tax withheld', 'withheld_minor'], ['Super', 'super_minor'], ['Take home', 'net_minor']];
  /** the four figures of a line or a total, each under its name, in columns that line up from row to row */
  function figuresHtml(one, cur) {
    return '<span class="pr-figs">' + FIGURES.map(function (pair) { return '<span><i>' + safe(spoken(pair[0])) + '</i> <b>' + safe(figureOf(one[pair[1]], cur)) + '</b></span>'; }).join(' ') + '</span>';
  }
  function lineHtml(line, cur) {
    if (line.refused) return refusedHtml(line.refused);
    return figuresHtml(line, cur) + varianceHtml(line, cur);
  }
  /** a plus sign for a rise (the server's own minus sign is already in a drop) */
  function signOf(minor) {
    return minor > 0 ? '+' : EMPTY;
  }
  /** the server's variance against the person's last posted line, painted as sent: the change with its sign, and the day it is against; a first run says so in words */
  function varianceHtml(line, cur) {
    if (!line.last) return '<span class="sub pr-note" data-testid="payrun-first">' + safe(spoken('First run for this person.')) + '</span>';
    var change = line.change ? ' ' + signOf(line.change.gross_minor) + safe(figureOf(line.change.gross_minor, cur)) : EMPTY;
    return '<span class="sub pr-note" data-testid="payrun-variance">' + safe(spoken('Last run')) + ' ' + safe(line.last.pay_date) + ': ' + safe(spoken('Gross')) + ' ' + safe(figureOf(line.last.gross_minor, cur)) + (change ? ' · ' + safe(spoken('Change')) + change : EMPTY) + '</span>';
  }
  /** a refused line: the servers sentence and its code, stamped for the error register */
  function refusedHtml(refused) {
    return '<span role="alert" data-cb-error-code="' + safe(refused.code || 'PAY_CALC_REFUSED') + '">' + safe(refused.reason || spoken('This line was not worked out.')) + '</span>';
  }
  function totalsHtml(totals) {
    if (!totals || !totals.by_currency || !totals.by_currency.length) return safe(spoken('Totals show when every line is worked out.'));
    return totals.by_currency.map(function (row) {
      return '<div class="pr-total"><b class="pr-name">' + safe(spoken('Total')) + ' ' + safe(row.currency) + '</b>' + figuresHtml(row, row.currency) + '</div>';
    }).join(EMPTY);
  }
  /** once the run is worked out, Post is the main action and Work out steps back */
  function lead(worked) {
    [['pr_post', worked], ['pr_work', !worked]].forEach(function (pair) {
      var button = el(pair[0]);
      if (button && button.classList) button.classList.toggle('quiet', !pair[1]);
    });
  }
  function paint(list, answer) {
    var cur = (answer.totals && answer.totals.by_currency && answer.totals.by_currency[0] && answer.totals.by_currency[0].currency) || state.cur;
    list.forEach(function (person, at) {
      var line = answer.lines[at];
      if (el('pr_r_' + at) && line) el('pr_r_' + at).innerHTML = lineHtml(line, cur);
    });
    el('pr_totals').innerHTML = totalsHtml(answer.totals);
    state.basis = answer.basis || EMPTY;
    lead(!!state.basis);
  }
  function work(button, list) {
    el('pr_out').textContent = EMPTY;
    if (!el('pr_date').value) { el('pr_out').textContent = spoken('Pick the pay day first.'); return; }
    root.CBAction.run(button, function () { return host().call('POST', '/api/people/pay-calc', bodyOf(list)); }, {
      key: 'payrun-work',
      done: spoken('Worked out. Nothing was saved.'),
      onFail: function (words, failure) { el('pr_out').innerHTML = root.CBPayDetails.refusalHtml(failure, 'payrun-refusal'); },
      outcome: function (answer) { paint(list, answer); }
    });
  }
  /** what a post answered, in words: held for the owner (202, no entry), already posted (a repeat), or posted */
  function postedWords(answer) {
    if (answer && answer.state === 'waiting_accept') return spoken('Sent to the owner to approve. Nothing is in the books yet.');
    if (answer && answer.duplicate) return spoken('This run was already posted. Nothing was added.');
    return spoken('Posted to the books.');
  }
  function post(button, list) {
    el('pr_out').textContent = EMPTY;
    if (!state.basis) { el('pr_out').textContent = spoken('Work the run out first, then post it.'); return; }
    if (!el('pr_date').value || !el('pr_from').value || !el('pr_to').value) { el('pr_out').textContent = spoken('Pick the pay day and the pay period first.'); return; }
    root.CBAction.run(button, function () { return host().call('POST', '/api/people/pay-run', postBodyOf(list)); }, {
      key: 'payrun-post',
      done: spoken('Done.'),
      onFail: function (words, failure) { el('pr_out').innerHTML = root.CBPayDetails.refusalHtml(failure, 'payrun-refusal'); },
      outcome: function (answer) { el('pr_out').textContent = postedWords(answer); }
    });
  }
  /** the pay sheets are wider than a person's sheet: room for the figures side by side (the next sheet() puts it back) */
  function wide() {
    var node = el('emp_sheet');
    if (node && node.classList) node.classList.add('wide');
  }
  function open() {
    var list = people();
    state.cur = root.CBPayDetails.rateCurrency({});
    state.basis = EMPTY;
    host().sheet(sheetHtml(list));
    wide();
    el('pr_work').onclick = function () { work(el('pr_work'), list); };
    el('pr_post').onclick = function () { post(el('pr_post'), list); };
    el('pr_close').onclick = function () { host().closeSheet(); };
  }

  /* ── the buttons: present only while the shops payroll_suite switch is on; each carries its written step number (Pay items is step 1: cap-pay-details.js) ── */
  /** with the suite on, the line saying pay is not done here is no longer true: take it off */
  function dropNotDone() {
    var line = root.document && root.document.querySelector && root.document.querySelector('[data-testid="emp-payroll"]');
    if (line) line.remove();
  }
  function bar(node) {
    host().call('GET', '/api/entities/policy').then(function (answer) {
      if (!node || el('emp_payrun') || !answer || !answer.flags || answer.flags.payroll_suite !== 'on') return;
      dropNotDone();
      node.insertAdjacentHTML('beforeend', '<span class="emp-add" data-step="2">' + host().actRow('emp_payrun', '\uD83D\uDCB5', spoken('Pay run'), { ok: true }, EMPTY, 'EMP001-B23') + '</span>');
      if (el('emp_payrun')) el('emp_payrun').onclick = open;
      if (root.CBPaySummary) { node.insertAdjacentHTML('beforeend', '<span class="emp-add" data-step="3">' + root.CBPaySummary.button() + '</span>'); root.CBPaySummary.wire(); } /* S07: the Payroll summary, beside Pay run, under the same switch */
      if (root.CBPayCalendar) { node.insertAdjacentHTML('beforeend', '<span class="emp-add emp-aside">' + root.CBPayCalendar.button() + '</span>'); root.CBPayCalendar.wire(); } /* payui-1224: the pay calendar, a view beside the three steps */
    }, function () { /* no policy answer: no button; the pay screens stay as they were */ });
  }

  root.CBPayRun = { bar: bar, open: open, wide: wide, lineHtml: lineHtml, totalsHtml: totalsHtml, postedWords: postedWords, figureOf: figureOf };
})(typeof window !== 'undefined' ? window : globalThis);
