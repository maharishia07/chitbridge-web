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

  /* ── the sheet ── */
  function rowHtml(person, at) {
    var key = String(at);
    return '<li class="emp-act" data-testid="payrun-row-' + key + '"><b>' + safe(person.name) + '</b> ' +
      '<input data-cbsid="EMP001-I20" class="inp" id="pr_h_' + key + '" inputmode="decimal" placeholder="' + safe(spoken('Hours')) + '" style="max-width:90px" aria-label="' + safe(spoken('Hours')) + '" data-testid="payrun-hours-' + key + '"> ' +
      '<span class="sub" id="pr_r_' + key + '" data-testid="payrun-result-' + key + '"></span></li>';
  }
  function sheetHtml(list) {
    var post = host().actRow('pr_post', '\u2713', spoken('Post this run'), { ok: true }, EMPTY, 'EMP001-B25');
    return '<h2>' + safe(spoken('Pay run')) + '</h2><p class="sub">' + safe(spoken('Pick the pay day. Type hours for hourly pay.')) + '</p>' +
      '<p><label class="sub">' + safe(spoken('Pay day')) + ' <input data-cbsid="EMP001-I19" class="inp" type="date" data-cbdate id="pr_date" data-testid="payrun-date"></label></p>' +
      '<p class="sub"><label>' + safe(spoken('Pay period from')) + ' <input data-cbsid="EMP001-I21" class="inp" type="date" data-cbdate id="pr_from" data-testid="payrun-from"></label> <label>' + safe(spoken('to')) + ' <input data-cbsid="EMP001-I22" class="inp" type="date" data-cbdate id="pr_to" data-testid="payrun-to"></label></p>' +
      '<ul class="sx-count" style="list-style:none;padding:0" data-testid="payrun-list">' + list.map(rowHtml).join(EMPTY) + '</ul>' +
      '<div id="pr_totals" class="sub" role="status" data-testid="payrun-totals"></div><div id="pr_out" class="emp-out" role="status" data-testid="payrun-out"></div>' +
      '<p><button data-cbsid="EMP001-B24" type="button" class="act" id="pr_work" data-testid="payrun-work">' + safe(spoken('Work out')) + '</button> ' + post + ' ' +
      '<button data-cbsid="EMP001-B26" type="button" class="act quiet" id="pr_close" data-testid="payrun-close">' + safe(spoken('Close')) + '</button></p>';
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
  function lineHtml(line, cur) {
    if (line.refused) return refusedHtml(line.refused);
    return safe(spoken('Gross')) + ' ' + safe(figureOf(line.gross_minor, cur)) + ' · ' + safe(spoken('Tax withheld')) + ' ' + safe(figureOf(line.withheld_minor, cur)) +
      ' · ' + safe(spoken('Super')) + ' ' + safe(figureOf(line.super_minor, cur)) + ' · ' + safe(spoken('Take home')) + ' ' + safe(figureOf(line.net_minor, cur)) + varianceHtml(line, cur);
  }
  /** a plus sign for a rise (the server's own minus sign is already in a drop) */
  function signOf(minor) {
    return minor > 0 ? '+' : EMPTY;
  }
  /** the server's variance against the person's last posted line, painted as sent: the change with its sign, and the day it is against; a first run says so in words */
  function varianceHtml(line, cur) {
    if (!line.last) return '<br><span class="sub" data-testid="payrun-first">' + safe(spoken('First run for this person.')) + '</span>';
    var change = line.change ? ' ' + signOf(line.change.gross_minor) + safe(figureOf(line.change.gross_minor, cur)) : EMPTY;
    return '<br><span class="sub" data-testid="payrun-variance">' + safe(spoken('Last run')) + ' ' + safe(line.last.pay_date) + ': ' + safe(spoken('Gross')) + ' ' + safe(figureOf(line.last.gross_minor, cur)) + (change ? ' · ' + safe(spoken('Change')) + change : EMPTY) + '</span>';
  }
  /** a refused line: the servers sentence and its code, stamped for the error register */
  function refusedHtml(refused) {
    return '<span role="alert" data-cb-error-code="' + safe(refused.code || 'PAY_CALC_REFUSED') + '">' + safe(refused.reason || spoken('This line was not worked out.')) + '</span>';
  }
  function totalsHtml(totals) {
    if (!totals || !totals.by_currency || !totals.by_currency.length) return safe(spoken('Totals show when every line is worked out.'));
    return totals.by_currency.map(function (row) {
      return safe(spoken('Total')) + ' ' + safe(row.currency) + ': ' + safe(spoken('Gross')) + ' ' + safe(figureOf(row.gross_minor, row.currency)) + ' · ' + safe(spoken('Tax withheld')) + ' ' + safe(figureOf(row.withheld_minor, row.currency)) +
        ' · ' + safe(spoken('Super')) + ' ' + safe(figureOf(row.super_minor, row.currency)) + ' · ' + safe(spoken('Take home')) + ' ' + safe(figureOf(row.net_minor, row.currency));
    }).join('<br>');
  }
  function paint(list, answer) {
    var cur = (answer.totals && answer.totals.by_currency && answer.totals.by_currency[0] && answer.totals.by_currency[0].currency) || state.cur;
    list.forEach(function (person, at) {
      var line = answer.lines[at];
      if (el('pr_r_' + at) && line) el('pr_r_' + at).innerHTML = lineHtml(line, cur);
    });
    el('pr_totals').innerHTML = totalsHtml(answer.totals);
    state.basis = answer.basis || EMPTY;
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
  function open() {
    var list = people();
    state.cur = root.CBPayDetails.rateCurrency({});
    host().sheet(sheetHtml(list));
    el('pr_work').onclick = function () { work(el('pr_work'), list); };
    el('pr_post').onclick = function () { post(el('pr_post'), list); };
    el('pr_close').onclick = function () { host().closeSheet(); };
  }

  /* ── the button: present only while the shops payroll_suite switch is on ── */
  /* today's only door to the past pay runs (app/cap-pay-runs.js, the first part of the Payroll page): it goes when that page mounts the list. The way back is the sheet's one close */
  function pastDoor(node) {
    if (!root.CBPayRuns) return;
    node.insertAdjacentHTML('beforeend', '<span class="emp-add">' + host().actRow('emp_payruns', '\uD83D\uDCC5', spoken('Past pay runs'), { ok: true }, EMPTY, 'EMP001-B34') + '</span>');
    el('emp_payruns').onclick = function () {
      host().sheet('<h2>' + safe(spoken('Past pay runs')) + '</h2><div id="payruns_here"></div>');
      root.CBPayRuns.mount(el('payruns_here'), { call: host().call });
    };
  }
  function bar(node) {
    host().call('GET', '/api/entities/policy').then(function (answer) {
      if (!node || el('emp_payrun') || !answer || !answer.flags || answer.flags.payroll_suite !== 'on') return;
      node.insertAdjacentHTML('beforeend', '<span class="emp-add">' + host().actRow('emp_payrun', '\uD83D\uDCB5', spoken('Pay run'), { ok: true }, EMPTY, 'EMP001-B23') + '</span>');
      if (el('emp_payrun')) el('emp_payrun').onclick = open;
      if (root.CBPaySummary) { node.insertAdjacentHTML('beforeend', '<span class="emp-add">' + root.CBPaySummary.button() + '</span>'); root.CBPaySummary.wire(); } /* S07: the Payroll summary, beside Pay run, under the same switch */
      pastDoor(node);
    }, function () { /* no policy answer: no button; the pay screens stay as they were */ });
  }

  root.CBPayRun = { bar: bar, open: open, lineHtml: lineHtml, totalsHtml: totalsHtml, postedWords: postedWords, figureOf: figureOf };
})(typeof window !== 'undefined' ? window : globalThis);
