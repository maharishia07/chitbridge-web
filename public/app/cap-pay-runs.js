/* public/app/cap-pay-runs.js — the past pay runs: the list, and under an opened line each person's pay, paid and still to pay. Read only.
 * ID        EMP001
 * OWNER     cb-people
 * RISK      privacy, money (what each person is paid; the api answers the owner and the in-house accountant only)
 * OWNS      mount(node, options): the one list of past pay runs, mounted into whatever place it is given. It is the FIRST PART OF THE PAYROLL PAGE (PLAN-FOR-ATHI): it knows nothing of the place
 *           around it. The "Past pay runs" button of People (public/app/cap-payrun.js) opens it, and stays when the Payroll page mounts the same module (the owner, 31 Dec).
 *           options.person (an employee id) shows one person's runs only; who may see whom is the server's pay seat, never decided here.
 * CALLED BY public/app/cap-payrun.js (pastDoor) · loaded by public/employees.html after list-ctl.js, open-box.js and cap-payrun.js
 * FLOW      mount ──▶ options.call('GET', '/api/books/pay-runs?page=') ──▶ the shared list (CBList), an opened line in the one opened box (CBOpenBox) ──▶ "Show more" asks the next page
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * ⭐ NOTHING IS CALCULATED HERE: every figure is a whole minor-unit number the api sent, painted by the one painter (CBPayRun.figureOf). No sum, no difference.
 * Host globals: CBList · CBOpenBox · CBPayRun.figureOf · CBUiField · CBPayDetails.refusalHtml · esc · tx.
 */
(function (root) {
  'use strict';
  var EMPTY = String();
  var PAGE_SIZE = 50; /* the most the api answers at once */

  function spoken(text) {
    return typeof root.tx === 'function' ? root.tx(text) : text;
  }
  function safe(text) {
    return root.esc(text);
  }
  function figure(minor, cur) {
    return safe(root.CBPayRun.figureOf(minor, cur));
  }
  function dayWords(iso) {
    if (!iso) return '\u2014';
    return root.CBPayRun.dayWords(iso);
  }
  function period(run) {
    return run.period_from ? dayWords(run.period_from) + ' \u2013 ' + dayWords(run.period_to) : '\u2014';
  }

  /* ── an opened line ── */
  /** money beyond the pay is said, never left to be worked out from two columns */
  function tooMuchHtml(minor, cur) {
    return minor > 0 ? '<span class="sub payruns-over" data-testid="payruns-over">' + safe(spoken('Paid more than the pay:')) + ' ' + figure(minor, cur) + ' ' + safe(spoken('is held as an advance.')) + '</span>' : EMPTY;
  }
  function personCells(person, cur, withAdvance) {
    var cells = [safe(person.name || spoken('Unnamed')) + tooMuchHtml(person.advance_minor, cur), figure(person.net_minor, cur), figure(person.paid_minor, cur), figure(person.owed_minor, cur)];
    return withAdvance ? cells.concat(figure(person.advance_minor, cur)) : cells;
  }
  /** the columns of the people of one run: fixed widths, so every figure stands under its heading */
  function personColumns(withAdvance) {
    var amountColumn = function (key, label) { return { k: key, label: spoken(label), w: 130, r: true }; };
    var columns = [{ k: 'who', label: spoken('Person'), wrap: true }, amountColumn('net', 'Net'), amountColumn('paid', 'Paid'), amountColumn('owed', 'Still to pay')];
    return withAdvance ? columns.concat(amountColumn('advance', 'Advance')) : columns;
  }
  /** the total row is the run's own figures, as the line above has them; nothing is added up here */
  function runCells(run, cur, withAdvance) {
    var cells = [safe(spoken('Total')), figure(run.net_minor, cur), figure(run.paid_minor, cur), figure(run.owed_minor, cur)];
    return withAdvance ? cells.concat(figure(run.advance_minor, cur)) : cells;
  }
  function insideHtml(run, cur) {
    var withAdvance = run.people.some(function (person) { return person.advance_minor !== 0; }); /* sum-ok: is there any advance at all: no figure is judged or added */
    var people = run.people.length
      ? root.CBList.nextTable({ id: 'payrun-people', stack: true, cols: personColumns(withAdvance), rows: run.people.map(function (person) { return personCells(person, cur, withAdvance); }), foot: runCells(run, cur, withAdvance) })
      : '<p class="sub">' + safe(spoken('Entered as one total: no line for each person.')) + '</p>';
    var unnamed = run.unnamed_minor ? '<p class="sub" data-testid="payruns-unnamed">' + safe(spoken('Paid, not said to whom')) + ': ' + figure(run.unnamed_minor, cur) + '</p>' : EMPTY;
    return '<div data-testid="payruns-inside-' + safe(run.run_id) + '">' + people + unnamed + '<p class="sub">' + safe(spoken('Entry')) + ' ' + safe(run.entry_no || EMPTY) + '</p></div>';
  }

  /* ── the list ── */
  function moneyColumn(key, label, prio, cur) {
    /* a run entered as one total has no line per person: its net and paid are not known here, so no nil is shown for them */
    var known = function (run) { return key === 'owed_minor' || run.people.length > 0; };
    /* sum-ok: is any of it more than the pay: the server's own figure is shown, none is made */
    var over = function (run) { return key === 'owed_minor' && run.advance_minor > 0 ? '<br><span class="sub" data-testid="payruns-run-over">' + figure(run.advance_minor, cur()) + ' ' + safe(spoken('too much')) + '</span>' : EMPTY; };
    return { key: key, label: spoken(label), prio: prio, w: 120, num: true, html: true, cell: function (run) { return figure(known(run) ? run[key] : null, cur()) + over(run); } };
  }
  function columns(cur) {
    return [
      { key: 'pay_day', label: spoken('Pay day'), prio: 1, w: 120, cell: function (run) { return dayWords(run.pay_day); } },
      { key: 'period', label: spoken('Period'), prio: 5, w: 200, cell: period },
      { key: 'people', label: spoken('People'), prio: 6, w: 80, num: true, cell: function (run) { return run.people.length || '\u2014'; } },
      moneyColumn('net_minor', 'Net', 3, cur),
      moneyColumn('paid_minor', 'Paid', 4, cur),
      moneyColumn('owed_minor', 'Still to pay', 2, cur)
    ];
  }
  function listInto(at, state) {
    root.CBOpenBox.injectCss(); /* an opened line of this list takes its frame from the open box */
    at.classList.add('cbo-list');
    root.CBList.mount(at, {
      key: 'payruns', t: root.tx, tools: { bar: false }, sorts: false,
      remote: { total: function () { return state.total; }, onQuery: function () {} }, /* the pages are the server's: no "end of list" while more are to be asked for */
      rows: function () { return state.runs; },
      id: function (run) { return run.run_id; },
      rowTid: function (run) { return 'payrun-past-' + run.run_id; },
      columns: columns(function () { return state.currency; }),
      defaultCols: ['pay_day', 'period', 'people', 'net_minor', 'paid_minor', 'owed_minor'],
      next: function (run) { return insideHtml(run, state.currency); },
      empty: spoken('No pay run yet.')
    });
  }

  /* ── reading ── */
  function paint(node, state) {
    node.innerHTML = '<div data-testid="payruns-list"></div>' + (state.runs.length < state.total
      ? '<p><span class="sub" data-testid="payruns-count">' + safe(state.runs.length + ' ' + spoken('of') + ' ' + state.total) + '</span> ' + root.ui.action('command', { mount: 'EMP001-U33', testid: 'payruns-more', verb: 'OPEN', label: spoken('Show more'), tone: 'quiet', effect: 'preference' }) + '</p>'
      : EMPTY);
    listInto(node.querySelector('[data-testid="payruns-list"]'), state);
    var more = node.querySelector('[data-testid="payruns-more"]');
    if (more) more.onclick = function () { more.disabled = true; read(node, state); };
  }
  function read(node, state) {
    var page = state.page + 1;
    var only = state.person ? '&person=' + encodeURIComponent(state.person) : EMPTY;
    return state.call('GET', '/api/books/pay-runs?page=' + page + '&limit=' + PAGE_SIZE + only).then(function (answer) {
      state.page = page;
      state.total = answer.total;
      state.currency = answer.currency;
      state.runs = state.runs.concat(answer.runs);
      paint(node, state);
    }, function (failure) {
      node.innerHTML = root.CBPayDetails.refusalHtml(failure, 'payruns-refusal');
    });
  }
  /** mount the list into `node`; options.call(method, path) answers a promise of the api's answer and rejects with its refusal; options.person: that one person only */
  function mount(node, options) {
    node.innerHTML = '<p class="sub" role="status">' + safe(spoken('Reading\u2026')) + '</p>';
    return read(node, { call: options.call, person: options.person || EMPTY, runs: [], page: 0, total: 0, currency: EMPTY });
  }

  root.CBPayRuns = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
