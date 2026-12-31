/* app/place-plmonths.js — PROFIT AND LOSS, the new form (switch word "plmonths", the accepted drawing of 27 Dec 05:43): one row of choices, three figures that filter, then the table or the chart.
 * ID        BKS005
 * OWNS      CBPlMonths.view(body) (the page) · the view and chart type chosen (device keys cb_pl_columns, cb_pl_chart) · the period list · the three figures and what a press on one shows · the month words of the page
 * CALLED BY app/books-places.js: fetched with place-plmonths.css only when the word is on, it hands over its painter (CBPlaces.add); off, nothing here is loaded or run
 * FLOW      GET /pl (by=month unless whole period) → months: plcTable with its own headings and "% of income" · whole period: the page's own table (bkPlTableRows), the only view with a comparison · chart: CBDraw over the same columns · an amount or a name opens the ledger's window
 * ⭐ NO SUM HERE: every figure is the server's reply.
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * OWNER     cb-finance
 * RISK      money
 */
'use strict';
(function (root) {
  var KEY = 'cb_pl_columns';
  var COLUMNS = [['month', 'Month by month'], ['quarter', 'Quarter by quarter'], ['whole', 'Whole period'], ['chart', 'Chart']];
  var CHART_KEY = 'cb_pl_chart';
  var TYPES = [['columns', 'Columns'], ['line', 'Line'], ['bars', 'Bars']];
  var COMPARES = [['year', 'Same days last year'], ['period', 'Period before'], ['none', 'No comparison']];
  var DOWNLOADS = [['print', 'Print'], ['pdf', 'Print or save as PDF'], ['csv', 'CSV file (Excel opens it)']];
  var SHOWN = { income: 'income_minor', expense: 'expense_minor', profit: 'profit_minor' };
  var SECTIONS = ['income', 'expense'];
  var PHONE_PX = 620;
  var picked = ''; /* the figure pressed: 'income' | 'expense' | 'profit' | '' (all) */
  var shut = {}; /* the sections folded away */
  var asked = {}; /* what the last read asked: { view, compared } */

  /** the columns chosen on this device: 'month' | 'quarter' | 'whole' | null (never chosen) */
  function chosen() {
    var saved = typeof root.cbStoreRead === 'function' ? root.cbStoreRead(KEY, null, { where: 'books-pl-months', root: root }) : null;
    return COLUMNS.some(function (item) { return item[0] === saved; }) ? saved : null;
  }

  /** what to show: a phone reads the whole period (or the chart, when chosen); else the person's choice, else month by month */
  function wanted() {
    if (root.CBCompare && root.CBCompare.active()) return 'month'; /* periods side by side are a table */
    if (root.innerWidth < PHONE_PX) return chosen() === 'chart' ? 'chart' : 'whole';
    return chosen() || 'month';
  }

  /** "02 Jan 2027" (titles, paper): the one date helper */
  function longDay(day) {
    return root.shopDay(day, 'full');
  }

  /** a column's heading in a table: "Jul 26", a quarter "Jul – Sep 26" */
  function heading(column, by) {
    var names = root.monthNames('short').map(function (word) { return word.replace(/\b(Sept|June|July)\b/, function (long) { return long.slice(0, 3); }); }), from = String(column.from), to = String(column.to); /* three letters, as the date helper writes a month */
    var last = names[Number(to.slice(5, 7)) - 1] + ' ' + to.slice(2, 4);
    return by === 'quarter' ? names[Number(from.slice(5, 7)) - 1] + ' – ' + last : names[Number(from.slice(5, 7)) - 1] + ' ' + from.slice(2, 4);
  }

  /** the choices of the period row: this year to date · this quarter · last quarter · each month of this year, newest first · last year and each older year the books hold · other dates */
  function periods(today, fyFrom, booksStart) {
    var list = [['ytd:0', root.tx('This year to date')], ['quarter:0', root.tx('This quarter')], ['quarter:-1', root.tx('Last quarter')]];
    var now = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1; /* sum-ok: a count of months, no money */
    var first = Number(fyFrom.slice(0, 4)) * 12 + Number(fyFrom.slice(5, 7)) - 1; /* sum-ok: a count of months, no money */
    for (var index = now; index >= first; index--) {
      list.push(['mtd:' + (index - now), root.monthNames('short')[index % 12] + ' ' + Math.floor(index / 12)]);
    }
    list.push(['year:0', root.tx('Last year')]);
    var month = function (at) { return root.monthNames('short')[at % 12] + ' ' + Math.floor(at / 12); };
    var started = booksStart ? Number(booksStart.slice(0, 4)) * 12 + Number(booksStart.slice(5, 7)) - 1 : first; /* sum-ok: a count of months, no money */
    for (var year = first - 24, back = -1; year + 11 >= started; year -= 12, back--) list.push(['year:' + back, month(year) + ' – ' + month(year + 11)]);
    return list.concat([['custom', root.tx('Other dates')]]);
  }

  /** the value of the period chosen now, as the list writes it */
  function periodValue() {
    var state = root.BK_PL;
    return state.preset === 'custom' ? 'custom' : state.preset + ':' + (state.step || 0);
  }

  /** what to ask: months for the chart and the month table, quarters for theirs; a comparison only with the whole period (or one month, which reads as one) */
  function queryFor(view) {
    var query = root.bkPlQuery();
    delete query.by;
    var by = view === 'whole' ? '' : view === 'quarter' ? 'quarter' : 'month';
    if (by && (view === 'chart' || query.preset !== 'mtd')) query.compare = 'none';
    return { query: query, by: by };
  }

  /** the server refuses months across two financial years: then the same period is read whole */
  async function readReply(view) {
    if (root.CBCompare && root.CBCompare.active()) { /* the compare row's own periods */
      asked = { view: view, compared: false, fell: false };
      return root.api('booksPL', { query: root.bkPlQuery() });
    }
    var plan = queryFor(view);
    asked = { view: view, compared: !plan.by || (view !== 'chart' && plan.query.preset === 'mtd') };
    if (!plan.by) return root.api('booksPL', { query: plan.query });
    try {
      return await root.api('booksPL', { query: Object.assign({ by: plan.by }, plan.query) });
    } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('pl-months:by', failure); /* shown below: the whole period, or the refusal of that read */
      asked.compared = true;
      return root.api('booksPL', { query: Object.assign({}, plan.query, { compare: root.BK_PL.compare }) });
    }
  }

  /** the row's menus, in order; one more may stand after the period (cash or accrual, later) */
  function menus(view) {
    var translate = root.tx;
    var words = function (list) { return list.map(function (item) { return [item[0], translate(item[1])]; }); };
    var value = periodValue(), list = periods(root.bkToday(), root.bkFyFrom(), root.bkBooksStart());
    if (!list.some(function (item) { return item[0] === value; })) list.push([value, translate('Other dates')]);
    var row = [{ key: 'period', label: translate('Period'), value: value, options: list, testid: 'pl_pick', plain: true, bare: true },
      { key: 'view', label: translate('View'), value: view, options: words(COLUMNS), testid: 'plm-by', plain: true }];
    if (view === 'chart') row.push({ key: 'type', label: translate('Chart type'), value: chartType(), options: words(TYPES), testid: 'plm-type', plain: true });
    if (view !== 'chart' && asked.compared) row.push({ key: 'compare', label: translate('Compare'), value: root.BK_PL.compare, options: words(COMPARES), testid: 'pl_cmp', plain: true });
    row.push({ key: 'download', label: translate('Download'), value: '', options: [['', translate('Choose')]].concat(words(DOWNLOADS)), testid: 'pl-export', plain: true, bare: true });
    return row;
  }

  /** the row of choices and the large view; with other dates, the two date boxes */
  function choicesHTML(reply, view) {
    var escaped = root.esc, translate = root.tx;
    var largeWords = escaped(translate('Focus') + ': ' + translate('Open this box large'));
    var dates = root.BK_PL.preset === 'custom' ? '<span data-testid="plm-dates">' + root.bkPlDatesHTML(reply, reply.period || {}) + '</span>' : '';
    if (root.CBCompare && reply.count) root.CBCompare.seen('pl', reply.columns);
    return '<span class="plm-row" data-testid="pl-bar">' + root.CBTopRow.html({ testid: 'plm-row', menus: root.CBCompare && root.CBCompare.active() ? menus(view).filter(function (menu) { return menu.key === 'download'; }) : menus(view) }) + dates + (root.CBCompare ? root.CBCompare.rowHTML() : '') +
      '<button data-cbsid="CMP069-B01" type="button" class="btn sm ghost" data-testid="plm-large" title="' + largeWords + '" aria-label="' + largeWords + '" onclick="CBPlMonths.large(this)">⤢</button></span>';
  }

  /** the period in words, the currency every row below is in, and what it is compared against */
  function periodWords(reply) {
    var translate = root.tx, through = (reply.period || {}).through || reply.to;
    var words = longDay(reply.from) + ' ' + translate('to') + ' ' + longDay(through) + ((reply.period || {}).through ? ' · ' + translate('year to date') : '');
    var against = reply.compare && reply.compare.from ? ' · ' + translate('against') + ' ' + longDay(reply.compare.from) + ' ' + translate('to') + ' ' + longDay(reply.compare.to) : '';
    return '<div class="plm-quiet" data-testid="plm-period">' + root.esc(words + (reply.currency ? ' · ' + root.bkAmountsIn(reply.currency) : '') + against) + '</div>';
  }

  /** one of the three figures: a press shows only its part, a second press all of it */
  function tileHTML(key, words, figure, small) {
    var escaped = root.esc, marked = picked === key || (!picked && asked.view === 'chart' && key === 'profit'); /* over a chart the marked figure is the one drawn */
    return '<button type="button" data-cbsid="CMP033-B01" class="plm-tile" data-testid="plm-' + key + '" aria-pressed="' + marked + '" data-key="' + key + '" onclick="CBPlMonths.tile(this.dataset.key)">' +
      '<span>' + escaped(words) + '</span> <b>' + escaped(figure) + '</b><small>' + small + '</small></button>';
  }

  /** what a figure was in the comparison period, when the server sent one */
  function wasWords(reply, minor, row, testid) {
    if (typeof minor !== 'number') return '';
    return ' <span data-testid="' + testid + '">' + root.esc(root.tx('was') + ' ' + root.bkMoney(row ? root.bkProfitShown(minor, row) : minor, reply.currency)) + '</span>';
  }

  /** Income, Expenses and Profit: the server's figures and shares, each with what it was when compared */
  function tilesHTML(reply) {
    var escaped = root.esc, translate = root.tx, prior = reply.compare || {};
    var row = [reply.profit_minor].concat(reply.compare ? prior.profit_minor : []);
    var of = function (bp) { return bp == null ? '' : root.bkSharePct(bp) + ' ' + escaped(translate('of income')); };
    var income = ((reply.by_line || {}).income || []);
    var costs = reply.total_expense_minor === 0 ? escaped(translate('None in this period')) : of(reply.total_expense_share_bp); /* sum-ok: a zero test of the server's total, nothing is added */
    var profit = typeof reply.profit_minor !== 'number' ? '' : tileHTML('profit', root.bkProfitWord(row), root.bkMoney(root.bkProfitShown(reply.profit_minor, row), reply.currency),
      [of(reply.profit_share_bp), escaped(translate('before income tax'))].filter(Boolean).join(', ') + wasWords(reply, prior.profit_minor, row, 'plm-was'));
    return '<div class="plm-tiles">' + tileHTML('income', translate('Income'), root.bkMoney(reply.total_income_minor, reply.currency), escaped(income.length === 1 ? income[0].label : '') + wasWords(reply, prior.total_income_minor, null, 'plm-was-income')) +
      tileHTML('expense', translate('Expenses'), root.bkMoney(reply.total_expense_minor, reply.currency), costs + wasWords(reply, prior.total_expense_minor, null, 'plm-was-expense')) + profit + '</div>'; /* sum-ok: joins words and markup; the figures in them are the server's */
  }

  /** the lines under the table: gross profit when a cost of sales is booked, what is highlighted or why nothing is compared, and what the profit holds */
  function notesHTML(reply, months) {
    var gross = reply.gross_profit && reply.gross_profit.cost_of_sales_minor ? root.bkPlGrossHTML(reply, reply.currency) : '';
    var compared = months ? '' : reply.compare ? root.bkOverNote(reply.over_rule, reply.currency) : asked.compared ? root.bkPlNoCompareNote(reply) : '';
    var basis = reply.has_exchange === false ? '' : '<div class="plm-quiet" data-testid="pl-basis-note">' + root.esc(root.plcBasisWords()) + '</div>'; /* the server says none: nothing to say */
    return gross + compared + basis; /* sum-ok: three pieces of markup joined, no number */
  }

  /** a column's heading here: the running month or quarter says "to date" */
  function headingNow(column, by) {
    var running = column.to >= root.bkToday() && plcIsPart(column); /* a const of cap-books-plcols.js: not on window */
    return heading(column, by) + (running ? ' · ' + root.tx('to date') : '');
  }

  /** how the month table is drawn on this page: its headings, a ledger's name and its total opening the ledger's window */
  function look(reply) {
    var through = (reply.period || {}).through || reply.to;
    var drawn = {
      heading: headingNow,
      name: function (account) { return root.bkDrillLink(account.code, account.name, 'pl', reply.from, through, 'pl', root.tx('Profit and loss'), null, false, account.amount_minor); },
      total: function (account) { return root.plcDrillCell(account.amount_minor, account, { from: reply.from, to: through }, reply.currency, drawn); }
    };
    return drawn;
  }

  /** months or quarters as columns when the reply carries more than one; else the whole period's own table */
  function tableHTML(reply) {
    var currency = reply.currency, comparison = reply.compare;
    if (reply.count && root.CBCompare) {
      var shown = root.CBCompare.trim(reply); /* the empty years before the books are left out, and said once */
      return root.plcTable(shown, shown.columns, currency, root.CBCompare.look(shown, look(reply))) + root.CBCompare.note(shown);
    }
    if (reply.columns && reply.columns.length > 1) return root.plcTable(reply, reply.columns, currency, look(reply));
    return '<div class="bk-scroll"><table class="bk-st" data-testid="pl-table">' + root.bkPlHeadHTML(comparison) + '<tbody>' + root.bkPlTableRows(reply, comparison, currency) + '</tbody></table></div>';
  }

  /** does one row stand under the figure pressed and the folded sections */
  function stands(kind, section, groups, pick, folded) {
    if (kind === 'result') return !pick || pick === 'profit';
    if (pick && pick !== 'profit' && pick !== section) return false;
    if (SECTIONS.indexOf(kind) >= 0 || kind === 'total') return true;
    return !folded[section] && (kind !== 'group' || groups[section] > 1);
  }

  /** which rows stand: a subgroup's name only when its section has more than one, a section only when the figure pressed is its own (or profit, or none), a folded one only its total */
  function rowsShown(kinds, pick, folded) {
    var groups = {}, section = '';
    kinds.forEach(function (kind) {
      if (SECTIONS.indexOf(kind) >= 0) section = kind;
      else if (kind === 'group') groups[section] = (groups[section] || 0) + 1;
    });
    section = '';
    return kinds.map(function (kind) {
      if (SECTIONS.indexOf(kind) >= 0) section = kind;
      return stands(kind, section, groups, pick, folded);
    });
  }

  /** what kind of row this is, read from the table's own classes; a section's row says which section */
  function kindOf(row, sections) {
    if (row.classList.contains('bk-sec')) return SECTIONS[sections.indexOf(row)];
    if (row.classList.contains('bk-grp')) return 'group';
    if (row.classList.contains('bk-profit') || row.querySelector('[data-testid="pl-total-profit"]')) return 'result';
    if (row.classList.contains('bk-tot')) return 'total';
    return 'line';
  }

  /** an amount of the whole period's table opens its ledger as its name does */
  function pressable(row) {
    var name = row.querySelector('td:first-child button.bk-dl'), figure = row.cells[1];
    if (!name || !figure || figure.querySelector('button')) return;
    var link = root.document.createElement('button');
    link.type = 'button';
    link.className = 'bk-dl';
    link.setAttribute('data-cbsid', 'CMP010-B01');
    link.setAttribute('data-testid', 'plm-amount');
    link.textContent = figure.textContent;
    link.onclick = function () { name.click(); };
    figure.textContent = '';
    figure.appendChild(link);
  }

  /** the table as the choices say: sections fold and the figure pressed filters */
  function dress(part) {
    var rows = [].slice.call(part.querySelectorAll('.bk-st tbody tr'));
    var sections = rows.filter(function (row) { return row.classList.contains('bk-sec'); });
    var kinds = rows.map(function (row) { return kindOf(row, sections); });
    rowsShown(kinds, picked, shut).forEach(function (on, at) { rows[at].hidden = !on; });
    sections.forEach(function (row, at) {
      var cell = row.cells[0], key = SECTIONS[at];
      cell.innerHTML = '<button type="button" data-cbsid="CMP033-B01" class="plm-fold" data-testid="plm-fold-' + key + '" aria-expanded="' + !shut[key] + '" data-key="' + key + '" onclick="CBPlMonths.fold(this.dataset.key)">' + (shut[key] ? '▸ ' : '▾ ') + cell.innerHTML + '</button>';
    });
    if (part.querySelector('[data-testid="pl-table"]')) rows.forEach(pressable);
  }

  /** the chart type chosen on this device */
  function chartType() {
    var saved = typeof root.cbStoreRead === 'function' ? root.cbStoreRead(CHART_KEY, null, { where: 'books-pl-months', root: root }) : null;
    return TYPES.some(function (item) { return item[0] === saved; }) ? saved : 'columns';
  }

  /** the figure pressed (profit when none) over the columns, in the form chosen in the row */
  function chartMount(part, reply) {
    var columns = reply.columns;
    if (!columns || !columns.length || !(root.CBDraw && root.CBDraw.seriesMount)) {
      part.innerHTML = tableHTML(reply);
      return dress(part);
    }
    part.innerHTML = '<div class="cb-chart-frame" data-testid="pl-cols-chart"></div>';
    var mount = part.firstChild;
    var chart = root.plcBookChart(reply, columns, reply.currency, mount, SHOWN[picked || 'profit']);
    var points = chart.points(), options = Object.assign({ title: chart.title(), tid: 'pl-cols-chart', aria: root.plcChartAria(), words: root.plcChartWords(), codes: { view: 'CMP040-S01' } }, chart.options, { view: chartType(), headline: false });
    root.CBDraw.seriesMount(mount, points, options);
  }

  /** the ledger's window, loaded with the page so a press on a figure finds it */
  function windowScript() {
    if (root.CBLate) root.CBLate.file('books-ledger-window.js', 'CBLedgerWindow').catch(function (failure) { if (typeof root.cbQuiet === 'function') root.cbQuiet('ledger window file', failure); /* said by the loader; the next paint asks again */ });
  }

  /** the table under the tiles, dressed; a whole period's comparison gets its explanations */
  function paintTable(body, part, reply, months) {
    part.innerHTML = tableHTML(reply);
    if (!months) root.bkPlHideShare(part, reply);
    dress(part);
    if (reply.compare && !months) root.bkExplainPaint(body);
  }

  /** the read reply onto the page */
  function paint(body, reply) {
    var view = asked.view, months = !!(reply.columns && reply.columns.length > 1);
    var host = typeof root.bkTitleMore === 'function' ? root.bkTitleMore() : null;
    var choices = choicesHTML(reply, view);
    if (host) host.innerHTML = choices;
    body.innerHTML = root.bkStmtCss() + '<div class="plm">' + (host ? '' : choices) + tilesHTML(reply) + periodWords(reply) + '<div class="plm-part"></div>' + notesHTML(reply, months || view === 'chart') + '</div>';
    bind((host || body).querySelector('[data-testid="plm-row"]'));
    if (root.CBCompare) root.CBCompare.bind(host || body);
    var part = body.querySelector('.plm-part');
    if (view === 'chart') return chartMount(part, reply);
    paintTable(body, part, reply, months);
  }

  /** the row's presses, bound on the row itself, new at each paint: the boxes around it outlive the tab and would take another page's picks */
  function bind(row) {
    if (row) root.CBTopRow.bind(row, { pick: chose, remove: function () {} });
  }

  /** a choice of the row */
  function chose(key, value) {
    if (key === 'view') return keep(KEY, value);
    if (key === 'type') return keep(CHART_KEY, value);
    if (key === 'compare') return root.bkPlCompare(value);
    if (key === 'download') return download(value);
    if (value === 'custom') return root.bkPlPick('custom');
    var parts = value.split(':');
    root.BK_PL.preset = parts[0];
    root.BK_PL.step = Number(parts[1]);
    root.bkTab('pl');
  }

  /** print, or the figures on screen as a file */
  function download(value) {
    if (value === 'print' || value === 'pdf') return root.print();
    if (value === 'csv') root.bkSaveCsv('profit-and-loss-' + root.bkStmtDay(root.BK.plLast) + '.csv', root.bkPlCsv(root.BK.plLast));
  }

  /** draw the page */
  async function view(body) {
    var shown = wanted();
    windowScript();
    try {
      var reply = root.BK.plLast = await readReply(shown);
      await root.bkTbLineLoaded(); /* the file's writer lives in the trial balance line's file */
      paint(body, reply);
    } catch (failure) {
      body.innerHTML = root.bkRefused(failure, 'Profit and loss');
    }
  }

  /** draw again from the answer already held: a press that only shows or hides */
  function again() {
    paint(root.document.getElementById('bk_body'), root.BK.plLast);
  }

  /** a figure pressed: only its part; pressed again, all */
  function tile(key) {
    picked = picked === key && asked.view !== 'chart' ? '' : key; /* a chart always draws one of the three */
    again();
  }

  /** a section folded or unfolded */
  function fold(key) {
    shut[key] = !shut[key];
    again();
  }

  /** the way out of a filtered or folded table: Escape shows every part again */
  function showAll() {
    picked = '';
    shut = {};
    again();
  }
  var narrowed = function () { return !!(picked || shut.income || shut.expense) && !!root.document.querySelector('[data-testid="pl-bar"]'); };
  if (root.CBSheetKeys) root.CBSheetKeys.exitWhen('plm-narrowed', showAll, narrowed);

  /** a choice kept on the device, and the page read again */
  function keep(key, value) {
    try { root.localStorage.setItem(key, value); } catch (failure) { if (root.cbQuiet) root.cbQuiet('pl-months:keep', failure); /* a shut store: the choice lasts this visit */ }
    root.bkTab('pl');
  }

  /** the page's box in the large window (the shared Focus popup); already large, the press does nothing */
  function large(button) {
    var box = root.document.getElementById('bk_body');
    if (!box || !root.CBFocusPop || box.closest('.fp-body')) return;
    box.setAttribute('data-focus', root.tx('Profit and loss')); /* the popup's title; the floating button is left away here (cap-books-focus.js) */
    root.CBFocusPop.open(box, button);
  }

  root.CBPlMonths = { view: view, tile: tile, fold: fold, large: large };
  if (root.CBPlaces) root.CBPlaces.add('plmonths', function (body) { return view(body); });
  if (typeof module !== 'undefined') module.exports = { view: view, wanted: wanted, heading: heading, longDay: longDay, periods: periods, queryFor: queryFor, menus: menus, tilesHTML: tilesHTML, rowsShown: rowsShown, chose: chose, tile: tile };
})(typeof window !== 'undefined' ? window : globalThis);
