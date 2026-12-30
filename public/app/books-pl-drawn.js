/* books-pl-drawn.js — the profit and loss as drawn (29 Dec, ACCEPTED-pl-simple-1229): Compare and Download, three large figures, one list.
 * The page as it was is one pick away (View > Older view, books-view-door.js).
 * ID        BKS047
 * OWNER     cb-reports
 * RISK      money (display only: GET /pl's own figures; nothing is added up here)
 * CARD      14-accounting/books
 * OWNS      the drawn profit and loss: what it asks, its columns, its lines
 * CALLED BY books-view-door.js (registered as the page 'pl')
 * FLOW      CBCompare.query, or the year up to the day picked (the trial balance's own day list, bkTbDays) → GET /pl → CBCompare.trim → columns → CBDrawn.paint
 */
(function (root) {
  'use strict';

  /* the day picked on this page; '' = today */
  var picked = '';

  function dayPicked() {
    return picked && picked !== root.bkToday() ? picked : '';
  }

  /** uncompared: this year to date, or the year the picked day lies in, up to that day */
  function asked() {
    var day = dayPicked();
    if (!day) return { preset: 'ytd', step: 0, compare: 'none' };
    var year = root.bkFyStartYear(new Date(day + 'T00:00:00'));
    return { preset: 'custom', from: year + '-' + String(root.bkYearStart()).padStart(2, '0') + '-01', to: day, compare: 'none' };
  }

  function comparing() {
    return !!(root.CBCompare && root.CBCompare.on() && root.CBCompare.active('pl'));
  }

  /** the reply as columns and lines of one shape, with the compare on or off (off = one column, this year to date) */
  function shaped(reply, compared) {
    var groups = reply.by_line || {};
    var accounts = function (side) { return [].concat.apply([], (groups[side] || []).map(function (line) { return line.accounts || []; })); };
    if (compared) return { columns: reply.columns || [], income: accounts('income'), expense: accounts('expense') };
    var one = function (account) { return Object.assign({ columns_minor: [account.amount_minor] }, account); };
    var whole = Object.assign({ from: reply.from, to: reply.to, partial: !dayPicked() }, { income_minor: reply.total_income_minor, expense_minor: reply.total_expense_minor, profit_minor: reply.profit_minor });
    return { columns: [whole], income: accounts('income').map(one), expense: accounts('expense').map(one) };
  }

  /** ledgers stand in number order */
  function byNumber(accounts) {
    return accounts.slice().sort(function (first, second) { return String(first.code || '').localeCompare(String(second.code || ''), undefined, { numeric: true }); });
  }

  function columnWords(column, by) {
    if (by) return root.CBCompare.heading(Object.assign({}, column, { partial: false }), by);
    return dayPicked() ? root.txf('{from} to {to}', { from: root.bkDate(column.from), to: root.bkDate(column.to) }) : root.tx('This year to date');
  }

  /** a change stands only against a period on screen, and never on the period still running */
  function changed(page, at) {
    return page.compared && at > 0 && !page.columns[at].partial;
  }

  /** the columns in the order picked, each with its change beside it */
  function ordered(page, cell) {
    var list = page.columns.map(function (column, at) { return cell(column, at); });
    return (page.compared ? root.CBCompare.arrange(list) : list).join('');
  }

  function headHTML(page) {
    return '<thead><tr><th>' + root.esc(root.tx('Ledger')) + '</th>' + ordered(page, function (column, at) {
      var words = columnWords(column, page.by) + (page.compared && column.partial ? ' · ' + root.tx('to date') : '');
      return '<th class="num">' + root.esc(words) + '</th>' + (changed(page, at) ? root.CBCompare.changeHead() : '');
    }) + '</tr></thead>';
  }

  /** line = { columns_minor, columns_change_minor, columns_change_bp }; costs: more is worse */
  function cells(page, line, costs) {
    return ordered(page, function (column, at) {
      var minor = (line.columns_minor || [])[at];
      var change = changed(page, at) ? root.CBCompare.changeCell((line.columns_change_minor || [])[at], (line.columns_change_bp || [])[at], page.currency, costs, column.change_why, '', minor, true) : '';
      return '<td class="num">' + (minor ? root.CBDrawn.figure(minor, page.currency) : '–') + '</td>' + change;
    });
  }

  function ledgerRow(page, account, costs) {
    var first = page.columns[0], last = page.columns[page.columns.length - 1];
    var name = account.code ? root.bkDrillLink(account.code, account.name, 'pl-ledger-' + account.code, first.from, last.to, 'pl') : root.esc(account.name);
    return '<tr><td><span class="bk-ind">' + name + '</span></td>' + cells(page, account, costs) + '</tr>';
  }

  /** a total's line, from the columns' own totals */
  function totals(page, side) {
    var take = function (name) { return page.columns.map(function (column) { return column[name]; }); };
    return { columns_minor: take(side + '_minor'), columns_change_minor: take(side + '_change_minor'), columns_change_bp: take(side + '_change_bp') };
  }

  function sectionHTML(page, side, title, total) {
    var costs = side === 'expense';
    var span = 1 + page.columns.length * 2; /* sum-ok: a count of cells */
    return '<tr class="bk-sec"><td colspan="' + span + '">' + root.esc(root.tx(title)) + '</td></tr>' +
      byNumber(page[side]).map(function (account) { return ledgerRow(page, account, costs); }).join('') +
      '<tr class="bk-tot" data-testid="pl-total-' + side + '"><td>' + root.esc(root.tx(total)) + '</td>' + cells(page, totals(page, side), costs) + '</tr>';
  }

  function figuresHTML(page) {
    var last = page.columns[page.columns.length - 1];
    var row = [last.profit_minor];
    var shownOf = function (minor) { return root.bkMoney(minor, page.currency); };
    var tone = !last.profit_minor ? '' : last.profit_minor < 0 ? 'loss' : 'profit'; /* sum-ok: only the sign of the server's figure picks the mark */
    var when = columnWords(last, page.by) + (last.partial ? ', ' + root.tx('up to today') : '');
    return root.CBDrawn.figures([
      { key: 'income', words: root.tx('Income'), shown: shownOf(last.income_minor) },
      { key: 'expense', words: root.tx('Expenses'), shown: shownOf(last.expense_minor) },
      { key: 'profit', words: root.bkProfitWord(row), shown: shownOf(root.bkProfitShown(last.profit_minor, row)), tone: tone }
    ], when);
  }

  /** the same day list as the trial balance and the balance sheet, then the compare choices */
  function dayMenu() {
    var day = picked || root.bkToday();
    return { key: 'day', label: root.bkTbDayWords(day), value: day, bare: true, plain: true, testid: 'pld-day', options: root.bkTbDays(day).map(function (one) { return [one, root.bkTbDayWords(one)]; }) };
  }

  function menus(page, viewMenu) {
    var row = page.compared ? [] : [dayMenu()];
    if (root.CBCompare && root.CBCompare.on()) row = row.concat(root.CBCompare.menus('pl'));
    return row.concat([viewMenu, root.CBDrawn.downloadMenu()]);
  }

  function pick(key, value) {
    if (key === 'view-door') return root.CBViewDoor.pick('pl', value);
    if (key === 'get') return root.CBDrawn.download('pl', value);
    if (key === 'day') { picked = value; return root.bkTab('pl'); }
    if (root.CBCompare.choose('pl', key, value)) root.bkTab('pl');
  }

  function draw(body, reply, compared, viewMenu) {
    var page = Object.assign({ compared: compared, by: compared ? reply.by : '', currency: reply.currency }, shaped(reply, compared));
    if (!page.columns.length) { body.innerHTML = root.bkStmtCss() + '<p class="muted">' + root.esc(root.tx('Nothing in these dates')) + '</p>'; return; }
    var total = totals(page, 'profit');
    var words = root.bkProfitWord(total.columns_minor);
    root.CBDrawn.paint(body, {
      testid: 'pld', area: 'cost', title: root.tx('Profit and loss'), menus: menus(page, viewMenu), pick: pick, figures: figuresHTML(page),
      table: headHTML(page) + '<tbody>' + sectionHTML(page, 'income', 'Income', 'Total income') + sectionHTML(page, 'expense', 'Expenses', 'Total expenses') +
        '<tr class="bk-tot' + (total.columns_minor[total.columns_minor.length - 1] < 0 ? ' bkd-lossrow' : '') /* sum-ok: a sign test: is it a loss */ + '" data-testid="pl-total-profit"><td>' + root.esc(words) + '</td>' + cells(page, total, false) + '</tr></tbody>',
      after: compared ? root.CBCompare.note(reply, { plain: true }) : ''
    });
  }

  async function paint(body, viewMenu) {
    try {
      var compared = comparing();
      await root.bkTbLineLoaded(); /* the CSV and the day list live in the trial balance line's file */
      var reply = await root.api('booksPL', { query: compared ? root.CBCompare.query('pl') : asked() });
      if (root.BK.tab !== 'pl') return;
      root.BK.plLast = reply;
      if (compared) root.CBCompare.seenPl(reply);
      draw(body, compared ? root.CBCompare.trim(reply) : reply, compared, viewMenu);
    } catch (failure) {
      body.innerHTML = root.bkRefused(failure, 'Profit and loss');
    }
  }

  root.CBViewDoor.register('pl', paint);
})(typeof window !== 'undefined' ? window : globalThis);
