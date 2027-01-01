/* public/app/cap-payrun.js — People > Pay run: pick the pay day, type hours where pay is hourly, see what each person is paid, worked out by the server (payroll build S04, 23 Dec 2026). Work out is a preview (nothing saved); Post puts the worked-out run in the books.
 * ID        EMP001
 * OWNER     cb-people
 * RISK      privacy, money (what each person is paid; the api answers the owner and the in-house accountant only)
 * OWNS      noteHtml (the server's change in gross against the person's last posted line, S04) · figureOf (the one painter of a minor-unit figure, also used by cap-payroll-summary.js) · the Pay run button (bar, shown only while the shop's payroll_suite switch is on) · the Pay run sheet (a table of the shared list: sheetHtml · tableHtml · work · post)
 * CALLED BY public/app/cap-employees.js (paintBar calls CBPayRun.bar); loaded by public/employees.html after cap-pay-details.js
 * FLOW      bar ──▶ GET /api/entities/policy (flags.payroll_suite) ──▶ the button ──▶ GET /api/people/pay-items?with=basis (who is paid by the hour, who has no pay details) ──▶ the sheet lists the people ──▶ Work out ──▶ POST /api/people/pay-calc ──▶ each line, or the servers sentence beside the person ──▶ the servers totals ──▶ Post ──▶ POST /api/people/pay-run (lines + period + basis) ──▶ posted · held for the owner · figures changed, work out again
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * ⭐ NOTHING IS CALCULATED HERE: every figure painted is a whole minor-unit number the api sent, moved to major units by the one money unit (CBMoney.toMajor) and shown by fmtMoney. No sum, no rate, no tax: e2e/payrun-no-figure-logic.test.cjs fails if this file does arithmetic on a figure.
 * ⭐ WHO MAY is the servers: this file restates no seat rule. A refusal (403, 409 off, a line refused) is painted as it came, with its code (CBPayDetails.refusalHtml, the one painter).
 * ⭐ POSTING (slice S05): Post sends the SAME lines with the pay period and the basis the last Work out answered; the server works the run out again and refuses (409 PAY_RUN_CHANGED) when a figure moved, so what is posted is always what was shown. A held run (202, the owner approves first) and a repeat (duplicate) are said in words; nothing here decides either.
 * Host globals: CBEmployees.inPlace (call · sheet · actRow · closeSheet · E) · CBList.nextTable · ui.field · ui.action · CBPayDetails · CBMoney · fmtMoney · esc · tx · CBAction.
 */
(function (root) {
  'use strict';
  var EMPTY = String();
  var MAX_LINES = 200; /* the api takes 1 to 200 lines in one request */
  /* basis: the stamp of the figures last worked out, sent back unread · stale: something was changed since · paid: how each person is paid as the server says it (null: not known, every row takes hours) */
  var state = { cur: EMPTY, basis: EMPTY, stale: false, paid: null, answer: null, sent: 0, typed: {} };
  /* the table's columns: the money ones are fixed so every row stands under its heading; on a phone each figure is named on its own line */
  var COLUMNS = [['Person', 0], ['Hours', 104], ['Gross', 124], ['Tax withheld', 130], ['Super', 110], ['Take home', 124]];
  var FIGURES = ['gross_minor', 'withheld_minor', 'super_minor', 'net_minor'];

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
  /** the one way the payroll pages write a day: 1 Jul 2026, in the shop's words */
  function dayWords(iso) {
    if (root.CBShopTime && root.CBShopTime.day) return root.CBShopTime.day(iso, { day: 'numeric', month: 'short', year: 'numeric' });
    return root.CBUiField && root.CBUiField.dateWords ? root.CBUiField.dateWords(iso) : iso;
  }
  /** the people this sheet lists: the ones switched on, in the order the list has them, at most what one request takes */
  function people() {
    return (host().E.people || []).filter(function (one) { return one.state !== 'off'; }).slice(0, MAX_LINES);
  }

  /* ── who is in the run ── */
  /** 'salary' | 'hourly' | 'none' (no pay details) | 'unknown' (the server did not say) */
  function kindOf(person) {
    if (!state.paid) return 'unknown';
    return state.paid[person.id] || 'none';
  }
  function hoursTyped(at) {
    var box = el('pr_h_' + at);
    return box ? box.value.trim() : EMPTY;
  }
  /** a person with no pay details, or paid by the hour with no hours (or nil hours), is not in the run, and the row says so */
  function inRun(person, at) {
    var kind = kindOf(person);
    if (kind === 'none') return false;
    return !(kind === 'hourly' && /^0*(\.0*)?$/.test(hoursTyped(at)));
  }
  /** the request body: the pay day, and for each person in the run their id and the hours when typed */
  function bodyOf(list) {
    var lines = [];
    list.forEach(function (person, at) {
      var typed = hoursTyped(at);
      if (inRun(person, at)) lines.push(typed ? { person_id: person.id, hours: typed } : { person_id: person.id });
    });
    return { pay_date: el('pr_date').value, extra_pay_period: false, lines: lines };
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
  function figureCells(row, cur) {
    return FIGURES.map(function (key) { return safe(figureOf(row[key], cur)); });
  }
  /** the server's variance against the person's last posted line, painted as sent: the gross change in words with the day and the last gross; a first run says so */
  function noteHtml(line, cur) {
    if (!line.last) return '<span data-testid="payrun-first">' + safe(spoken('First run for this person.')) + '</span>';
    var day = safe(dayWords(line.last.pay_date));
    var words = line.change ? variance(line.change.gross_minor, line.last.gross_minor, day, cur) : safe(spoken('Last run')) + ' ' + day;
    return '<span data-testid="payrun-variance">' + words + '</span>';
  }
  function variance(change, last, day, cur) {
    if (change === 0) return safe(spoken('Gross as on')) + ' ' + day;
    var much = safe(figureOf(change, cur).replace(/[-\u2212]/, EMPTY)); /* the word says which way; the figure is the server's own */
    return safe(spoken('Gross')) + ' ' + much + ' ' + safe(spoken(change > 0 ? 'more than on' : 'less than on')) + ' ' + day + ' (' + safe(figureOf(last, cur)) + ')';
  }
  /** one worked line: its four figures and the note, or the server's refusal */
  function lineHtml(line, cur) {
    if (line.refused) return refusedHtml(line.refused);
    return figureCells(line, cur).join(' ') + ' ' + noteHtml(line, cur);
  }
  /** a refused line: the servers sentence and its code, stamped for the error register */
  function refusedHtml(refused) {
    return '<span role="alert" data-cb-error-code="' + safe(refused.code || 'PAY_CALC_REFUSED') + '">' + safe(refused.reason || spoken('This line was not worked out.')) + '</span>';
  }
  function totalsRow(totals) {
    return totals && totals.by_currency && totals.by_currency.length ? totals.by_currency[0] : null;
  }
  /** the server's total figures, or the words for why there are none yet (the page adds up nothing) */
  function totalsHtml(totals) {
    var row = totalsRow(totals);
    return row ? figureCells(row, row.currency).join(' ') : safe(spoken('Totals show when every line is worked out.'));
  }
  /** "6 people", or "5 of 6 people" when someone is left out */
  function countWords(sent, all) {
    return (sent === all ? String(all) : sent + ' ' + spoken('of') + ' ' + all) + ' ' + spoken(all === 1 ? 'person' : 'people');
  }

  /* ── the table (the shared list's own) ── */
  function lineOf(person) {
    return state.answer ? state.answer.lines[person.id] : null;
  }
  function hoursCell(person, at) {
    var kind = kindOf(person);
    if (kind === 'salary') return '<span class="sub">' + safe(spoken('salary')) + '</span>';
    if (kind === 'none') return EMPTY;
    return root.ui.field({ mount: 'EMP001-U04', kind: 'number', density: 'compact', label: spoken('Hours') + ' ' + person.name, id: 'pr_h_' + at, testid: 'payrun-hours-' + at, value: state.typed[person.id] || EMPTY, cls: 'inp payrun-h' });
  }
  /** what is said under a name: the servers refusal or variance, or why the person is not in the run */
  function underName(person) {
    var line = lineOf(person), kind = kindOf(person);
    if (kind === 'none') return safe(spoken('No pay details: not in this run.'));
    if (line) return line.refused ? refusedHtml(line.refused) : noteHtml(line, state.cur);
    return state.answer && kind === 'hourly' ? safe(spoken('No hours: not in this run.')) : EMPTY;
  }
  function rowCells(person, at) {
    var line = lineOf(person);
    var figures = line && !line.refused ? figureCells(line, state.cur) : [EMPTY, EMPTY, EMPTY, EMPTY];
    var who = '<b>' + safe(person.name) + '</b><span class="sub payrun-note" id="pr_r_' + at + '" data-testid="payrun-result-' + at + '">' + underName(person) + '</span>';
    return [who, hoursCell(person, at)].concat(figures);
  }
  function footCells(all) {
    if (!state.answer) return null;
    var row = totalsRow(state.answer.totals);
    if (!row) return [totalsHtml(null), EMPTY, EMPTY, EMPTY, EMPTY, EMPTY];
    return [safe(spoken('Total') + ', ' + countWords(state.sent, all)), EMPTY].concat(figureCells(row, row.currency));
  }
  function tableHtml(list) {
    return root.CBList.nextTable({
      id: 'payrun',
      stack: true,
      pin: true,
      cols: COLUMNS.map(function (col, at) { return { k: col[0], label: spoken(col[0]), w: col[1] || undefined, r: at > 0, wrap: at === 0, top: at === 1 }; }),
      rows: list.map(rowCells),
      foot: footCells(list.length),
      rowTid: function (at) { return at < 0 ? 'payrun-totals' : 'payrun-row-' + at; }
    });
  }

  /* ── the sheet ── */
  /* the page wires each press itself; Post is a commit the sheet's own figures are the review of */
  function button(id, testid, mount, verb, label, tone) {
    return root.ui.action('command', { mount: mount, id: id, testid: testid, verb: verb, label: label, tone: tone, effect: verb === 'POST' ? 'commit' : 'preference', confirmedBy: 'page' });
  }
  /** one green button at a time: Work out until there are figures, then Post; nobody in the run, no Post */
  function buttonsHtml(all) {
    var fresh = !!state.basis;
    var work = button('pr_work', 'payrun-work', 'EMP001-U02', 'PREVIEW', spoken(state.stale ? 'Work out again' : 'Work out'), fresh ? 'quiet' : 'primary');
    var some = fresh && state.sent < all ? spoken('Post for') + ' ' + countWords(state.sent, all) : spoken('Post this run');
    var post = state.answer && !state.sent ? EMPTY : button('pr_post', 'pr_post', 'EMP001-U03', 'POST', some, fresh ? 'primary' : 'quiet');
    return button('pr_close', 'payrun-close', 'EMP001-U08', 'CLOSE', spoken('Close'), 'quiet') + ' ' + work + ' ' + post;
  }
  function dayField(mount, id, testid, label) {
    return root.ui.field({ mount: mount, kind: 'date', label: spoken(label), id: id, testid: testid });
  }
  function sheetHtml(list) {
    return '<h2>' + safe(spoken('Pay run')) + '</h2><div class="payrun-days">' + dayField('EMP001-U05', 'pr_date', 'payrun-date', 'Pay day') + dayField('EMP001-U06', 'pr_from', 'payrun-from', 'Period from') + dayField('EMP001-U07', 'pr_to', 'payrun-to', 'to') + '</div>' +
      '<div class="cbl payrun-table" id="pr_list" data-testid="payrun-list">' + tableHtml(list) + '</div>' +
      '<div id="pr_out" class="sub" role="status" data-testid="payrun-out"></div><div class="payrun-acts" id="pr_buttons">' + buttonsHtml(list.length) + '</div>';
  }

  /** something was changed after working out: the figures grey, Post waits */
  function changed(list) {
    if (!state.basis) return;
    state.basis = EMPTY;
    state.stale = true;
    el('pr_list').setAttribute('data-stale', '1');
    el('pr_out').textContent = spoken('Something was changed. Work out again.');
    paintButtons(list);
  }
  function paintButtons(list) {
    if (el('pr_buttons')) el('pr_buttons').innerHTML = buttonsHtml(list.length);
    wireButtons(list);
  }
  function repaint(list) {
    list.forEach(function (person, at) { if (el('pr_h_' + at)) state.typed[person.id] = el('pr_h_' + at).value; });
    if (el('pr_list')) {
      el('pr_list').innerHTML = tableHtml(list);
      el('pr_list').removeAttribute('data-stale');
    }
    wireHours(list);
    paintButtons(list);
  }
  function wireHours(list) {
    list.forEach(function (person, at) { if (el('pr_h_' + at)) el('pr_h_' + at).oninput = function () { changed(list); }; });
  }
  function wireButtons(list) {
    if (el('pr_work')) el('pr_work').onclick = function () { work(el('pr_work'), list); };
    if (el('pr_post')) el('pr_post').onclick = function () { post(el('pr_post'), list); };
    if (el('pr_close')) el('pr_close').onclick = function () { host().closeSheet(); };
  }

  /** the answer kept by person, so a line stays with its person whoever is left out */
  function keep(answer, sent) {
    var lines = {};
    (answer.lines || []).forEach(function (line) { lines[line.person_id] = line; });
    var row = totalsRow(answer.totals);
    state.cur = (row && row.currency) || state.cur;
    state.answer = { lines: lines, totals: answer.totals };
    state.sent = sent;
    state.basis = answer.basis || EMPTY;
    state.stale = false;
  }
  /** what the status line says after working out */
  function workedWords() {
    var said = spoken('Worked out. Nothing was saved.'), row = totalsRow(state.answer.totals);
    return row ? said + ' ' + spoken('Take home') + ' ' + figureOf(row.net_minor, row.currency) + ' ' + spoken('for') + ' ' + countWords(state.sent, people().length) + '.' : said;
  }
  function work(button, list) {
    el('pr_out').textContent = EMPTY;
    if (!el('pr_date').value) { el('pr_out').textContent = spoken('Pick the pay day first.'); return; }
    var body = bodyOf(list);
    if (!body.lines.length) {
      keep({ lines: [], totals: null }, 0);
      repaint(list);
      el('pr_out').textContent = spoken('Nobody is in this run: type the hours, or keep their pay details first.');
      return;
    }
    root.CBAction.run(button, function () { return host().call('POST', '/api/people/pay-calc', body); }, {
      key: 'payrun-work',
      done: spoken('Worked out. Nothing was saved.'),
      onFail: function (words, failure) { el('pr_out').innerHTML = root.CBPayDetails.refusalHtml(failure, 'payrun-refusal'); },
      outcome: function (answer) { keep(answer, body.lines.length); repaint(list); el('pr_out').textContent = workedWords(); }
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
  /** `paid`: how each person is paid, from the server; without it every row takes hours, as before */
  function open(paid) {
    var list = people();
    if (root.CBList) root.CBList.injectCss();
    state = { cur: root.CBPayDetails.rateCurrency({}), basis: EMPTY, stale: false, paid: paid || null, answer: null, sent: 0, typed: {} };
    host().sheet(sheetHtml(list));
    wireButtons(list);
    wireHours(list);
    if (el('pr_date')) el('pr_date').onchange = function () { changed(list); };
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
      if (el('emp_payrun')) el('emp_payrun').onclick = function () { root.CBPayDetails.paidBy().then(open); };
      if (root.CBPaySummary) { node.insertAdjacentHTML('beforeend', '<span class="emp-add">' + root.CBPaySummary.button() + '</span>'); root.CBPaySummary.wire(); } /* S07: the Payroll summary, beside Pay run, under the same switch */
      pastDoor(node);
    }, function () { /* no policy answer: no button; the pay screens stay as they were */ });
  }

  root.CBPayRun = { bar: bar, open: open, lineHtml: lineHtml, totalsHtml: totalsHtml, postedWords: postedWords, figureOf: figureOf, dayWords: dayWords };
})(typeof window !== 'undefined' ? window : globalThis);
