/* app/books-bs-chart.js — BALANCE SHEET one-row page: its chart ("In groups", one account or total large, "One column") and its file (CSV), moved out of books-bs-page.js unchanged
 * ID        BKS037
 * OWNS      CBBsChart(page's parts) → { chartMount, groupsHTML, columnSVG, advanceWords, csvText, download }
 * CALLED BY books-bs-page.js, once, when it loads; accounts.html loads this file before it
 * FLOW      the page's parts in (CBBsChart) --> drawn or filed when the page asks: chartMount (groups, one account, one column) and download (CSV, print)
 * ⭐ NO SUM HERE: every figure is the server's (the heights of the drawing are pixels).
 * CARD      14-accounting/books
 * OWNER     cb-accounting
 * RISK      money
 */
'use strict';
(function (root) {
  /* what the page hands over, set once by CBBsChart before anything is drawn */
  var page, monthName, figureWords, movedSince, verdict, rowKey, typeNow, viewNow;
  var SIDES, SIDE_WORDS, TOTALS, TILE_TOTAL;

  /* ---- the chart ---- */

  /** one ledger or total as the points of its line */
  function points(entry) {
    var series = page.series;
    return series.months.map(function (month, at) {
      return { key: month.month, label: monthName(month.month).slice(0, 3), title: monthName(month.month, true), value: month.before_books ? null : (entry.minor || [])[at], reason: month.before_books ? 'before' : null };
    });
  }
  /** what every drawing of a series is told */
  function seriesOptions(tid, aria, more) {
    var currency = page.series.currency;
    return Object.assign({ tid: tid, aria: aria, currency: currency, fmt: function (minor) { return root.bkMoney(minor, currency); }, valueLabels: 'ends' }, more);
  }
  /** one part of a group: its name, its latest figure, its line with side and bottom lines; a press opens it large */
  function partHTML(key, title, entry, big) {
    var last = (entry.minor || [])[(entry.minor || []).length - 1];
    return '<button type="button" data-cbsid="CMP033-B01" class="bsp-part' + (big ? ' bsp-total' : '') + '" data-testid="bsp-part-' + key + '" data-key="' + key + '" onclick="CBBsPage.show(this.dataset.key)"><span class="bsp-name">' + root.esc(title) + '</span> <b>' +
      (last == null ? root.esc(root.tx('could not be read')) : root.esc(root.bkMoney(last, page.series.currency))) + '</b><small>' + movedSince(entry.change_first_minor) + '</small>' +
      root.CBDraw.series('line', points(entry), seriesOptions('bsp-mini-' + key.replace(/[^\w-]/g, '-'), title, { fitWidth: 360, plot: big ? 110 : 60 })) + '</button>';
  }
  /** the two ledgers of a side that moved the most since the first month (compared, never added) */
  function movers(side) {
    return (page.series.rows || []).filter(function (row) { return row.side === side; }).map(function (row, at) { return { row: row, at: at }; })
      .sort(function (one, two) { return Math.abs(Number(two.row.change_first_minor || 0)) - Math.abs(Number(one.row.change_first_minor || 0)) || one.at - two.at; })
      .map(function (item) { return item.row; });
  }
  /** "Assets = liabilities + equity" with the latest amounts; no "=" unless every month was read and agrees */
  function equationWords() {
    var series = page.series, at = series.months.length - 1;
    var say = function (side) { return root.tx(SIDE_WORDS[side]) + ' ' + figureWords((series.totals[TOTALS[side]].minor || [])[at], series.months[at]); };
    return verdict('chart') === 'ok' ? say('assets') + ' = ' + say('liabilities') + ' + ' + say('equity') : SIDES.map(say).join(' · ');
  }
  /** the "In groups" view: each side with its total and the two ledgers that moved most */
  function groupsHTML() {
    return '<p class="bsp-equation" data-testid="bsp-equation">' + equationWords() + '</p><div class="bsp-groups">' + SIDES.map(function (side) {
      var rows = movers(side);
      return '<section class="bsp-group" data-testid="bsp-group-' + side + '">' + partHTML(side, root.tx('Total') + ' ' + root.tx(SIDE_WORDS[side]).toLowerCase(), page.series.totals[TOTALS[side]], true) +
        rows.slice(0, 2).map(function (row) { return partHTML(rowKey(row), row.name, row); }).join('') +
        (rows.length > 2 ? '<button type="button" data-cbsid="CMP033-B01" class="btn sm ghost" data-testid="bsp-all-' + side + '" onclick="CBBsPage.all()">' + root.esc(root.tx('All accounts')) + '</button>' : '') + '</section>';
    }).join('') + '</div>';
  }
  /** one column a month: net assets and what it owes, their whole length what the business owns; side by side where net assets are below nil */
  function columnSVG(series) {
    page.series = series;
    var owes = series.totals.total_liabilities.minor, netAssets = series.totals.net_assets.minor, owns = series.totals.total_assets.minor;
    var stacked = netAssets.every(function (minor) { return !(minor < 0); });
    var drawn = (stacked ? owns : owes.concat(netAssets)).map(function (minor) { return minor == null ? 0 : minor; });
    var currency = series.currency;
    var axis = root.CBDraw.axis.frame(drawn, { currency: currency, fmt: function (minor) { return root.bkMoney(minor, currency); } }, true);
    if (!axis) return '';
    axis.gutter += 12; /* the side amounts are written a little wider than the gutter counts: without this the first digit is cut */
    var width = 720, height = 300, left = axis.gutter, foot = 250, top = 30, slot = (width - left - 8) / series.months.length; /* sum-ok: pixels */
    var y = function (minor) { return foot - (minor - axis.low) * (foot - top) / (axis.high - axis.low); }; /* sum-ok: a figure's height on screen */
    var box = function (x, from, to, wide, cls) { return '<rect x="' + x.toFixed(1) + '" y="' + Math.min(y(from), y(to)).toFixed(1) + '" width="' + wide.toFixed(1) + '" height="' + Math.abs(y(from) - y(to)).toFixed(1) + '" class="' + cls + '"/>'; }; /* sum-ok: pixels */
    var bars = series.months.map(function (month, at) {
      var x = left + slot * at + slot * 0.2, wide = Math.min(slot * 0.6, 56); /* sum-ok: pixels */
      var label = '<text x="' + (x + wide / 2) + '" y="' + (foot + 16) + '" text-anchor="middle" class="bsp-axis">' + root.esc(monthName(month.month).slice(0, 3)) + '</text>';
      if (month.before_books || owes[at] == null || netAssets[at] == null) return label;
      var title = '<title>' + root.esc(monthName(month.month, true) + ': ' + root.tx('Net assets') + ' ' + root.bkMoney(netAssets[at], currency) + ', ' + root.tx('What it owes') + ' ' + root.bkMoney(owes[at], currency)) + '</title>';
      var columns = stacked ? box(x, 0, netAssets[at], wide, 'bsp-net') + box(x, netAssets[at], owns[at], wide, 'bsp-owes') : box(x, 0, netAssets[at], wide / 2, 'bsp-net') + box(x + wide / 2, 0, owes[at], wide / 2, 'bsp-owes');
      return '<g>' + title + columns + '</g>' + label;
    }).join('');
    var key = '<rect x="' + left + '" y="' + (height - 16) + '" width="10" height="10" class="bsp-net"/><text x="' + (left + 14) + '" y="' + (height - 7) + '" class="bsp-axis">' + root.esc(root.tx('Net assets')) + '</text>' +
      '<rect x="' + (left + 140) + '" y="' + (height - 16) + '" width="10" height="10" class="bsp-owes"/><text x="' + (left + 154) + '" y="' + (height - 7) + '" class="bsp-axis">' + root.esc(root.tx('What it owes')) + '</text>';
    return '<svg class="cb-chart-frame" data-testid="bsp-column" data-stacked="' + stacked + '" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + root.esc(root.tx('One column')) + '">' +
      root.CBDraw.axis.grid(axis, y, width - 8) + bars + key + '</svg>';
  }
  /** the advances of customers stand under liabilities: said beside the Customers ledger, with the server's amount */
  function advanceWords(row) {
    if (row.side !== 'assets') return '';
    var rows = page.series.rows || [];
    var customers = row.role === 'debtors' || row.role === 'trade_debtors'; /* by the server's role, never a ledger code: codes differ by country */
    var advance = customers && rows.filter(function (other) { return other.side === 'liabilities' && other.role === 'customer_advance'; })[0];
    var last = advance && advance.minor[advance.minor.length - 1];
    return last ? '<p class="plm-quiet" data-testid="bsp-advances">' + root.esc(root.tx('Advances of {amount} stand under liabilities').replace('{amount}', root.bkMoney(last, page.series.currency))) + '</p>' : '';
  }
  /** what one choice of "Shown" draws large: its title and its monthly figures */
  function chosenEntry(key) {
    if (TOTALS[key]) return { title: root.tx(TILE_TOTAL[key][0]), entry: page.series.totals[TILE_TOTAL[key][1]] };
    var row = (page.series.rows || []).filter(function (one) { return rowKey(one) === key; })[0];
    return row ? { title: row.name, entry: row, row: row } : null;
  }
  /** draws into the page what "Shown" asks for */
  function chartMount(part) {
    if (page.shown === 'groups') { part.innerHTML = groupsHTML(); return; }
    var close = '<button type="button" data-cbsid="CMP033-B01" class="btn sm" data-testid="bsp-close" onclick="CBBsPage.show(\'groups\')">' + root.esc(root.tx('Close')) + ' ×</button>';
    var found = page.shown === 'column' ? null : chosenEntry(page.shown);
    if (!found && page.shown !== 'column') { page.shown = 'groups'; part.innerHTML = groupsHTML(); return; } /* a ledger the new months do not hold */
    if (!found){ part.innerHTML = close + columnSVG(page.series); return; }
    part.innerHTML = close + '<strong class="cb-cv-title" data-testid="bsp-title">' + root.esc(found.title) + '</strong>' + (found.row ? advanceWords(found.row) : '') + '<div class="cb-chart-frame" data-testid="bsp-one"></div>';
    var options = seriesOptions('bsp-one', found.title, { view: typeNow(), headline: false, words: root.plcChartWords ? root.plcChartWords() : undefined, valueLabels: 'ends', title: '' });
    root.CBDraw.seriesMount(part.querySelector('[data-testid=bsp-one]'), points(found.entry), options);
  }

  /* ---- the file ---- */

  /** the months side by side as rows of cells */
  function seriesCsvLines(series, money) {
    var held = function (entry) { return series.months.map(function (month, at) { return month.before_books ? '' : money((entry.minor || [])[at]); }).concat(money(entry.change_first_minor)); };
    var lines = [['code', 'ledger'].concat(series.months.map(function (month) { return month.as_at; }), 'change since first month')];
    SIDES.filter(function (side) { return !page.picked || page.picked === side; }).forEach(function (side) {
      series.rows.filter(function (row) { return row.side === side; }).forEach(function (row) { lines.push([row.code, row.name].concat(held(row))); });
      lines.push(['', 'Total ' + side].concat(held(series.totals[TOTALS[side]])));
    });
    if (!page.picked) lines.push(['', 'Total liabilities and equity'].concat(held(series.totals.total_liab_equity)));
    return lines;
  }
  /** one day, with the column beside when it holds figures, as rows of cells */
  function dayCsvLines(reply, money) {
    var beside = root.cbBsForm.besideNow(), earlier = (reply.compare || {})[beside];
    if (!earlier || earlier.before_books) earlier = null;
    var lines = [['code', 'ledger', root.bkBsShownDay(reply)].concat(earlier ? [earlier.as_at, 'change', 'change %'] : [])];
    var lead = beside === 'year' ? '' : 'month_';
    SIDES.filter(function (side) { return !page.picked || page.picked === side; }).forEach(function (side) {
      (reply[side] || []).forEach(function (line) {
        var was = beside === 'year' ? line.prior_year_minor : line.prior_month_minor;
        lines.push([line.code, line.name, money(line.amount_minor)].concat(earlier ? [money(was), money(line[lead + 'change_minor']), root.bkCsvPct(line[lead + 'change_bp'])] : []));
      });
      var name = 'total_' + side;
      lines.push(['', 'Total ' + side, money(reply[name + '_minor'])].concat(earlier ? [money(earlier[name + '_minor']), money(earlier[name + '_change_minor']), root.bkCsvPct(earlier[name + '_change_bp'])] : []));
    });
    if (!page.picked) lines.push(['', 'Total liabilities and equity', money(reply.total_liab_equity_minor)].concat(earlier ? [money(earlier.total_liab_equity_minor), money(earlier.total_liab_equity_change_minor), root.bkCsvPct(earlier.total_liab_equity_change_bp)] : []));
    return lines;
  }
  /** the CSV of what is on screen: one day with the column beside, or the months */
  function csvText() {
    var view = viewNow(), series = view === 'day' ? null : page.series, reply = page.reply;
    var currency = series ? series.currency : reply.currency;
    var csvFigure = function (minor) { return minor == null ? '' : root.bkTbCsvMoney(minor, currency); };
    var lines = series ? seriesCsvLines(series, csvFigure) : dayCsvLines(reply, csvFigure);
    return lines.map(function (row) { return row.map(root.bkCsvCell).join(','); }).join('\r\n') + '\r\n';
  }
  /** print, PDF or the CSV file, as picked */
  function download(value) {
    if (value === 'print' || value === 'pdf') return root.print();
    if (value !== 'csv') return;
    var series = viewNow() === 'day' ? null : page.series;
    var day = series ? series.months[0].as_at + '-to-' + series.months[series.months.length - 1].as_at : root.bkBsShownDay(page.reply);
    root.bkSaveCsv('balance-sheet-' + day + '.csv', csvText());
  }

  /** keeps the page's parts and hands back what the page draws and files */
  root.CBBsChart = function (parts) {
    page = parts.page;
    monthName = parts.monthName;
    figureWords = parts.figureWords;
    movedSince = parts.movedSince;
    verdict = parts.verdict;
    rowKey = parts.rowKey;
    typeNow = parts.typeNow;
    viewNow = parts.viewNow;
    SIDES = parts.SIDES;
    SIDE_WORDS = parts.SIDE_WORDS;
    TOTALS = parts.TOTALS;
    TILE_TOTAL = parts.TILE_TOTAL;
    return { chartMount: chartMount, groupsHTML: groupsHTML, columnSVG: columnSVG, advanceWords: advanceWords, csvText: csvText, download: download };
  };
})(typeof window !== 'undefined' ? window : globalThis);
