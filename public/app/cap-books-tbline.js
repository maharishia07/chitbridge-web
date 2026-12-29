/* cap-books-tbline.js — the TRIAL BALANCE's one line (ACC-471, BKS004; mock docs/walks/mocks/journey/06-trial-balance.html, walk W6-24..27, 7 Dec 2026).
 * ID        BKS004
 * OWNER     cb-accounting
 * RISK      money
 * CARD      14-accounting/books
 * OWNS      ‹ [As at today / end of each month ▾] › · Compare ▾ (nothing · month before · same time last year · 12-month trend · 12 months side by side) · Show ▾ (all lines · only lines that moved): the controls inside the Trial balance's existing bar row (W19: the first data row stays within 20% / 30%)
 * CALLED BY cap-books.js (bkTB loads this file once through bkTbLineLoaded; bkTbBarHTML and bkTB call its functions); tests/tb-date-typed.test.cjs · tests/tb-heading-asat.test.cjs · tests/tb-compare-line.test.cjs
 * FLOW      a control changes → bkTbSet puts the choice in BK (the day in BK.tbDay) → bkTab('tb') repaints → bkTB reads the server's trial balance for that day and draws the columns the choice asks for
 * ⭐ NOTHING IS WORKED OUT HERE: Compare is the server's own `compare` (prior_net_minor, change_minor); "only lines that moved" filters on the server's change_minor and counts what it hides; the totals are the server's and include them.
 *   The 12-month trend and the side-by-side months read the server's months_minor / series; the colour reads rise_good (ACC-471 api, on develop).
 */
'use strict';
/** ACC-471/W6-24: Compare's five choices -> the word the server's ?compare= takes. The page asks; the server answers every figure. */
function bkTbKind() { return { none: 'none', month: 'month_before', year: 'last_year', trend: 'trend12', side: 'side12', quarters: 'quarters' }[BK.tbCmp] || 'last_year'; }
/** the compare block the Trial balance draws: false when Compare says nothing, the server's block, else the empty one (no books that far back) */
function bkTbComparison(reply) { return reply && bkTbIsPeriods(reply.compare) ? reply.compare : BK.tbCmp !== 'none' && reply && (reply.compare || bkTbNoCompare()); }
/** the chooser's periods (requirement 17): the server answers how: 'periods', whatever the old Compare box holds */
function bkTbIsPeriods(comparison) { return !!comparison && comparison.how === 'periods'; }
/** the table's class: the 12 months side by side and the 4 quarters stay a real table that scrolls sideways on a phone */
function bkTbTableClass(monthly) { return 'bk-tbm' + (monthly && BK.tbCmp !== 'trend' ? ' bk-tbm-series' : ''); }
/** Month before / Last year PICKED but the server sent no compare block (no books that far back): an empty column, not a missing one */
function bkTbNoCompare() { return BK.tbCmp === 'month' || BK.tbCmp === 'year' ? { how: BK.tbCmp, none: true } : null; }
/** the compares that draw one column per series entry (the months, the quarters) rather than Last year / Change / % */
function bkTbMonthly(comparison) { return !!comparison && ['months', 'quarters', 'periods'].indexOf(comparison.how) >= 0; }
/** how many leading columns of the series stand wholly before the books: left out, as on the P&L and the balance sheet (books-compare.js leading) */
function bkTbLeading(reply, comparison) { return bkTbIsPeriods(comparison) ? CBCompare.leading(reply.series || []) : 0; }
/** a period column's heading, in the chooser's own words */
function bkTbPeriodHead(day) { return CBCompare.heading({ from: day.from, to: day.as_at, partial: day.partial, before_books: day.before_books }, CBCompare.by('tb')); }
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
    first = bkBooksStartMonth() || '',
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
    '<select data-cbsid="' + code + '"' + bkMountAttribute('BKS004') + ' class="inp sm" style="max-width:11em;min-width:5.5em" id="' + id + '" data-testid="' + id.replace(/_/g, '-') + '" aria-label="' + esc(label) + '"' + (disabledWhy ? ' disabled title="' + esc(disabledWhy) + '"' : '') + ' data-which="' + which + '" onchange="bkTbSet(this.dataset.which, this.value)">' +
    options.map(function (item) { return '<option value="' + esc(item[0]) + '"' + (String(item[0]) === String(chosen) ? ' selected' : '') + '>' + esc(item[1]) + '</option>'; }).join('') + '</select>'
  );
}
/** the ONE line over the trial balance (ACC-471, W6-24): ‹ [As at today / end of each month ▾] › · Compare ▾ · Show ▾; it takes no row of its own (the first data row stays within 20% / 30%) */
function bkTbPicksHTML(asOf) {
  var comparing = BK.tbCmp || (BK.tbLast && !BK.tbLast.compare ? 'none' : 'year'), /* FW24-R11: nothing a year back and nothing picked: it opens plain, not on three empty columns */
    arrow = function (dir, code, mark, word) { return '<button data-cbsid="' + code + '"' + bkMountAttribute('BKS004') + ' type="button" class="btn sm" data-testid="tb-step-' + (dir < 0 ? 'earlier' : 'later') + '" aria-label="' + esc(tx(word)) + '" title="' + esc(tx(word)) + '" data-dir="' + dir + '" onclick="bkTbStep(Number(this.dataset.dir))">' + mark + '</button>'; };
  return (
    '<style>@media (min-width:701px){#tb_asof.inp{max-width:14em!important}}@media (min-width:1280px){#bk_body .supacts:has(>.tb-line){display:grid!important;grid-template-columns:auto 1fr auto;column-gap:8px;row-gap:0!important;align-items:center;line-height:1.1;padding-inline-end:44px}#bk_body .supacts>.tb-line{grid-area:1/1/span 2}#bk_body .supacts>.tb-heading{grid-area:1/2;justify-self:end;margin:0!important;white-space:nowrap}#bk_body .supacts>[data-testid=amounts-in]{grid-area:2/2;justify-self:end;margin:0!important;font-size:11px!important}#bk_body .supacts>[data-testid=tb-balanced]{grid-area:1/3/span 2;white-space:nowrap}}@media (min-width:701px) and (max-width:1279px){.supacts:has(>.tb-line){flex-wrap:wrap;padding-inline-end:40px}.supacts>.tb-heading,.supacts>[data-testid=tb-balanced]{white-space:nowrap}}</style>' + /* FW24-R10: the day's words whole; on a narrow laptop the bar wraps (at 1366 it must not: W19's first-row ceiling) */
    '<span class="tb-line" data-testid="tb-line" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-width:0">' + arrow(-1, 'BKS004-B03', '‹', 'Earlier') +
    bkTbSelect('BKS004-S01', 'tb_asof', tx('As of'), bkTbDays(asOf).map(function (day) { return [day, bkTbDayWords(day)]; }), asOf, 'day') +
    arrow(1, 'BKS004-B04', '›', 'Later') +
    bkTbSelect('BKS004-S02', 'tb_compare', tx('Compare'), [['none', tx('No comparison')], ['month', tx('Vs month before')], ['year', tx('Vs last year')], ['trend', tx('12-month trend')], ['side', tx('12 months')], ['quarters', tx('4 quarters')]], comparing, 'compare') +
    bkTbSelect('BKS004-S03', 'tb_only', tx('Show'), [['all', tx('All lines')], ['moved', tx('Moved only')]], BK.tbShowOnly || 'all', 'only', (comparing === 'year' || comparing === 'month') ? '' : tx('Pick a comparison first: a line moved against the one you compare with')) + '</span>'
  );
}
/** Show: only the lines that moved against the comparison (the server's own change_minor, never worked out here); the rows hidden are counted, the totals stay the server's and include them */
function bkTbMoved(reply, comparison) {
  var all = (reply && reply.rows) || [];
  if (!comparison || BK.tbShowOnly !== 'moved') return { rows: all, hidden: 0 };
  var kept = all.filter(function (row) { return row.moved === undefined ? Number(row.change_minor || 0) !== 0 : row.moved; }); /* the server's own `moved`: a line can move where no change is shown */
  return { rows: kept, hidden: all.length - kept.length };
}

/* ── the 12 months (W6-24) and the colour by CONTEXT (W6-27): the server's months_minor (net per month, oldest first, null before the books) and rise_good (+1 a rise is good, -1 bad, 0 depends) ── */
/** a line's direction over the series on its OWN side (debit side +, credit side -): +1 grew, -1 shrank, 0 flat / unknown. Only compares the server's two figures; no money is added. */
function bkTbDirection(row) {
  var list = (row.months_minor || []).filter(function (value) { return value != null; }), side = Number(row.dr_minor) > 0 ? 1 : Number(row.cr_minor) > 0 ? -1 : 0;
  if (list.length < 2 || !side) return 0;
  var first = Number(list[0]), last = Number(list[list.length - 1]), up = last > first ? 1 : last < first ? -1 : 0;
  return up * side;
}
/** the context colour of a line: ok / red only where the server says a rise is clear (rise_good), grey where it depends */
function bkTbTone(row) {
  var good = Number(row.rise_good), dir = bkTbDirection(row);
  if (!good || !dir) return 'var(--grey)';
  return good * dir > 0 ? 'var(--ok-2)' : 'var(--red-i)';
}
/** the arrow that goes with the colour (never colour alone) */
function bkTbArrow(row) {
  var dir = bkTbDirection(row);
  return dir > 0 ? '▲' : dir < 0 ? '▼' : '–';
}
/** the column heads after Credit for the chosen compare */
function bkTbExtraHeads(reply, comparison) {
  if (!comparison) return [];
  if (comparison.how === 'months' && BK.tbCmp === 'trend') return [{ t: tx('12 months') }, { t: '' }];
  if (bkTbIsPeriods(comparison)) return bkTbPeriodHeads(reply, comparison);
  if (bkTbMonthly(comparison)) {
    var names = typeof monthNames === 'function' ? monthNames('short') : [];
    return (reply.series || []).map(function (day) { return { t: esc(names[Number(String(day.as_at).slice(5, 7)) - 1] || String(day.as_at).slice(0, 7)) + (day.to_date ? ' ' + esc(tx('to date')) : ''), num: 1 }; }); /* a quarter still running says so; one not begun keeps its heading and an empty column (W6-09) */
  }
  var words = bkTbCompareWords(comparison); /* none: the server had no books that far back, so the column stays and says so */
  return [{ t: words[0], num: 1 }, { t: words[1], num: 1 }, { t: words[2], num: 1 }];
}
/** the period columns' heads, a "Change" after each period but the first */
function bkTbPeriodHeads(reply, comparison) {
  return [].concat.apply([], CBCompare.arrange((reply.series || []).slice(bkTbLeading(reply, comparison)).map(function (day, at) {
    var head = { t: esc(bkTbPeriodHead(day)), num: 1 };
    return at && CBCompare.changeHead() ? [head, { t: esc(tx('Change')), num: 1 }] : [head];
  })));
}
/** one line's period cells: the server's balance, and after each period but the first its change on the side it stands on, coloured only where the server says a rise is good or bad */
function bkTbPeriodCells(row, reply, comparison, currency) {
  var from = bkTbLeading(reply, comparison), months = row.months_minor || [];
  return CBCompare.arrange((reply.series || []).slice(from).map(function (day, shown) {
    var at = from + shown, cell = '<td class="num">' + (months[at] == null ? bkFig(null, currency) : esc(bkDrCr(months[at], currency))) + '</td>';
    if (!shown) return cell;
    var change = CBTbChange.column(row, at), good = (row.columns_rise_good || [])[at];
    return cell + CBCompare.changeCell(change.change_minor, change.change_bp, currency, good ? good < 0 : null, day.change_why, change.side);
  })).join('');
}
/** under the period columns: income and expense are year to date, last year's profit moved where a new year began, the books' first day, and why a column has no change */
function bkTbPeriodNotes(reply, comparison) {
  var series = (reply.series || []).slice(bkTbLeading(reply, comparison));
  var quiet = function (testid, words) { return '<div class="muted" data-testid="' + testid + '" style="font-size:12px;margin-top:4px">' + esc(words) + '</div>'; };
  var moved = series.some(function (day) { return day.new_year; }) ? quiet('tb-new-year', tx('Where a new financial year begins, last year\'s profit moved into retained earnings.')) : '';
  return quiet('tb-year-to-date', tx('Income and expenses are year to date.')) + moved +
    CBCompare.note({ columns: series.map(function (day) { return { from: day.from, to: day.as_at, change_why: day.change_why }; }), by: CBCompare.by('tb'), dropped: bkTbLeading(reply, comparison), books_from: bkBooksStart() });
}
/** the three words of Last year / Change / % (or the month before): the column heads on a wide screen, the labels of the row's second line on a phone (ONE definition; TB-COMPARE-OVERLAP-390-1) */
function bkTbCompareWords(comparison) {
  var month = comparison.how === 'month';
  return [tx(comparison.none ? (month ? 'No figures a month before' : 'No figures last year') : month ? 'Month before' : 'Last year'), tx('Change'), '%'];
}
/** the cells of one row for the 12 months: trend = one line (low to high) and the arrow; side = one figure per month */
function bkTbMonthCells(row, reply, comparison, currency) {
  var months = row.months_minor || [], tone = bkTbTone(row);
  if (BK.tbCmp === 'trend') {
    var line = window.CBDraw && CBDraw.spark ? CBDraw.spark(months, { width: 120, height: 22, stroke: tone, aria: row.name, tid: 'tb-trend-' + row.code }) : '';
    return '<td data-testid="tb-trend" style="color:' + tone + '">' + line + '</td><td data-testid="tb-trend-arrow" style="color:' + tone + '" aria-label="' + esc(tx('Direction')) + '">' + bkTbArrow(row) + '</td>';
  }
  if (bkTbIsPeriods(comparison)) return bkTbPeriodCells(row, reply, comparison, currency);
  return (reply.series || []).map(function (day, at) {
    return '<td class="num" style="color:' + tone + '">' + (day.future ? '' : months[at] == null ? bkFig(null, currency) : esc(bkDrCr(months[at], currency))) + '</td>';
  }).join('');
}
/** the legend of the colours (shown with the 12 months only) */
function bkTbLegend() {
  return '<div class="sub" data-testid="tb-legend" style="font-size:var(--fs-1);margin-top:6px"><span style="color:var(--ok-2)">▲ ' + esc(tx('good for the business')) + '</span> · <span style="color:var(--red-i)">▼ ' + esc(tx('bad for the business')) + '</span> · <span style="color:var(--grey)">' + esc(tx('grey: it depends (tax, clearing, stock, owner)')) + '</span></div>';
}
/** the empty cells under the compare columns of the Total row: one per column the compare drew */
function bkTbBlankCells(reply, comparison) {
  return bkTbExtraHeads(reply, comparison).map(function () { return '<td></td>'; }).join('');
}
/** the phone's words for the compare cells (5-7 of a row): the SAME words as the column heads (bkTbCompareWords), set as the cells' ::before; no last-year books = those cells are not drawn */
function bkTbPhoneCompareStyle(comparison) {
  if (!comparison || bkTbMonthly(comparison)) return '';
  var cells = '@media (max-width:620px){#bk_body table.bk-tbm:not(.bk-tbm-series) tbody td.num:nth-of-type(n+5)', words = bkTbCompareWords(comparison);
  if (comparison.none) return '<style>' + cells + '{display:none}}</style>';
  return '<style>' + words.map(function (word, at) { return cells.replace('(n+5)', '(' + (5 + at) + ')') + '::before{content:"' + String(word).replace(/["\\\n]/g, ' ') + '"}'; }).join('}') + '}</style>';
}
/** what stands under the table: the highlight rule for one earlier day, the colour legend for the 12 months, then the Export box */
function bkTbFoot(reply, comparison, currency) {
  var note = !comparison || bkTbIsPeriods(comparison) ? '' : bkTbMonthly(comparison) ? bkTbLegend() : bkOverNote(reply.over_rule, currency, 'BKS004-P03', 'tb-over-note');
  return bkTbPhoneCompareStyle(comparison) + '<div class="bk-tb-foot" style="margin-top:6px">' + note + bkTbExportHTML() + '</div>'; /* the whole foot sits UNDER the table (accounts-page.css orders it last), so the first data row stays within 20% / 30% of the screen (W19) */
}
/* ── Export (W6-26): the trial balance as a CSV file (Excel opens it) or the browser's print / save as PDF. The file's cells go through the page's ONE writer (bkCsvCell) and ONE saver (bkSaveCsv) — nothing is copied ── */
/** THE ONE pair under a statement (trial balance, profit and loss, balance sheet: same place, same words): Print, and the Export dropdown beside it; a pick runs bkTbExport and the box goes back to its title */
function bkStmtToolsHTML(kind) {
  return '<span class="bk-tools" data-testid="stmt-tools" style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap">' +
    '<button type="button" data-cbsid="CMP041-S01" class="btn sm" data-testid="' + kind + '-print" onclick="window.print()">' + esc(tx('Print')) + '</button>' +
    '<select data-cbsid="CMP041-S01"' + bkMountAttribute('CMP041') + ' class="inp sm" style="max-width:9em" id="' + kind + '_export" data-testid="' + kind + '-export" data-kind="' + kind + '" aria-label="' + esc(tx('Export')) + '" onchange="bkTbExport(this)">' +
    '<option value="">' + esc(tx('Export')) + '</option><option value="csv">' + esc(tx('CSV file (Excel opens it)')) + '</option><option value="pdf">' + esc(tx('Print or save as PDF')) + '</option></select></span>';
}
function bkTbExportHTML() { return bkStmtToolsHTML('tb'); }
/** the line of Print and Export under the profit and loss and the balance sheet, where the trial balance has its own */
function bkStmtFootHTML(kind) { return '<div class="bk-tb-foot" style="margin-top:6px">' + bkStmtToolsHTML(kind) + '</div>'; }
/** one cell of a money column: the server's minor units as plain decimals (never a currency symbol, so a spreadsheet reads a number) */
function bkTbCsvMoney(minor, currency) {
  return minor == null ? '' : CBUiMoney.minorText(minor, currency, { mark: '.' }); /* csv-ok: the one minor-unit text helper (string arithmetic), a spreadsheet mark */
}
/** the trial balance on screen as CSV text: code, ledger, debit, credit, then what the compare drew (the server's own figures) */
function bkTbCsv(reply) {
  var cur = reply.currency, comparison = bkTbComparison(reply), monthly = bkTbMonthly(comparison), /* the screen's one reader: "No comparison" exports no compare columns either */
    heads = ['code', 'ledger', 'debit', 'credit'].concat(bkTbExtraHeads(reply, comparison).map(function (head) { return String(head.t).replace(/&[a-z]+;/g, ''); }).filter(Boolean));
  var lines = [heads].concat(bkTbMoved(reply, comparison).rows.map(function (row) {
    var extra = monthly ? (row.months_minor || []).slice(bkTbLeading(reply, comparison)).map(function (value) { return bkTbCsvMoney(value, cur); }) : comparison ? [bkTbCsvMoney(row.prior_net_minor, cur), bkTbCsvMoney(row.change_minor, cur), row.change_bp == null ? '' : String(row.change_bp / 100)] : [];
    return [row.code, row.name, bkTbCsvMoney(row.dr_minor, cur), bkTbCsvMoney(row.cr_minor, cur)].concat(extra);
  }));
  lines.push(['', 'Total', bkTbCsvMoney(reply.total_dr_minor, cur), bkTbCsvMoney(reply.total_cr_minor, cur)]);
  return lines.map(function (line) { return line.map(bkCsvCell).join(','); }).join('\r\n') + '\r\n';
}
/** a carried percent (basis points) as a plain CSV number */
function bkCsvPct(bp) { return bp == null ? '' : String(bp / 100); }
/** month by month or quarter by quarter: the columns table on screen as CSV rows, each ledger's figure per column and the whole period last (the server's own figures) */
function bkPlColsRows(reply) {
  var currency = reply.currency, columns = reply.columns, by = reply.by_line || {};
  var cell = function (minor) { return bkTbCsvMoney(minor, currency); };
  var row = function (code, name, figures, whole) { return [code, name].concat(figures.map(cell), [cell(whole)]); };
  var rows = [['code', 'ledger'].concat(columns.map(function (column) { return plcHeading(column, reply.by); }), ['total'])];
  ['income', 'expense'].forEach(function (side) {
    (by[side] || []).forEach(function (head) {
      (head.accounts || []).forEach(function (x) { rows.push(row(x.code, x.name, x.columns_minor || [], x.amount_minor)); });
    });
    rows.push(row('', side === 'income' ? 'Total income' : 'Total expenses', columns.map(function (column) { return column[side + '_minor']; }), reply['total_' + side + '_minor']));
  });
  rows.push(row('', 'Profit (loss)', columns.map(function (column) { return column.profit_minor; }), reply.profit_minor));
  return rows;
}
/** the profit and loss on screen as CSV text: the server's own lines and totals, with the compare columns when it sent them */
function bkPlCsv(reply) {
  if (reply.by && reply.columns) return bkPlColsRows(reply).map(function (row) { return row.map(bkCsvCell).join(','); }).join('\r\n') + '\r\n';
  var currency = reply.currency, compared = reply.compare, by = reply.by_line || {};
  var plFigure = function (minor) { return bkTbCsvMoney(minor, currency); };
  var line = function (code, name, now, prior, change, changeBp, share) {
    return [code, name, plFigure(now)].concat(compared ? [plFigure(prior), plFigure(change), bkCsvPct(changeBp)] : [], [bkCsvPct(share)]);
  };
  var lines = [['code', 'ledger', 'this period'].concat(compared ? [compared.how === 'year' ? 'last year' : 'before', 'change', 'change %'] : [], ['% of income'])];
  ['income', 'expense'].forEach(function (side) {
    (by[side] || []).forEach(function (head) {
      (head.accounts || []).forEach(function (x) { lines.push(line(x.code, x.name, x.amount_minor, x.prior_minor, x.change_minor, x.change_bp, x.share_bp)); });
    });
    var before = compared || {};
    lines.push(line('', side === 'income' ? 'Total income' : 'Total expenses', reply['total_' + side + '_minor'], before['total_' + side + '_minor'], before[side + '_change_minor'], before[side + '_change_bp'], reply['total_' + side + '_share_bp']));
  });
  if (typeof reply.profit_minor === 'number') lines.push(line('', 'Profit (loss)', reply.profit_minor, compared && compared.profit_minor, null, compared && compared.profit_change_bp, reply.profit_share_bp));
  return lines.map(function (row) { return row.map(bkCsvCell).join(','); }).join('\r\n') + '\r\n';
}
/** the balance sheet on screen as CSV text: each side's ledgers as the server sent them, then the carried totals */
function bkBsCsv(reply) {
  var currency = reply.currency, compare = reply.compare || {};
  var bsFigure = function (minor) { return bkTbCsvMoney(minor, currency); };
  var before = function (side) { return bkBsWas(compare, side); };
  var total = function (name, side) { return ['', name, bsFigure(reply[side]), bsFigure(before(side).month), bsFigure(before(side).year), '', '']; };
  var lines = [['code', 'ledger', 'this date', 'a month ago', 'a year ago', 'change', 'change %']];
  [['assets', 'Total assets', 'total_assets_minor'], ['liabilities', 'Total liabilities', 'total_liabilities_minor'], ['equity', 'Total equity', 'total_equity_minor']].forEach(function (side) {
    (reply[side[0]] || []).forEach(function (x) { lines.push([x.code, x.name, bsFigure(x.amount_minor), bsFigure(x.prior_month_minor), bsFigure(x.prior_year_minor), bsFigure(x.change_minor), bkCsvPct(x.change_bp)]); });
    lines.push(total(side[1], side[2]));
  });
  lines.push(total('Total liabilities and equity', 'total_liab_equity_minor'));
  return lines.map(function (row) { return row.map(bkCsvCell).join(','); }).join('\r\n') + '\r\n';
}
/** the day a statement's file is named by: the day it was read at, else the end of its period (the balance sheet's as_at is a set of days, never a name) */
function bkStmtDay(reply) {
  var days = [reply.asOf, reply.as_at, reply.to, (reply.period || {}).to].filter(function (day) { return typeof day === 'string'; });
  return String(days[0] || bkToday()).slice(0, 10);
}
/** the Export dropdown's pick: the CSV file of the statement on screen, or the browser's print dialog (which also saves a PDF); the box goes back to "Export" */
function bkTbExport(pick) {
  var kind = pick.value, of = (pick.getAttribute && pick.getAttribute('data-kind')) || 'tb';
  pick.value = '';
  if (kind === 'pdf') return window.print();
  if (kind !== 'csv') return;
  var file = { tb: ['trial-balance-', BK.tbLast, bkTbCsv], pl: ['profit-and-loss-', BK.plLast, bkPlCsv], bs: ['balance-sheet-', BK.bsLast, bkBsCsv] }[of];
  if (file && file[1]) bkSaveCsv(file[0] + bkStmtDay(file[1]) + '.csv', file[2](file[1]));
}
