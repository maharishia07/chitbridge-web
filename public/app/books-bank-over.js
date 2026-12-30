/* app/books-bank-over.js — BANK, MONEY IN AND OUT BY PERIOD (requirement 17): for each bank account the balance on the first day, money in, money out and the balance on the last day, period beside period.
 * ID        BKS041
 * OWNS      CBBankOver.open() · CBBankOver.paint(body) · CBBankOver.tableHTML(answer, by, currency)
 * CALLED BY app/books-compare.js, when "Bank, money in and out" is picked in the Report list · app/accounts-page-views.js (the view 'bankmoves', address #bankmoves, the Bank entry marked)
 * FLOW      open() → show('bankmoves') → paint → GET /api/books/trial-balance?moves=bank&by=&count=&asOf= → bank_moves → one section a bank account
 * ⭐ ONE CHOOSER: app/books-compare.js (CBCompare, the profit and loss's own): compare by, how many, ending, change, order, find.
 * ⭐ NO SUM HERE: every figure and change is the server's.
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * OWNER     cb-reports
 * RISK      money
 */
'use strict';
(function (root) {
  var TITLE = 'Bank, money in and out';
  var LINE_WORDS = { opening: 'Balance on the first day', in: 'Money in', out: 'Money out', closing: 'Balance on the last day' };
  var turn = 0; /* a slower earlier answer never paints over a later pick */

  /** one account's four lines, each with its change after every period but the first */
  function accountHTML(account, columns, from, currency) {
    var head = '<tr><td colspan="' + (columns.length * 2) + '" class="muted"><b>' + root.esc(account.name) + '</b></td></tr>'; /* sum-ok: a count of cells, no money */
    return head + account.lines.map(function (line) {
      var costs = line.better === null || line.better === undefined ? null : !line.better;
      var cells = columns.map(function (column, at) {
        var figure = '<td class="num">' + root.bkFig(line.figures_minor[at + from], currency) + '</td>'; /* sum-ok: the column's place, no money */
        if (!at) return figure;
        return figure + root.CBCompare.changeCell(line.change_minor[at + from], line.change_bp[at + from], currency, costs, column.change_why); /* sum-ok: the column's place, no money */
      });
      return '<tr data-testid="bko-' + root.esc(line.key) + '"' + (line.key === 'closing' ? ' style="font-weight:700"' : '') + '><td>' + root.esc(root.tx(LINE_WORDS[line.key])) + '</td>' + root.CBCompare.arrange(cells).join('') + '</tr>';
    }).join('');
  }

  /** a column a period (those wholly before the books left out), a section a bank account */
  function tableHTML(answer, by, currency) {
    var from = root.CBCompare.leading(answer.columns || []);
    var columns = (answer.columns || []).slice(from);
    if (!(answer.accounts || []).length) return '<div class="muted" data-testid="bko-none">' + root.esc(root.tx('No bank account in your books yet.')) + '</div>';
    var heads = columns.map(function (column, at) { return '<th class="num">' + root.esc(root.CBCompare.heading(column, by)) + '</th>' + (at ? root.CBCompare.changeHead() : ''); });
    var body = answer.accounts.map(function (account) { return accountHTML(account, columns, from, currency); }).join('');
    return '<div style="overflow-x:auto"><table class="bktab" style="width:100%;border-collapse:collapse;font-size:var(--fs-1)" data-testid="bko-table"><thead><tr><th>' + root.esc(root.tx('GL account')) + '</th>' + root.CBCompare.arrange(heads).join('') + '</tr></thead><tbody>' + body + '</tbody></table></div>' +
      root.CBCompare.note({ columns: columns, by: by });
  }

  /** reads the periods picked and paints their table */
  async function fill(place) {
    var mine = ++turn;
    if (!root.CBCompare.active('bank')) {
      place.innerHTML = '<div class="muted" data-testid="bko-pick">' + root.esc(root.tx('Pick what to compare by.')) + '</div>';
      return;
    }
    var asked = root.CBCompare.query('bank'),
      query = { moves: 'bank', by: asked.by, count: asked.count, asOf: asked.last || root.bkToday() };
    if (asked.every) query.every = asked.every;
    if (asked.hide) query.hide = asked.hide;
    try {
      var reply = await root.api('booksTB', { query: query });
      if (mine !== turn) return;
      var answer = reply.bank_moves || {};
      place.innerHTML = tableHTML(answer, asked.by, reply.currency);
      root.CBCompare.seen('bank', answer.columns);
      bar(place.parentNode);
    } catch (failure) {
      if (mine === turn) place.innerHTML = root.scrErr(failure, root.tx(TITLE), 'CBBankOver.open()');
    }
  }

  /** the chooser and the table */
  function paint(body) {
    body.innerHTML = '<div data-testid="bko"><div data-bko-bar></div><div data-bko-table></div></div>';
    var box = body.querySelector('[data-testid=bko]');
    bar(box);
    fill(box.querySelector('[data-bko-table]'));
  }

  /** the chooser's row; drawn again once the columns are read, for its "Show" ticks */
  function bar(box) {
    var row = box.querySelector('[data-bko-bar]');
    row.innerHTML = root.CBCompare.barHTML(root.CBCompare.menus('bank'));
    root.CBCompare.bind(row, function (key, value) {
      if (root.CBCompare.choose('bank', key, value)) paint(box.parentNode);
    });
  }

  /** the page under its own address: the title, the menu mark and a reload are the accounts page's, as for every view */
  function open() {
    root.show('bankmoves');
  }

  root.CBBankOver = { open: open, paint: paint, tableHTML: tableHTML };
})(typeof window !== 'undefined' ? window : globalThis);
