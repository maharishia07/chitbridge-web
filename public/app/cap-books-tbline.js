/* cap-books-tbline.js — the TRIAL BALANCE's one line (ACC-471, BKS004; mock docs/walks/mocks/journey/06-trial-balance.html, walk W6-24..27, 7 Dec 2026).
 * ID        BKS004
 * OWNER     cb-accounting
 * RISK      money
 * CARD      14-accounting/books
 * OWNS      ‹ [As at today / end of each month ▾] › · Compare ▾ (nothing · same time last year) · Show ▾ (all lines · only lines that moved): the controls inside the Trial balance's existing bar row (W19: the first data row stays within 20% / 30%)
 * CALLED BY cap-books.js (bkTB loads this file once through bkTbLineLoaded; bkTbBarHTML and bkTB call its functions); tests/tb-date-typed.test.cjs · tests/tb-heading-asat.test.cjs · tests/tb-compare-line.test.cjs
 * FLOW      a control changes → bkTbSet puts the choice in BK (the day in BK.tbDay) → bkTab('tb') repaints → bkTB reads the server's trial balance for that day and draws the columns the choice asks for
 * ⭐ NOTHING IS WORKED OUT HERE: Compare is the server's own `compare` (prior_net_minor, change_minor); "only lines that moved" filters on the server's change_minor and counts what it hides; the totals are the server's and include them.
 *   The other comparisons of the mock (month before, 12-month trend, 12 months side by side) and the colour by account context need api fields that are not served yet (backlog ACC-471), so they are not offered.
 */
'use strict';
/** a control of the line changed: the day, the compare or the show choice goes into the ONE state (BK) BEFORE the tab repaints, because bkTab replaces the box and bkTB would otherwise find no box and fall back to today */
function bkTbSet(which, value) {
  if (which === 'day') BK.tbDay = value || BK.tbDay;
  else BK[which === 'compare' ? 'tbCmp' : 'tbShowOnly'] = value;
  bkTab('tb');
}
/** ‹ ›: the day one place earlier (-1) or later (+1) in the dropdown (today, then each month end back to the books' start); the ends stay put */
function bkTbStep(dir) {
  var days = bkTbDays(bkTbDay()),
    at = days.indexOf(bkTbDay()),
    next = days[at - dir]; /* the list runs newest first */
  if (next) bkTbSet('day', next);
}
/** the days the dropdown offers, newest first: today, then the last day of each month back to the month the books start (24 at most); a day typed in the address (the firm's door, the Bank way back) that is none of these joins in its place */
function bkTbDays(asOf) {
  var today = bkToday(),
    first = String(Object(BK.lk).booksStart || '').slice(0, 7),
    days = [today],
    year = Number(today.slice(0, 4)),
    month = Number(today.slice(5, 7)) - 1;
  for (var back = 0; back < 24; back++) {
    var end = new Date(Date.UTC(year, month - back, 0)).toISOString().slice(0, 10);
    if (first && end.slice(0, 7) < first) break;
    if (end !== today) days.push(end);
  }
  if (asOf && days.indexOf(asOf) < 0) days.push(asOf);
  return days.sort().reverse();
}
/** the words of one day in the dropdown: "As at today, 7 Dec 2026" · "End of 30 Nov 2026" (a month's last day) · "As at 14 Nov 2026" */
function bkTbDayWords(day) {
  var last = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10);
  if (day === bkToday()) return txf('Today, {d}', { d: bkDate(day) });
  return day === last ? txf('End of {d}', { d: bkDate(day) }) : txf('As at {d}', { d: bkDate(day) }); /* the same date words as the heading (bkDate of the day itself), never a date rebuilt from the month */
}
/** a small select of the line: its code, its words, what it calls on change */
function bkTbSelect(code, id, label, options, chosen, which, disabledWhy) {
  return (
    '<select data-cbsid="' + code + '"' + bkMountAttribute('BKS004') + ' class="inp sm" style="max-width:11.5em" id="' + id + '" data-testid="' + id.replace(/_/g, '-') + '" aria-label="' + esc(label) + '"' + (disabledWhy ? ' disabled title="' + esc(disabledWhy) + '"' : '') + ' data-which="' + which + '" onchange="bkTbSet(this.dataset.which, this.value)">' +
    options.map(function (item) { return '<option value="' + esc(item[0]) + '"' + (String(item[0]) === String(chosen) ? ' selected' : '') + '>' + esc(item[1]) + '</option>'; }).join('') + '</select>'
  );
}
/** the ONE line over the trial balance (ACC-471, W6-24): ‹ [As at today / end of each month ▾] › · Compare ▾ · Show ▾; it takes no row of its own (the first data row stays within 20% / 30%) */
function bkTbPicksHTML(asOf) {
  var comparing = BK.tbCmp || 'year',
    arrow = function (dir, code, mark, word) { return '<button data-cbsid="' + code + '"' + bkMountAttribute('BKS004') + ' type="button" class="btn sm" data-testid="tb-step-' + (dir < 0 ? 'earlier' : 'later') + '" aria-label="' + esc(tx(word)) + '" onclick="bkTbStep(' + dir + ')">' + mark + '</button>'; };
  return (
    '<span class="tb-line" data-testid="tb-line" style="display:flex;gap:6px;align-items:center;min-width:0">' + arrow(-1, 'BKS004-B03', '‹', 'Earlier') +
    bkTbSelect('BKS004-S01', 'tb_asof', tx('As of'), bkTbDays(asOf).map(function (day) { return [day, bkTbDayWords(day)]; }), asOf, 'day') +
    arrow(1, 'BKS004-B04', '›', 'Later') +
    bkTbSelect('BKS004-S02', 'tb_compare', tx('Compare'), [['none', tx('No comparison')], ['year', tx('Vs last year')]], comparing, 'compare') +
    bkTbSelect('BKS004-S03', 'tb_only', tx('Show'), [['all', tx('All lines')], ['moved', tx('Moved only')]], BK.tbShowOnly || 'all', 'only', comparing === 'year' ? '' : tx('Pick a comparison first: a line moved against the one you compare with')) + '</span>'
  );
}
/** Show: only the lines that moved against the comparison (the server's own change_minor, never worked out here); the rows hidden are counted, the totals stay the server's and include them */
function bkTbMoved(reply, comparison) {
  var all = (reply && reply.rows) || [];
  if (!comparison || BK.tbShowOnly !== 'moved') return { rows: all, hidden: 0 };
  var kept = all.filter(function (row) { return Number(row.change_minor || 0) !== 0; });
  return { rows: kept, hidden: all.length - kept.length };
}
