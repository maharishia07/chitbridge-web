/* app/place-plmonths.js — PROFIT AND LOSS, the new form (switch word "plmonths", 26 Dec 2026): one title line of choices, one line of results, then the table month by month.
 * ID        BKS005
 * OWNS      CBPlMonths.view(body) (the page) · the columns choice and its memory (device key cb_pl_columns) · the results line · the month words of the page
 * CALLED BY app/books-places.js: fetched with place-plmonths.css only when the word is on, it hands over its painter (CBPlaces.add); off, nothing here is loaded or run
 * FLOW      GET /pl (with by=month unless chosen otherwise) → months: plcTable with its own headings and "% of income" · whole period: the page's own table (bkPlTableRows) · a figure or a name opens the ledger's window
 * ⭐ NO SUM HERE: every figure is the server's reply.
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * OWNER     cb-finance
 * RISK      money
 */
'use strict';
(function (root) {
  var KEY = 'cb_pl_columns';
  var COLUMNS = [['month', 'Month by month'], ['quarter', 'Quarter by quarter'], ['whole', 'Whole period']];
  var PHONE_PX = 620;
  var chartOpen = false;

  /** the columns chosen on this device: 'month' | 'quarter' | 'whole' | null (never chosen) */
  function chosen() {
    var saved = typeof root.cbStoreRead === 'function' ? root.cbStoreRead(KEY, null, { where: 'books-pl-months', root: root }) : null;
    return COLUMNS.some(function (item) { return item[0] === saved; }) ? saved : null;
  }

  /** what to ask for: a phone reads the whole period; else the person's choice, else month by month */
  function wanted() {
    if (root.innerWidth < PHONE_PX) return 'whole';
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

  /** the server refuses months across two financial years: then the same period is read whole */
  async function readReply(by) {
    var query = root.bkPlQuery();
    delete query.by;
    if (by === 'whole') return root.api('booksPL', { query: query });
    try {
      return await root.api('booksPL', { query: Object.assign({ by: by }, query) });
    } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('pl-months:by', failure); /* shown below: the whole period, or the refusal of that read */
      return root.api('booksPL', { query: query });
    }
  }

  /** the choices: period, compare, columns, then Chart, Print and Export; in the title line's box when the page has one, else at the top of the page */
  function choicesHTML(reply, by) {
    var escaped = root.esc, translate = root.tx;
    var period = reply.period || {}, custom = root.BK_PL.preset === 'custom';
    var columns = '<select data-cbsid="CMP041-S01"' + root.bkMountAttribute('CMP041') + ' class="inp" id="plm_by" data-testid="plm-by" aria-label="' + escaped(translate('Show by')) + '" onchange="CBPlMonths.pick(this.value)">' +
      COLUMNS.map(function (item) { return '<option value="' + item[0] + '"' + (item[0] === by ? ' selected' : '') + '>' + escaped(translate(item[1])) + '</option>'; }).join('') + '</select>';
    var chart = by === 'whole' ? '' : '<button data-cbsid="CMP005" type="button" class="btn sm ghost" data-testid="plm-chart" aria-pressed="' + chartOpen + '" onclick="CBPlMonths.chart()">' + escaped(translate('Chart')) + '</button>';
    var largeWords = escaped(translate('Focus') + ': ' + translate('Open this box large'));
    var large = '<button data-cbsid="CMP069-B01" type="button" class="btn sm ghost" data-testid="plm-large" title="' + largeWords + '" aria-label="' + largeWords + '" onclick="CBPlMonths.large(this)">⤢</button>';
    return root.bkPeriodBar({ tid: 'pl', aria: 'Period', opts: root.bkPlPresetOpts(reply), cur: root.BK_PL.preset, pick: 'bkPlPick', step: 'bkPlStep', custom: custom, canNext: period.can_next, dates: custom ? root.bkPlDatesHTML(reply, period) : '',
      extra: root.bkPlCompareHTML() + columns + chart + root.bkStmtToolsHTML('pl') + large, range: '' });
  }

  /** the profit of the comparison period, when the server sent one */
  function beforeWords(reply, row) {
    var compared = reply.compare;
    if (!compared || typeof compared.profit_minor !== 'number') return '';
    return '<span class="plm-quiet" data-testid="plm-was">' + root.esc(root.tx('was')) + ' ' + root.esc(root.bkMoney(root.bkProfitShown(compared.profit_minor, row), reply.currency)) + '</span>';
  }

  /** the period in words, and the currency every row below is in */
  function periodWords(reply) {
    var translate = root.tx, through = (reply.period || {}).through || reply.to;
    var words = longDay(reply.from) + ' ' + translate('to') + ' ' + longDay(through) + ((reply.period || {}).through ? ' · ' + translate('year to date') : '');
    return '<span class="plm-quiet" data-testid="plm-period">' + root.esc(words + (reply.currency ? ' · ' + root.bkAmountsIn(reply.currency) : '')) + '</span>';
  }

  /** income, costs, profit, its share, and the period in words; beside a comparison, what the profit was */
  function resultHTML(reply) {
    var escaped = root.esc, translate = root.tx;
    var part = function (tid, words, minor) { return '<span data-testid="' + tid + '">' + escaped(words) + ' <b>' + escaped(root.bkMoney(minor, reply.currency)) + '</b></span>'; };
    var row = [reply.profit_minor].concat(reply.compare ? reply.compare.profit_minor : []);
    var profit = typeof reply.profit_minor !== 'number' ? '' : part('plm-profit', root.bkProfitWord(row), root.bkProfitShown(reply.profit_minor, row));
    var share = reply.profit_share_bp != null ? '<span class="plm-quiet">' + root.bkSharePct(reply.profit_share_bp) + ' ' + escaped(translate('of income')) + '</span>' : '';
    return '<div class="plm-sum">' + part('plm-income', translate('Income'), reply.total_income_minor) + part('plm-expense', translate('Expenses'), reply.total_expense_minor) + profit + share + beforeWords(reply, row) + periodWords(reply) + '</div>';
  }

  /** the one short line under the table: before tax, and why there is no comparison column */
  function noteHTML(reply, months) {
    var words = root.plcBasisWords();
    if (months && reply.compare) words += ' ' + root.tx('Choose Whole period to see the comparison column by column.');
    return '<div class="plm-quiet" data-testid="pl-basis-note">' + root.esc(words) + '</div>';
  }

  /** months or quarters as columns when the reply carries more than one; else the whole period's own table */
  function tableHTML(reply) {
    var currency = reply.currency, comparison = reply.compare;
    if (reply.columns && reply.columns.length > 1) return root.plcTable(reply, reply.columns, currency, { heading: heading });
    return '<div class="bk-scroll"><table class="bk-st" data-testid="pl-table">' + root.bkPlHeadHTML(comparison) + '<tbody>' + root.bkPlTableRows(reply, comparison, currency) + '</tbody></table></div>' +
      (comparison ? root.bkOverNote(reply.over_rule, currency) : root.bkPlNoCompareNote(reply));
  }

  /** the ledger's window, loaded with the page so a press on a figure finds it */
  function windowScript() {
    if (root.CBLedgerWindow || root.document.getElementById('plm_window')) return;
    var node = root.document.createElement('script');
    node.id = 'plm_window';
    node.src = '/app/books-ledger-window.js?v=' + (typeof CB_BUILD !== 'undefined' ? CB_BUILD : '');
    root.document.head.appendChild(node);
  }

  /** the choices put in the title line's box when the page has one; else the words to stand at the top of the page */
  function placeChoices(reply, months) {
    var host = typeof root.bkTitleMore === 'function' ? root.bkTitleMore() : null;
    var choices = choicesHTML(reply, months ? reply.by : 'whole');
    if (!host) return choices;
    host.innerHTML = choices;
    return '';
  }

  /** the read reply onto the page */
  function paint(body, reply) {
    var months = !!(reply.columns && reply.columns.length > 1);
    var top = placeChoices(reply, months);
    body.innerHTML = root.bkStmtCss() + '<div class="plm">' + top + resultHTML(reply) + root.bkPlGrossHTML(reply, reply.currency) + tableHTML(reply) + noteHTML(reply, months) + '</div>';
    if (months && chartOpen) root.plcChartMount(body.querySelector('.plm'), reply, reply.columns, reply.currency);
    if (reply.compare && !months) root.bkExplainPaint(body);
  }

  /** draw the page */
  async function view(body) {
    var by = wanted();
    windowScript();
    try {
      var reply = root.BK.plLast = await readReply(by);
      await root.bkTbLineLoaded(); /* Print and Export live in the trial balance line's file */
      paint(body, reply);
    } catch (failure) {
      body.innerHTML = root.bkRefused(failure, 'Profit and loss');
    }
  }

  /** the columns chosen, kept on the device */
  function pick(value) {
    try { root.localStorage.setItem(KEY, value); } catch (failure) { if (root.cbQuiet) root.cbQuiet('pl-months:keep', failure); /* a shut store: the choice lasts this visit */ }
    root.bkTab('pl');
  }

  /** the chart of the columns, shown or put away */
  function chart() {
    chartOpen = !chartOpen;
    root.bkTab('pl');
  }

  /** the page's box in the large window (the shared Focus popup); already large, the press does nothing */
  function large(button) {
    var box = root.document.getElementById('bk_body');
    if (!box || !root.CBFocusPop || box.closest('.fp-body')) return;
    box.setAttribute('data-focus', root.tx('Profit and loss')); /* the popup's title; the floating button is left away here (cap-books-focus.js) */
    root.CBFocusPop.open(box, button);
  }

  root.CBPlMonths = { view: view, pick: pick, chart: chart, large: large };
  if (root.CBPlaces) root.CBPlaces.add('plmonths', function (body) { return view(body); });
  if (typeof module !== 'undefined') module.exports = { view: view, wanted: wanted, heading: heading, longDay: longDay, resultHTML: resultHTML, tableHTML: tableHTML };
})(typeof window !== 'undefined' ? window : globalThis);
