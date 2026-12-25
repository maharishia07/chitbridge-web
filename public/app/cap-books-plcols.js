/* cap-books-plcols.js — the PROFIT AND LOSS by month / by quarter, and its chart (P-14, P-11; mock docs/walks/mocks/journey/08-pl.html, walk W6-30..34, 10 Dec 2026).
 * ID        BKS005
 * OWNER     cb-reports
 * RISK      money
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * OWNS      the "By" dropdown (whole period · month by month · quarter by quarter) · the columns table under the P&L · the one chart of those columns (CBDraw.seriesMount: Line · Columns · Bars · Table) · the P&L's all-dash "% of income" hidden and one total line for a one-ledger heading (P-11)
 * CALLED BY cap-books.js (bkPlQuery adds `by`, bkPL puts the dropdown and calls bkPlColsPaint); accounts-start.js loads this file with the Focus popups.
 * FLOW      By picked → bkPlQuery sends ?by= → api GET /pl answers columns[] (+ columns_minor on every line) → bkPlColsPaint: a table of the api's own figures, one chart of the picked heading over the columns
 * ⭐ NO SUM HERE: every column figure, line figure and head figure is the api's (lib/books-pl-columns over Books.profitAndLossMonths); the page only lays them out. The chart reads the same columns as the table, through the ONE shared chart (CBDraw.seriesMount), never a second series.
 */
'use strict';
const PLCOLS_BYS = [['', 'Whole period'], ['month', 'Month by month'], ['quarter', 'Quarter by quarter']];
const PLCOLS_SHOWS = [['profit_minor', 'Profit'], ['income_minor', 'Income'], ['expense_minor', 'Expenses']];
const PLCOLS = { show: 'profit_minor' };
const plcMonthWord = (day) => monthNames('short')[Number(String(day).slice(5, 7)) - 1] + ' ' + String(day).slice(0, 4);

/** the By dropdown, beside Compare */
function bkPlByHTML() {
  return '<select data-cbsid="CMP041-S01"' + bkMountAttribute('CMP041') + ' class="inp" id="pl_by" data-testid="pl-by" aria-label="' + esc(tx('Show by')) + '" onchange="bkPlByPick(this.value)">' +
    PLCOLS_BYS.map((item) => '<option value="' + item[0] + '"' + (item[0] === (BK_PL.by || '') ? ' selected' : '') + '>' + esc(tx(item[1])) + '</option>').join('') + '</select>';
}
function bkPlByPick(value) {
  BK_PL.by = PLCOLS_BYS.some((item) => item[0] === value) ? value : '';
  bkTab('pl');
}
/** a column's heading: the month, or the first and last month of a quarter; a part month is said as dates (the server cut it) */
function plcHeading(column, by) {
  if (by === 'quarter') return plcMonthWord(column.from).slice(0, 3) + ' – ' + plcMonthWord(column.to);
  return plcMonthWord(column.from);
}
/** P-12 (second level) [Close: pressing the same figure again closes the entries, the page's one drill bkDrillToggle]: a ledger's figure in a month or quarter column opens THAT column's own entries under the row (the page's one drill, bkDrillToggle, from the column's first to last day); a column with nothing is plain */
function plcDrillCell(minor, account, column, currency) {
  if (!Number(minor) || !account.code) return '<td class="num">' + bkFig(minor, currency) + '</td>';
  return '<td class="num"><button type="button" class="bk-dl" data-cbsid="SCR013-B01" data-testid="pl-col-drill" aria-expanded="false" onclick="bkDrillToggle(this,\'' + escJs(account.code) + '\',\'' + escJs(column.from) + '\',\'' + escJs(column.to) + '\',\'pl\',\'' + escJs(tx('Profit and loss')) + '\')">' + bkFig(minor, currency) + '</button></td>';
}
/** the table: each ledger a row, each column the api's figure for it; one head row, and a total line per head only when it holds more than one ledger and the section more than one head (P-11: never the same figure twice) */
function plcTable(reply, columns, currency) {
  const cell = (minor) => '<td class="num">' + bkFig(minor, currency) + '</td>';
  const head = '<thead><tr><th>' + esc(tx('Ledger')) + '</th>' + columns.map((column) => '<th class="num">' + esc(plcHeading(column, reply.by)) + '</th>').join('') + '<th class="num">' + esc(tx('Total')) + '</th></tr></thead>';
  const section = (title, lines, totals) =>
    '<tr class="bk-sec"><td colspan="' + (columns.length + 2) + '">' + esc(tx(title)) + '</td></tr>' +
    (lines || []).map((line) => {
      const accounts = line.accounts || [];
      return '<tr class="bk-grp"><td colspan="' + (columns.length + 2) + '">' + esc(line.label) + '</td></tr>' +
        accounts.map((account) => '<tr><td><span class="bk-ind">' + esc(account.name) + '</span></td>' + (account.columns_minor || []).map((minor, at) => plcDrillCell(minor, account, columns[at], currency)).join('') + cell(account.amount_minor) + '</tr>').join('') +
        (accounts.length > 1 && lines.length > 1 ? '<tr class="bk-sub"><td>' + esc(tx('Total') + ' ' + line.label) + '</td>' + (line.columns_minor || []).map(cell).join('') + cell(line.amount_minor) + '</tr>' : '');
    }).join('') +
    '<tr class="bk-tot"><td>' + esc(tx(title === 'Income' ? 'Total income' : 'Total expenses')) + '</td>' + columns.map((column) => cell(column[totals])).join('') + cell(reply['total_' + (title === 'Income' ? 'income' : 'expense') + '_minor']) + '</tr>';
  const row = columns.map((column) => column.profit_minor).concat(reply.profit_minor);
  const profit = '<tr class="bk-tot"><td>' + esc(bkProfitWord(row)) + '</td>' + row.map((minor) => cell(bkProfitShown(minor, row))).join('') + '</tr>';
  return '<div class="bk-scroll"><table class="bk-st" data-testid="pl-cols-table">' + head + '<tbody>' + section('Income', (reply.by_line || {}).income, 'income_minor') + section('Expenses', (reply.by_line || {}).expense, 'expense_minor') + profit + '</tbody></table></div>';
}
/** the chart's points: one per column, the api's own figure of the heading shown */
function plcPoints(reply, columns) {
  return columns.map((column) => ({ key: String(column.from).slice(0, 7) + (reply.by === 'quarter' ? '-q' : ''), label: plcHeading(column, reply.by), value: column[PLCOLS.show], reason: null, title: plcHeading(column, reply.by) }));
}
/** J-08: with the columns chart under the table the page scrolls as a whole (the table keeps its own height and the chart its own: never squashed into a strip, never over the rows); the rules are put in once */
function plcPageStyle() {
  if (document.getElementById('plc-style')) return;
  const style = document.createElement('style');
  style.id = 'plc-style';
  style.textContent = '#bk_body:has([data-testid=pl-cols-chart]){overflow:auto}#bk_body:has([data-testid=pl-cols-chart])>.bk-scroll{flex:0 0 auto}[data-testid=pl-cols-chart]{flex:0 0 auto;min-width:0}';
  document.head.appendChild(style);
}
/** the box under the table: Show ▾ (profit · income · expenses) and the one chart (type dropdown inside) */
function plcChartMount(body, reply, columns, currency) {
  if (!(window.CBDraw && window.CBDraw.seriesMount)) return bkQuiet('pl-chart', new Error('the chart helper did not load'));
  plcPageStyle();
  const slot = document.createElement('div');
  slot.setAttribute('data-testid', 'pl-cols-chart');
  slot.style.cssText = 'width:100%;margin:8px 0';
  slot.innerHTML = '<div data-plc-view style="width:100%"></div>';
  body.appendChild(slot);
  const showHTML = () => '<select data-cbsid="CMP041-S01"' + bkMountAttribute('CMP041') + ' class="inp cb-cv-select" id="plc_show" data-testid="pl-cols-show" aria-label="' + esc(tx('Show')) + '">' +
    PLCOLS_SHOWS.map((item) => '<option value="' + item[0] + '"' + (item[0] === PLCOLS.show ? ' selected' : '') + '>' + esc(tx(item[1])) + '</option>').join('') + '</select>';
  /* P-10: the heading names what the chart shows (the picked heading, by month or by quarter); the Show and the type selects sit in ONE row beside it; level figures only on the first, last and highest point */
  const titleOf = () => tx(PLCOLS_SHOWS.filter((item) => item[0] === PLCOLS.show)[0][1]) + ' ' + tx(reply.by === 'quarter' ? 'by quarter' : 'by month');
  const mount = slot.querySelector('[data-plc-view]'),
    view = window.CBDraw.seriesMount(mount, plcPoints(reply, columns), {
    valueLabels: 'ends', title: titleOf(), headHtml: showHTML(),
    tid: 'pl-cols-chart', storeKey: 'cb.pl.chartView', codes: { view: 'CMP040-S01' }, aria: tx('Profit and loss by period'), fmt: (minor) => bkMoney(minor, currency),
    words: { later: tx('later months still to come'), before: tx('no books before'), notYet: tx('Not yet'), noBooks: tx('No books'), month: tx('Period'), amount: tx('Amount'), note: tx('Note'), group: tx('Chart type'), line: tx('Line'), columns: tx('Columns'), bars: tx('Bars'), table: tx('Table') }
  });
  mount.addEventListener('change', (event) => {
    if (event.target.id !== 'plc_show') return;
    PLCOLS.show = PLCOLS_SHOWS.some((item) => item[0] === event.target.value) ? event.target.value : 'profit_minor';
    view.setOptions({ title: titleOf(), headHtml: showHTML() });
    view.setPoints(plcPoints(reply, columns));
  });
}
/** P-11: the "% of income" column holds only dashes when income is nil: take it out of the plain table (header, rows and the heading rows' span) */
function bkPlHideShare(body, reply) {
  if (Number(reply.total_income_minor) !== 0) return; /* sum-ok: a zero test of ONE server figure for an empty-state hint, no arithmetic */
  const table = body.querySelector('[data-testid=pl-table]');
  if (!table) return;
  [].slice.call(table.rows).forEach((row) => {
    const last = row.cells[row.cells.length - 1];
    if (last && last.colSpan > 1) last.colSpan -= 1;
    else if (row.cells.length > 1) row.deleteCell(row.cells.length - 1);
  });
}
/** after the plain P&L is drawn: with columns, the columns table and chart take the table's place; without, only the all-dash share is hidden */
function bkPlColsPaint(body, reply, currency) {
  bkPlBasisNote(body);
  if (!reply.columns || !reply.columns.length) return bkPlHideShare(body, reply);
  const plain = body.querySelector('[data-testid=pl-table]'),
    holder = plain && plain.closest('.bk-scroll');
  if (holder) holder.outerHTML = plcTable(reply, reply.columns, currency);
  plcChartMount(body, reply, reply.columns, currency);
}
/** PF-9: one quiet line under the P&L saying what its profit is: before income tax, with unrealised exchange gains and losses in it (the same words on every P&L, one place) */
function bkPlBasisNote(body) {
  if (!body || body.querySelector('[data-testid=pl-basis-note]')) return;
  const note = document.createElement('div');
  note.setAttribute('data-testid', 'pl-basis-note');
  note.style.cssText = 'order:99;padding:6px 0;font-size:var(--fs-1);color:var(--grey)';
  note.textContent = tx('Profit is before income tax and includes exchange gains and losses not yet realised.');
  body.appendChild(note);
}
