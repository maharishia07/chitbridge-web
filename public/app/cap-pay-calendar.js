/* public/app/cap-pay-calendar.js — People > Pay calendar: each pay day and its period on a month grid, each person's pay for a day, the dates that follow and the pay days missed or late (payui-1224, 24 Dec 2026).
 * ID        EMP001
 * OWNER     cb-people
 * RISK      privacy, money (what each person is paid; the api answers the owner and the in-house accountant only)
 * OWNS      the Pay calendar button (drawn by cap-payrun.js bar, only while the shop's payroll_suite switch is on) · the sheet (three months, Earlier and Later) · itemsOf (the api's answer as dated rows) · markOf (what a day's square says) · dayHtml
 * CALLED BY public/app/cap-payrun.js (bar calls CBPayCalendar.button); loaded by public/employees.html after chart-draw-calendar.js
 * FLOW      open ──▶ GET /api/people/payroll/calendar?from&to ──▶ itemsOf ──▶ CBDraw.calendar (the ONE day grid) ──▶ a day pressed ──▶ dayHtml: its period, each person's pay, what falls due
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * ⭐ NOTHING IS CALCULATED HERE: every figure is a whole minor-unit number the api sent (CBPayRun.figureOf paints it) and every date is the server's: super from the engine, the return from the pack, missed and late from the shop's pay frequency. The only dates made here are the months on screen.
 * Host globals: CBEmployees.inPlace (call · sheet · actRow · closeSheet) · CBDraw.calendar · CBPayRun · CBPayDetails.refusalHtml · CBShopTime · CBAction · esc · tx.
 */
(function (root) {
  'use strict';
  var EMPTY = String();
  var SHOWN_MONTHS = 3; /* on screen at once */
  var READ_BEFORE = 5; /* months read before the first shown: a quarter's return falls due up to two months after it ends */
  var state = { first: EMPTY, answer: null, day: EMPTY };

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
  function dayWords(iso) {
    return root.CBShopTime.day(iso);
  }
  /** the first day of the month n months from a day */
  function monthStart(iso, months) {
    return new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1 + months, 1)).toISOString().slice(0, 10);
  }
  function lastDay(first) {
    return new Date(Date.UTC(+first.slice(0, 4), +first.slice(5, 7), 0)).toISOString().slice(0, 10);
  }

  /* ── the answer as dated rows ── */
  function dueRow(due) {
    var words = due.kind !== 'super' ? due.label + ' ' + spoken('due') : due.label === 'provisional' ? spoken('Super due (date may still change)') : spoken('Super due');
    return { day: due.date, kind: due.kind, words: words, short: due.kind === 'super' ? spoken('Super') : due.label, due: due };
  }
  function flagRow(flag) {
    var days = dayWords(flag.from) + ' – ' + dayWords(flag.to);
    if (flag.kind === 'missed') return { day: flag.date, kind: 'missed', words: spoken('No pay run with a line for each person covers') + ' ' + days, short: spoken('Missed') };
    return { day: flag.date, kind: 'late', words: spoken('Paid after the next period had ended:') + ' ' + days, short: spoken('Late') };
  }
  function itemsOf(answer) {
    var paid = (answer.pay_days || []).map(function (pay) { return { day: pay.date, kind: 'pay', words: spoken('Pay day'), short: spoken('Pay'), pay: pay }; });
    return paid.concat((answer.due || []).map(dueRow), (answer.flags || []).map(flagRow));
  }
  /** a day's square: late or missed first, then a pay day, then what is due */
  function markOf(day, rows) {
    var first = rows.filter(function (row) { return row.kind === 'missed' || row.kind === 'late'; })[0] || rows.filter(function (row) { return row.kind === 'pay'; })[0] || rows[0];
    var tone = first.kind === 'pay' ? 'pay' : first.kind === 'missed' || first.kind === 'late' ? 'warn' : 'due';
    return { tone: tone, text: first.short, words: rows.map(function (row) { return row.words; }).join(', ') };
  }
  function keyHtml() {
    var tones = [['pay', 'Pay day'], ['due', 'Due date'], ['warn', 'Missed or late']];
    return '<div class="cbcal-legend">' + tones.map(function (pair) { return '<span><i class="cbcal-box cbcal-tone-' + pair[0] + '"></i>' + safe(spoken(pair[1])) + '</span>'; }).join(EMPTY) + '</div>';
  }

  /* ── one day, opened ── */
  function personLine(line) {
    return '<tr><td>' + safe(line.name || spoken('Unnamed')) + '</td>' + ['gross_minor', 'withheld_minor', 'super_minor', 'net_minor'].map(function (key, at) {
      var label = ['Gross', 'Tax withheld', 'Super', 'Take home'][at];
      return '<td class="r" data-label="' + safe(spoken(label)) + '">' + safe(root.CBPayRun.figureOf(line[key], line.currency)) + '</td>';
    }).join(EMPTY) + '</tr>';
  }
  function payHtml(pay) {
    var periods = pay.periods.map(function (period) { return dayWords(period.from) + ' – ' + dayWords(period.to); }).join(', ');
    var heads = ['Person', 'Gross', 'Tax withheld', 'Super', 'Take home'].map(function (name, at) { return '<th' + (at ? ' class="r"' : EMPTY) + '>' + safe(spoken(name)) + '</th>'; }).join(EMPTY);
    return '<p class="sub" data-testid="paycal-period">' + safe(spoken('Pay period')) + ' ' + safe(periods) + '</p><table class="paysum-t" data-testid="paycal-people"><thead><tr>' + heads + '</tr></thead><tbody>' + pay.lines.map(personLine).join(EMPTY) + '</tbody></table>';
  }
  function otherLine(row) {
    var tail = row.due && row.due.pay_days.length ? spoken('for pay on') + ' ' + row.due.pay_days.map(dayWords).join(', ') : EMPTY;
    var warn = row.kind === 'missed' || row.kind === 'late' ? ' class="pc-warn"' : EMPTY;
    return '<li><span' + warn + '>' + safe(row.words) + '</span><span class="sub">' + safe(tail) + '</span></li>';
  }
  function dayHtml(day, rows) {
    if (!day) return EMPTY;
    var pay = rows.filter(function (row) { return row.kind === 'pay'; })[0];
    var others = rows.filter(function (row) { return row.kind !== 'pay'; });
    return '<div class="pc-day" data-testid="paycal-day"><h3>' + safe(dayWords(day)) + '</h3>' + (pay ? payHtml(pay.pay) : EMPTY) + (others.length ? '<ul class="pc-list">' + others.map(otherLine).join(EMPTY) + '</ul>' : EMPTY) + '</div>';
  }

  /* ── the grid ── */
  /** the day opened when none is pressed: the latest pay day on screen */
  function openDay(items, from, to) {
    var onScreen = items.filter(function (row) { return row.day >= from && row.day <= to; });
    if (onScreen.some(function (row) { return row.day === state.day; })) return state.day;
    var paid = onScreen.filter(function (row) { return row.kind === 'pay'; });
    return paid.length ? paid[paid.length - 1].day : EMPTY;
  }
  function paint() {
    var from = state.first, to = lastDay(monthStart(from, SHOWN_MONTHS - 1));
    var items = itemsOf(state.answer), onScreen = items.filter(function (row) { return row.day >= from && row.day <= to; });
    state.day = openDay(items, from, to);
    var grid = root.CBDraw.calendar(onScreen, {
      id: 'paycal', from: from, to: to, selected: state.day, day: function (row) { return row.day; }, mark: markOf, legend: keyHtml(), words: function (text) { return spoken(text === 'No dated lines to show.' ? 'No pay in these months.' : text); }, codes: { day: 'EMP001-B33' },
      caption: function (month) {
        var days = onScreen.filter(function (row) { return row.kind === 'pay' && row.day.slice(0, 7) === month; }).length;
        return days + ' ' + spoken(days === 1 ? 'pay day' : 'pay days');
      },
      onPick: function (day) { state.day = day || state.day; paint(); reveal(); }
    });
    var note = '<p class="sub" data-testid="paycal-note">' + safe(spoken('Runs entered as totals only are not here.')) + '</p>';
    el('pc_out').innerHTML = grid + note + dayHtml(state.day, items.filter(function (row) { return row.day === state.day; }));
  }
  /** the opened day sits under the months: bring it into view when a day is pressed */
  function reveal() {
    var panel = el('emp_sheet') && el('emp_sheet').querySelector('[data-testid="paycal-day"]');
    if (panel && panel.scrollIntoView) panel.scrollIntoView({ block: 'nearest' });
  }
  function read() {
    var from = monthStart(state.first, -READ_BEFORE), to = lastDay(monthStart(state.first, SHOWN_MONTHS - 1));
    el('pc_out').innerHTML = '<p class="sub">' + safe(spoken('Loading')) + '</p>';
    host().call('GET', '/api/people/payroll/calendar?from=' + from + '&to=' + to).then(function (answer) {
      state.answer = answer;
      if (answer.available === false) { el('pc_out').innerHTML = '<p class="sub">' + safe(spoken('Pay runs are not kept per person in this shop yet.')) + '</p>'; return; }
      paint();
    }, function (failure) { el('pc_out').innerHTML = root.CBPayDetails.refusalHtml(failure, 'paycal-refusal'); });
  }
  function step(months) {
    state.first = monthStart(state.first, months);
    state.day = EMPTY;
    read();
  }
  function sheetHtml() {
    return '<h2>' + safe(spoken('Pay calendar')) + '</h2><div class="pc-nav">' +
      '<button data-cbsid="EMP001-B30" type="button" class="act quiet" id="pc_back" data-testid="paycal-back">' + safe(spoken('Earlier')) + '</button>' +
      '<button data-cbsid="EMP001-B31" type="button" class="act quiet" id="pc_next" data-testid="paycal-next">' + safe(spoken('Later')) + '</button></div>' +
      '<div id="pc_out" data-testid="paycal-out"></div>';
  }
  function open() {
    state.first = monthStart(root.CBShopTime.today(), -1); /* last month, this month, next month */
    state.day = EMPTY;
    host().sheet(sheetHtml());
    root.CBPayRun.wide();
    el('pc_back').onclick = function () { step(-SHOWN_MONTHS); };
    el('pc_next').onclick = function () { step(SHOWN_MONTHS); };
    read();
  }

  /** the bar button, drawn by cap-payrun.js beside the three pay steps */
  function button() {
    return host().actRow('emp_paycal', '\uD83D\uDCC5', spoken('Pay calendar'), { ok: true }, EMPTY, 'EMP001-B32');
  }
  function wire() {
    if (el('emp_paycal')) el('emp_paycal').onclick = open;
  }

  root.CBPayCalendar = { button: button, wire: wire, open: open, itemsOf: itemsOf, markOf: markOf, dayHtml: dayHtml };
})(typeof window !== 'undefined' ? window : globalThis);
