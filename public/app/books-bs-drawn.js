/* books-bs-drawn.js — the balance sheet as drawn (29 Dec, ACCEPTED-look-1229): a day beside the month end before it, assets, liabilities
 * and equity large, one list with the change. Compare adds more month ends. The page as it was is one pick away (View > Older view).
 * ID        BKS048
 * OWNER     cb-reports
 * RISK      money (display only: GET /bs's own figures and changes; nothing is added up here)
 * CARD      14-accounting/books
 * OWNS      the drawn balance sheet: what it asks, its columns, its lines
 * CALLED BY books-view-door.js (registered as the page 'bs')
 * FLOW      the day (and CBCompare's periods) → GET /bs?by=month&count → by_month columns → CBDrawn.paint
 */
(function (root) {
  'use strict';
  var SIDES = [['assets', 'Assets', 'total_assets'], ['liabilities', 'Liabilities', 'total_liabilities'], ['equity', 'Equity', 'total_equity']];
  /* the day picked on this page; '' = today */
  var picked = '';

  function comparing() {
    return !!(root.CBCompare && root.CBCompare.on() && root.CBCompare.active('bs'));
  }

  /** compare off: the day beside the month end before it */
  function asked() {
    if (comparing()) return root.CBCompare.query('bs');
    var query = { by: 'month', count: 2 };
    if (picked && picked !== root.bkToday()) query.last = picked;
    return query;
  }

  function dayMenu(day) {
    return { key: 'day', label: root.bkTbDayWords(day), value: day, bare: true, plain: true, testid: 'bsd-day', options: root.bkTbDays(day).map(function (one) { return [one, root.bkTbDayWords(one)]; }) };
  }

  /** "Compare: off" still shows the month end before the day, so the button says that; with one column only, "off" stays */
  function saidShown(page, menu) {
    if (menu.testid !== 'cmp-by' || page.compared || page.months.length < 2) return menu;
    return Object.assign({}, menu, { label: root.tx('Compare') + ': ' + root.tx('month end before') });
  }

  function menus(page, viewMenu) {
    var row = page.compared ? [] : [dayMenu(page.months[page.months.length - 1].as_at)];
    if (root.CBCompare && root.CBCompare.on()) row = row.concat(root.CBCompare.menus('bs').map(function (menu) { return saidShown(page, menu); }));
    return row.concat([viewMenu, root.CBDrawn.downloadMenu()]);
  }

  function pick(key, value) {
    if (key === 'view-door') return root.CBViewDoor.pick('bs', value);
    if (key === 'get') return root.CBDrawn.download('bs', value);
    if (key === 'day') { picked = value; return root.bkTab('bs'); }
    if (root.CBCompare.choose('bs', key, value)) root.bkTab('bs');
  }

  /** the columns' places in the order shown: compare off = newest first, else the order picked */
  function places(page) {
    var held = page.months.map(function (month, at) { return at; });
    return page.compared ? root.CBCompare.arrange(held) : held.reverse();
  }

  function headHTML(page) {
    var num = function (words) { return '<th class="num">' + root.esc(words) + '</th>'; };
    var heads = places(page).map(function (at) {
      return num(root.bkDate(page.months[at].as_at)) + (page.compared && at ? root.CBCompare.changeHead() : '');
    }).join('');
    return '<thead><tr><th>' + root.esc(root.tx('Ledger')) + '</th>' + heads + (page.compared ? '' : num(root.tx('Change'))) + '</tr></thead>';
  }

  /** the server's change from the column before to this one, amount only, signed and coloured by the chooser's own cell words */
  function plainChange(page, line, costs) {
    var newest = page.months.length - 1;
    var minor = newest ? (line.columns_change_minor || [])[newest] : null;
    if (!minor) return '<td class="num"></td>';
    var sign = minor > 0 ? '+' : '-'; /* sum-ok: only the sign of the server's figure */
    var better = (minor > 0) !== costs; /* sum-ok: only the sign says which way */
    return '<td class="num ' + (better ? 'bkd-up' : 'bkd-down') + '">' + sign + root.CBDrawn.figure(Math.abs(minor), page.currency) + '</td>';
  }

  function cells(page, line, costs) {
    var figures = places(page).map(function (at) {
      var cell = '<td class="num">' + root.CBDrawn.figure((line.minor || [])[at], page.currency) + '</td>';
      if (!page.compared || !at) return cell;
      return cell + root.CBCompare.changeCell((line.columns_change_minor || [])[at], (line.columns_change_bp || [])[at], page.currency, costs, undefined, '', (line.minor || [])[at], true);
    }).join('');
    return figures + (page.compared ? '' : plainChange(page, line, costs));
  }

  function nameHTML(page, row) {
    var newest = page.months[page.months.length - 1];
    if (row.role === 'profit_to_date') return root.esc(String(row.name).replace(/^Profit(?= for )/, root.bkProfitWord((row.minor || []).filter(function (minor) { return minor !== null; }))));
    if (!row.code) return root.esc(row.name);
    return root.bkDrillLink(row.code, row.name, 'bs-ledger-' + row.code, page.fyFrom, newest.as_at, 'bs', root.tx('Balance sheet'), null, false);
  }

  function sideHTML(page, side) {
    var rows = page.rows.filter(function (row) { return row.side === side[0]; });
    var span = 2 + page.months.length * 2;
    var total = page.totals[side[2]] || {};
    var lines = rows.map(function (row) {
      return '<tr><td><span class="bk-ind">' + nameHTML(page, row) + '</span></td>' + cells(page, row, side[0] === 'liabilities') + '</tr>';
    }).join('');
    var head = '<tr class="bk-sec"><td colspan="' + span + '">' + root.esc(root.tx(side[1])) + '</td></tr>';
    /* a side with no ledger is one line: that there is nothing, and its total */
    var label = lines ? root.tx('Total') : root.tx('Nothing');
    return head + lines + '<tr class="bk-tot" data-testid="bs-total-' + side[0] + '"><td>' + root.esc(label) + '</td>' + cells(page, total, side[0] === 'liabilities') + '</tr>';
  }

  /** "A$x less than 30 Nov 2026", from the server's own change of equity */
  function movedWords(page) {
    var newest = page.months.length - 1;
    var minor = newest ? ((page.totals.total_equity || {}).columns_change_minor || [])[newest] : null;
    if (!minor) return '';
    var than = minor < 0 ? 'less than' : 'more than'; /* sum-ok: only the sign picks the word */
    return root.tx('equity') + ', ' + root.bkMoney(Math.abs(minor), page.currency) + ' ' + root.tx(than) + ' ' + root.bkDate(page.months[newest - 1].as_at);
  }

  function figuresHTML(page) {
    var newest = page.months.length - 1;
    var figureOf = function (name) { return root.bkMoney(((page.totals[name] || {}).minor || [])[newest], page.currency); };
    var good = page.balanced;
    return root.CBDrawn.figures([
      { key: 'assets', words: root.tx('assets'), shown: figureOf('total_assets') },
      { key: 'liabilities', words: root.tx('liabilities'), shown: figureOf('total_liabilities') },
      { key: 'equity', words: movedWords(page) || root.tx('equity'), shown: figureOf('total_equity') },
      { key: 'balanced', words: root.tx('assets = liabilities + equity'), shown: root.tx(good ? '✓ balances' : '⚠ does not balance') }
    ]); /* no date under the figures: the column's heading says it */
  }

  /** the columns of the reply, without the months that stand wholly before the books */
  function shaped(reply, compared) {
    var series = reply.by_month;
    var from = root.CBCompare.leading(series.months);
    var cutLine = function (line) {
      var out = Object.assign({}, line);
      ['minor', 'columns_change_minor', 'columns_change_bp'].forEach(function (name) { if (out[name]) out[name] = out[name].slice(from); });
      return out;
    };
    var totals = {};
    Object.keys(series.totals || {}).forEach(function (name) { totals[name] = cutLine(series.totals[name]); });
    return { compared: compared, currency: reply.currency, balanced: !!reply.balanced && reply.net_assets_ok !== false, fyFrom: reply.fy_from || root.bkFyFrom(),
      months: series.months.slice(from), rows: (series.rows || []).map(cutLine), totals: totals };
  }

  function draw(body, page, viewMenu) {
    root.CBDrawn.paint(body, {
      testid: 'bsd', title: root.tx('Balance sheet'), menus: menus(page, viewMenu), pick: pick, figures: figuresHTML(page),
      table: headHTML(page) + '<tbody>' + SIDES.map(function (side) { return sideHTML(page, side); }).join('') +
        '<tr class="bk-tot"><td>' + root.esc(root.tx('Total liabilities and equity')) + '</td>' + cells(page, page.totals.total_liab_equity || {}, false) + '</tr></tbody>'
    });
  }

  async function paint(body, viewMenu) {
    try {
      var compared = comparing();
      var reply = await root.api('booksBS', { query: asked() });
      await root.bkTbLineLoaded(); /* the CSV lives in the trial balance line's file */
      if (root.BK.tab !== 'bs') return;
      root.BK.bsLast = reply;
      var page = reply.by_month && reply.by_month.months.length ? shaped(reply, compared) : null;
      if (!page || !page.months.length) { body.innerHTML = root.bkStmtCss() + '<p class="muted">' + root.esc(root.tx('Nothing in these dates')) + '</p>'; return; }
      if (compared) root.CBCompare.seen('bs', reply.by_month.months.map(function (month) { return { words: root.bkDate(month.as_at), before_books: month.before_books }; }));
      draw(body, page, viewMenu);
    } catch (failure) {
      body.innerHTML = root.bkRefused(failure, 'Balance sheet');
    }
  }

  root.CBViewDoor.register('bs', paint);
})(typeof window !== 'undefined' ? window : globalThis);
