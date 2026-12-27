/* cap-books-plcols.js — the PROFIT AND LOSS by month / by quarter, and its chart (P-14, P-11; mock docs/walks/mocks/journey/08-pl.html, walk W6-30..34, 10 Dec 2026).
 * ID        BKS005
 * OWNER     cb-reports
 * RISK      money
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * OWNS      the "By" dropdown (whole period · month by month · quarter by quarter) · the columns table under the P&L · the one chart of those columns (CBDraw.seriesMount: Line · Columns · Bars · Table) · the P&L's all-dash "% of income" hidden and one total line for a one-ledger heading (P-11)
 *           The chart's BOOK FORM (upright columns, every figure on its bar, Loss/Profit by word) is behind bookForm('plchart'); off = the chart as it was.
 * CALLED BY cap-books.js (bkPlQuery adds `by`, bkPL puts the dropdown and calls bkPlColsPaint); accounts-start.js loads this file with the Focus popups.
 * FLOW      By picked → bkPlQuery sends ?by= → api GET /pl answers columns[] (+ columns_minor on every line) → bkPlColsPaint: a table of the api's own figures, one chart of the picked heading over the columns
 * ⭐ NO SUM HERE: every column figure, line figure and head figure is the api's (lib/books-pl-columns over Books.profitAndLossMonths); the page only lays them out. The chart reads the same columns as the table, through the ONE shared chart (CBDraw.seriesMount), never a second series.
 */
'use strict';
const PLCOLS_BYS = [['', 'Whole period'], ['month', 'Month by month'], ['quarter', 'Quarter by quarter']];
const PLCOLS_SHOWS = [['profit_minor', 'Profit'], ['income_minor', 'Income'], ['expense_minor', 'Expenses']];
const PLCOLS = { show: 'profit_minor' };
const PLCOLS_NARROW_PX = 60, PLCOLS_WIDTHS = { least: 300, most: 760 };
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
function plcDrillCell(minor, account, column, currency, look) {
  if (!Number(minor) || !account.code) return plcMonthCell(minor, currency, look);
  return '<td class="num"><button type="button" class="bk-dl" data-cbsid="SCR013-B01" data-testid="pl-col-drill" data-minor="' + Number(minor) + '" aria-expanded="false" onclick="bkDrillToggle(this,\'' + escJs(account.code) + '\',\'' + escJs(column.from) + '\',\'' + escJs(column.to) + '\',\'pl\',\'' + escJs(tx('Profit and loss')) + '\')">' + bkFig(minor, currency) + '</button></td>';
}
/** `look` (the new P&L page, books-pl-months.js; absent = the table as it was): its own month heading, and a last column "% of income" from the server's shares */
function plcShare(look, shareBp) { return look ? '<td class="num">' + bkSharePct(shareBp) + '</td>' : ''; }
/** one month's or quarter's figure: with `look`, a zero is a short dash whose hover text is the figure ("A$0.00"), so it is never mistaken for bkFig's "—" (the server sent none); the Total column keeps its zeros */
function plcMonthCell(minor, currency, look) {
  if (!look || minor !== 0) return '<td class="num">' + bkFig(minor, currency) + '</td>';
  const figure = esc(bkMoney(minor, currency));
  return '<td class="num"><span class="plm-quiet" data-minor="0" title="' + figure + '" aria-label="' + figure + '" role="text">–</span></td>';
}
/** the table: each ledger a row, each column the api's figure for it; one head row, and a total line per head only when it holds more than one ledger and the section more than one head (P-11: never the same figure twice) */
function plcTable(reply, columns, currency, look) {
  const change = look && look.change, groups = reply.by_line || {};
  const span = change ? columns.length * 2 : columns.length + (look ? 3 : 2), headWords = look ? look.heading : plcHeading;
  const spread = (cells, line, costs) => (change ? change.spread(cells, line.columns_change_minor, line.columns_change_bp, costs) : cells.join(''));
  const ofTotals = (side) => ({ columns_change_minor: columns.map((column) => column[side + '_change_minor']), columns_change_bp: columns.map((column) => column[side + '_change_bp']) });
  const tail = (html) => (change ? '' : html);
  const cell = (minor) => '<td class="num">' + bkFig(minor, currency) + '</td>', monthCell = (minor) => plcMonthCell(minor, currency, look);
  const heads = columns.map((column) => '<th class="num">' + esc(headWords(column, reply.by)) + '</th>');
  const head = '<thead><tr><th>' + esc(tx('Ledger')) + '</th>' + (change ? change.heads(heads) : heads.join('')) + tail('<th class="num">' + esc(tx('Total')) + '</th>' + (look ? '<th class="num">' + esc(tx('% of income')) + '</th>' : '')) + '</tr></thead>';
  const section = (title, lines, totals) =>
    '<tr class="bk-sec"><td colspan="' + span + '">' + esc(tx(title)) + '</td></tr>' +
    (lines || []).map((line) => {
      const accounts = line.accounts || [];
      return '<tr class="bk-grp"><td colspan="' + span + '">' + esc(line.label) + '</td></tr>' +
        accounts.map((account) => '<tr><td><span class="bk-ind">' + (look && look.name ? look.name(account) : esc(account.name)) + '</span></td>' + spread((account.columns_minor || []).map((minor, at) => plcDrillCell(minor, account, columns[at], currency, look)), account, title !== 'Income') + tail((look && look.total ? look.total(account) : cell(account.amount_minor)) + plcShare(look, account.share_bp)) + '</tr>').join('') +
        (accounts.length > 1 && lines.length > 1 ? '<tr class="bk-sub"><td>' + esc(tx('Total') + ' ' + line.label) + '</td>' + spread((line.columns_minor || []).map(monthCell), line, title !== 'Income') + tail(cell(line.amount_minor) + plcShare(look, line.share_bp)) + '</tr>' : '');
    }).join('') +
    '<tr class="bk-tot"><td>' + esc(tx(title === 'Income' ? 'Total income' : 'Total expenses')) + '</td>' + spread(columns.map((column) => monthCell(column[totals])), ofTotals(title === 'Income' ? 'income' : 'expense'), title !== 'Income') + tail(cell(reply['total_' + (title === 'Income' ? 'income' : 'expense') + '_minor']) + plcShare(look, reply['total_' + (title === 'Income' ? 'income' : 'expense') + '_share_bp'])) + '</tr>';
  /* with changes beside them the profits keep their signs: a column under "Loss" turned positive would turn its change around */
  const row = columns.map((column) => column.profit_minor).concat(reply.profit_minor);
  const shown = (minor) => (change ? minor : bkProfitShown(minor, row));
  const profit = '<tr class="bk-tot' + (look ? ' bk-profit' : '') + '"><td>' + esc(change ? tx('Profit') : bkProfitWord(row)) + '</td>' + spread(columns.map((column) => monthCell(shown(column.profit_minor))), ofTotals('profit'), false) + tail(cell(shown(reply.profit_minor)) + plcShare(look, reply.profit_share_bp)) + '</tr>';
  return '<div class="bk-scroll"><table class="bk-st" data-testid="pl-cols-table">' + head + '<tbody>' + section('Income', groups.income, 'income_minor') + section('Expenses', groups.expense, 'expense_minor') + profit + '</tbody></table></div>';
}
/** the server cut this column's period short of its month's end (a part month, hatched and said in words) */
const plcIsPart = (column) => new Date(Date.parse(column.to + 'T00:00:00Z') + 86400000).getUTCDate() !== 1; /* sum-ok: a date test (does the period end on a month's last day), no money */
/** the chart's points: one per column, the api's own figure of the heading shown; on a narrow box the month is said without its year (the dates above name it) */
function plcPoints(reply, columns, width) {
  const narrow = width / columns.length < PLCOLS_NARROW_PX;
  return columns.map((column) => {
    const full = plcHeading(column, reply.by),
      short = reply.by === 'quarter' ? plcMonthWord(column.from).slice(0, 3) + '–' + plcMonthWord(column.to).slice(0, 3) : plcMonthWord(column.from).slice(0, -5);
    return { key: String(column.from).slice(0, 7) + (reply.by === 'quarter' ? '-q' : ''), label: narrow ? short : full, value: column[PLCOLS.show], reason: null, title: full, hatch: plcIsPart(column) };
  });
}
/** the profit columns read by the chart's one rule (chart-draw-inside.js signLooks): which way they go, each month's colour and word */
function plcSigns(columns) {
  const keys = columns.map((column) => String(column.from).slice(0, 7));
  return window.CBDraw.inside.signLooks(keys, (key) => columns[keys.indexOf(key.slice(0, 7))].profit_minor);
}
function plcTitle(reply, columns) {
  const quarter = reply.by === 'quarter';
  if (PLCOLS.show === 'income_minor') return tx(quarter ? 'Income by quarter' : 'Income by month');
  if (PLCOLS.show === 'expense_minor') return tx(quarter ? 'Expenses by quarter' : 'Expenses by month');
  const side = plcSigns(columns).side();
  if (side === 'loss') return tx(quarter ? 'Loss by quarter' : 'Loss by month');
  if (side === 'mixed') return tx(quarter ? 'Profit (loss) by quarter' : 'Profit (loss) by month');
  return tx(quarter ? 'Profit by quarter' : 'Profit by month');
}
/** what the chart says and colours per column: a loss or profit is written without its sign, its word in the title (or under each column when both happen); a part month says so */
function plcLooks(reply, columns, currency) {
  const profit = () => PLCOLS.show === 'profit_minor',
    columnOf = (key) => columns.find((column) => String(column.from).slice(0, 7) === key.slice(0, 7)),
    signs = plcSigns(columns);
  const look = window.CBDraw.inside.signLooks(columns.map((column) => String(column.from).slice(0, 7)), (key) => (profit() ? columnOf(key).profit_minor : 0));
  return {
    currency,
    colourOf: look.colourOf,
    lineColour: look.lineColour,
    fmt: (minor) => bkMoney(minor, currency),
    noteOf: (key) => {
      const column = columnOf(key),
        side = profit() && signs.wordOf(key) ? tx(signs.wordOf(key)) : '',
        part = plcIsPart(column) ? tx(column.to >= bkToday() ? 'so far' : 'part month') : ''; /* sum-ok: a date test for the words, no money */
      return [side, part].filter(Boolean).join(' ');
    }
  };
}
/** J-08: with the columns chart under the table the page scrolls as a whole (the table keeps its own height and the chart its own: never squashed into a strip, never over the rows); the rules are put in once */
function plcPageStyle() {
  if (document.getElementById('plc-style')) return;
  const style = document.createElement('style');
  style.id = 'plc-style';
  style.textContent = '#bk_body:has([data-testid=pl-cols-chart]){overflow:auto}#bk_body:has([data-testid=pl-cols-chart])>.bk-scroll{flex:0 0 auto}[data-testid=pl-cols-chart]{flex:0 0 auto;min-width:0}';
  document.head.appendChild(style);
}
/** the book form of this chart (every figure on upright columns) stands behind the common switch bookForm('plchart'); key missing = the chart as it was */
const plcBookForm = () => typeof bookForm === 'function' && !!bookForm('plchart');
/** the chart as it was: the line first, figures on the first, last and highest point; its heading is the picked head, by month or by quarter */
function plcPlainChart(reply, columns, currency) {
  return {
    points: () => columns.map((column) => ({ key: String(column.from).slice(0, 7) + (reply.by === 'quarter' ? '-q' : ''), label: plcHeading(column, reply.by), value: column[PLCOLS.show], reason: null, title: plcHeading(column, reply.by) })),
    title: () => tx(PLCOLS_SHOWS.filter((item) => item[0] === PLCOLS.show)[0][1]) + ' ' + tx(reply.by === 'quarter' ? 'by quarter' : 'by month'),
    options: { valueLabels: 'ends', fmt: (minor) => bkMoney(minor, currency), currency }
  };
}
/** the book form (LW25-16/27): upright columns first, every figure on its bar, drawn at the box's own width */
function plcBookChart(reply, columns, currency, mount, show) {
  if (show) PLCOLS.show = show; /* the new page picks the figure with its own three buttons */
  const width = Math.max(PLCOLS_WIDTHS.least, Math.min(PLCOLS_WIDTHS.most, mount.clientWidth || PLCOLS_WIDTHS.most));
  return {
    points: () => plcPoints(reply, columns, width),
    title: () => plcTitle(reply, columns),
    options: Object.assign({ valueLabels: 'inside', firstView: 'columns', width }, plcLooks(reply, columns, currency))
  };
}
/** the chart's spoken name, one home for both forms of the page */
function plcChartAria() { return tx('Profit and loss by period'); }
/** the shared chart's words for these charts, one place for both forms of the page */
function plcChartWords() {
  return { later: tx('later months still to come'), before: tx('no books before'), notYet: tx('Not yet'), noBooks: tx('No books'), month: tx('Period'), amount: tx('Amount'), note: tx('Note'), group: tx('Chart type'), line: tx('Line'), columns: tx('Columns'), bars: tx('Bars'), table: tx('Table') };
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
  /* P-10: the heading names what the chart shows; the Show and the type selects sit in ONE row beside it */
  const mount = slot.querySelector('[data-plc-view]'),
    chart = (plcBookForm() ? plcBookChart : plcPlainChart)(reply, columns, currency, mount),
    titleOf = chart.title,
    view = window.CBDraw.seriesMount(mount, chart.points(), Object.assign({
    title: titleOf(), headHtml: showHTML(),
    tid: 'pl-cols-chart', storeKey: 'cb.pl.chartView', codes: { view: 'CMP040-S01' }, aria: plcChartAria(),
    words: plcChartWords()
  }, chart.options));
  mount.addEventListener('change', (event) => {
    if (event.target.id !== 'plc_show') return;
    PLCOLS.show = PLCOLS_SHOWS.some((item) => item[0] === event.target.value) ? event.target.value : 'profit_minor';
    view.setOptions({ title: titleOf(), headHtml: showHTML() });
    view.setPoints(chart.points());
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
  if (reply.count && typeof CBCompare !== 'undefined') { /* periods side by side with their changes: the table alone */
    const shown = CBCompare.trim(reply);
    if (holder) holder.outerHTML = plcTable(shown, shown.columns, currency, CBCompare.look(shown)) + CBCompare.note(shown);
    return;
  }
  if (holder) holder.outerHTML = plcTable(reply, reply.columns, currency);
  plcChartMount(body, reply, reply.columns, currency);
}
/** PF-9: one quiet line under the P&L saying what its profit is: before income tax, with unrealised exchange gains and losses in it (the same words on every P&L, one place) */
function plcBasisWords() { return tx('Profit is before income tax and includes exchange gains and losses not yet realised.'); }
function bkPlBasisNote(body) {
  if (!body || body.querySelector('[data-testid=pl-basis-note]')) return;
  const note = document.createElement('div');
  note.setAttribute('data-testid', 'pl-basis-note');
  note.style.cssText = 'order:99;padding:6px 0;font-size:var(--fs-1);color:var(--grey)';
  note.textContent = plcBasisWords();
  body.appendChild(note);
}
