/* app/books-bs-page.js — BALANCE SHEET, the one-row page (the drawing the owner accepted 27 Dec 06:05), drawn over the form of books-bs-form.js when bookForm('bs') is on
 * ID        BKS037
 * OWNS      the one row (day or months · Balances · Compare · View · Download · large) · the three figures as filters and the folding sections · Month by month · the chart "In groups" and its large view · the CSV of what is on screen
 * CALLED BY accounts.html after books-bs-form.js, whose paint() hands over the page and the reply
 * FLOW      one day: the reply bkBS already read · months and chart: ONE read GET /bs?by=month&from&to (ACC-475) → by_month: months, totals, rows: minor per month and change since the first month
 *           an answer with no `months` (an older server) keeps today's month chart under the sheet
 * ⭐ NO SUM HERE: every figure is the server's. A figure not known is said so, never written as nil; "Balances" only when every month shown was read and agrees.
 * CARD      14-accounting/books
 * OWNER     cb-accounting
 * RISK      money
 */
'use strict';
(function (root) {
  var VIEWS = [['day', 'One day'], ['months', 'Month by month'], ['chart', 'Chart']];
  var TYPES = [['line', 'Line'], ['columns', 'Columns'], ['bars', 'Bars']];
  var COMPARES = [['month', 'A month ago'], ['year', 'A year ago'], ['none', 'No comparison']];
  var DOWNLOADS = [['print', 'Print'], ['pdf', 'Print or save as PDF'], ['csv', 'CSV file (Excel opens it)']];
  var SIDES = ['assets', 'liabilities', 'equity'];
  var SIDE_WORDS = { assets: 'Assets', liabilities: 'Liabilities', equity: 'Equity' };
  var TOTALS = { assets: 'total_assets', liabilities: 'total_liabilities', equity: 'total_equity' };
  var TILE_SIDE = { 'bs-owns': 'assets', 'bs-owes': 'liabilities', 'bsf-net': 'equity' };
  var TILE_TOTAL = { assets: ['What the business owns', 'total_assets'], liabilities: ['What it owes', 'total_liabilities'], equity: ['Net assets', 'net_assets'] };
  var page = { body: null, reply: null, series: null, asked: '', period: 'fy:0', shown: 'groups', picked: '', shut: {}, token: 0, older: false, byDate: false };

  function remembered(key, fallback) {
    var saved = typeof root.cbStoreRead === 'function' ? root.cbStoreRead(key, null, { where: 'books-bs-page', root: root }) : null;
    return saved || fallback;
  }
  function keep(key, value) {
    try { root.localStorage.setItem(key, value); } catch (failure) { if (root.cbQuiet) root.cbQuiet('bs-page:keep', failure); /* a shut store: the choice lasts this visit */ }
  }
  var viewNow = function () { var value = remembered('cb_bs_view', 'day'); return VIEWS.some(function (item) { return item[0] === value; }) ? value : 'day'; };
  var typeNow = function () { var value = remembered('cb_bs_chart', 'line'); return TYPES.some(function (item) { return item[0] === value; }) ? value : 'line'; };
  var words = function (list) { return list.map(function (item) { return [item[0], root.tx(item[1])]; }); };
  var monthName = function (key, long) {
    var name = root.monthNames('short')[Number(key.slice(5, 7)) - 1].replace(/^(Sept|June|July)$/, function (word) { return word.slice(0, 3); });
    return name + ' ' + (long ? key.slice(0, 4) : key.slice(2, 4));
  };
  var monthEnd = function (year, month) { return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10); };

  /* ---- the choices ---- */

  /** the day box: today, each month end of this financial year (newest first), last year end, any other date */
  function days(today, fyFrom) {
    var list = [['today', root.tx('Today')]];
    var now = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1; /* sum-ok: a count of months, no money */
    var first = Number(fyFrom.slice(0, 4)) * 12 + Number(fyFrom.slice(5, 7)) - 1;
    for (var index = now - 1; index >= first; index--) {
      var end = monthEnd(Math.floor(index / 12), (index % 12) + 1);
      list.push(['d:' + end, root.bkDate(end)]);
    }
    return list.concat([['year', root.tx('Last year end')], ['custom', root.tx('Pick a date')]]);
  }
  function dayValue(list) {
    var state = root.BK_BS;
    if (page.byDate) return 'custom'; /* "Pick a date" keeps its box even on a day the list also names */
    if (state.kind === 'today' || state.kind === 'year') return state.kind;
    var asked = 'd:' + (state.kind === 'custom' ? state.asOf : page.reply.asOf);
    return list.some(function (item) { return item[0] === asked; }) ? asked : 'custom';
  }
  /** the months box: this financial year, the last 13 months, this calendar year, then each older year the books hold */
  function periods(today, booksStart) {
    var list = [['fy:0', root.tx('This financial year')], ['last13:0', root.tx('Last 13 months')], ['calendar:0', root.tx('Calendar year')]];
    for (var step = -1; step > -20; step--) {
      var keys = keysOf('fy:' + step, today);
      if (!keys.length || !booksStart || keys[keys.length - 1] < booksStart.slice(0, 7)) break;
      list.push(['fy:' + step, monthName(keys[0], true) + ' – ' + monthName(keys[keys.length - 1], true)]);
    }
    return list;
  }
  function keysOf(value, today) {
    var parts = value.split(':');
    return root.CBDraw.periodKeys(parts[0], { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) }, Number(parts[1]), root.bkYearStart()).keys;
  }
  function comparing() {
    return !!(root.CBCompare && root.CBCompare.on());
  }
  /** what GET /bs is asked for periods side by side (the chooser every report shares); null = the month view as it was */
  function periodsAsked() {
    return comparing() && root.CBCompare.active('bs') ? root.CBCompare.query('bs') : null;
  }
  /** the reply without the leading periods that stand wholly before the books; nothing is added up, columns are only left out */
  function trimmed(series) {
    var from = root.CBCompare.leading(series.months);
    if (!from) return series;
    var shorn = function (entry) {
      var out = Object.assign({}, entry);
      ['minor', 'columns_change_minor', 'columns_change_bp'].forEach(function (name) {
        if (out[name]) out[name] = out[name].slice(from);
      });
      return out;
    };
    var totals = {}, groups = {};
    Object.keys(series.totals || {}).forEach(function (name) { totals[name] = shorn(series.totals[name]); });
    Object.keys(series.groups || {}).forEach(function (side) { groups[side] = series.groups[side].map(shorn); });
    return Object.assign({}, series, { months: series.months.slice(from), balanced: (series.balanced || []).slice(from), rows: (series.rows || []).map(shorn), totals: totals, groups: groups, dropped: from });
  }
  /** what the chart may show: in groups, one column, the three totals, each ledger */
  function shownChoices(series) {
    var list = [['groups', root.tx('In groups')], ['column', root.tx('One column')]].concat(SIDES.map(function (side) { return [side, root.tx(TILE_TOTAL[side][0])]; }));
    return list.concat(((series && series.rows) || []).map(function (row) { return [rowKey(row), row.name]; }));
  }
  /** the same code stands on two sides (an overdrawn bank): a ledger is known by its side and code, else its role */
  function rowKey(row) { return 'l:' + row.side + ':' + (row.code || row.role); }

  /** the boxes of the one-day sheet: the day, what stands beside it and, where the chooser is on, its "Compare by" (a pick there opens the columns) */
  function dayMenus(today) {
    var list = days(today, page.reply.fy_from || root.bkFyFrom());
    var chooser = comparing();
    var row = [
      { key: 'day', label: root.tx('As at'), value: dayValue(list), options: list, testid: 'bsp-day', plain: true, bare: true },
      { key: 'compare', label: root.tx(chooser ? 'Beside' : 'Compare'), value: root.cbBsForm.besideNow(), options: words(COMPARES), testid: 'bsp-compare', plain: true }
    ];
    if (chooser) row.push(Object.assign(root.CBCompare.byMenu('bs'), { value: '' }));
    return row;
  }
  /** the boxes of the columns: how they step and which months; none until the months are held */
  function seriesMenus(today) {
    var row = [];
    if (!page.series) return row;
    if (comparing()) row.push.apply(row, root.CBCompare.menus('bs'));
    if (!page.series.by) row.push({ key: 'period', label: root.tx('Months'), value: page.period, options: periods(today, root.bkBooksStart()), testid: 'bsp-period', plain: true, bare: true });
    return row;
  }
  /** the boxes of the chart: what is shown and, away from "In groups", its type */
  function chartMenus() {
    var row = [{ key: 'shown', label: root.tx('Shown'), value: page.shown, options: shownChoices(page.series), testid: 'bsp-shown', plain: true }];
    if (page.shown !== 'groups') row.push({ key: 'type', label: root.tx('Chart type'), value: typeNow(), options: words(TYPES), testid: 'bsp-type', plain: true });
    return row;
  }
  /** columns on a narrow screen: the choices fold away */
  function foldedOnPhone(view) {
    return view !== 'day' && page.series && comparing() && root.CBCompare.phone();
  }
  /** the boxes of the row, left to right, ending in Download */
  function menus(view) {
    var today = root.bkToday();
    var row = view === 'day' ? dayMenus(today) : seriesMenus(today);
    var spans = !!(page.series && page.series.by); /* quarters and years are not "month by month" */
    row.push({ key: 'view', label: root.tx('View'), value: view, options: words(spans ? VIEWS.map(function (one) { return one[0] === 'months' ? ['months', 'Side by side'] : one; }) : VIEWS), testid: 'bsp-view', plain: true, bare: true });
    if (view === 'chart' && page.series) row.push.apply(row, chartMenus());
    var download = { key: 'download', label: root.tx('Download'), value: '', options: [['', root.tx('Choose')]].concat(words(DOWNLOADS)), testid: 'bsp-download', plain: true, bare: true };
    /* on a phone, with columns, the form is the Profit and loss's: Download, then everything else behind one "Compare" */
    if (foldedOnPhone(view)) return [download].concat(root.CBCompare.sheet(row));
    row.push(download);
    return row;
  }
  /** "01 Jul" when a financial year began between two column days less than a year apart, else '' (the same month a year later compares like with like) */
  function newYearBetween(before, after) {
    var start = root.bkYearStart();
    var yearOf = function (day) { return Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < start ? 1 : 0); }; /* sum-ok: a count of years, no money */
    if (yearOf(before) === yearOf(after) || before.slice(5, 7) === after.slice(5, 7)) return '';
    return root.shopDay(yearOf(after) + '-' + String(start).padStart(2, '0') + '-01').replace(/\s\d{4}$/, '');
  }
  /** the change between two columns; the year's profit starts again with a new year, so there it is words, not a fall in red */
  function changeHTML(entry, at, costs) {
    var series = page.series, turned = entry.role === 'profit_to_date' ? newYearBetween(series.months[at - 1].as_at, series.months[at].as_at) : '';
    if (turned) return '<td class="num cmp-chg" data-testid="bsp-new-year"><small>' + root.esc(root.tx('new year from') + ' ' + turned) + '</small></td>';
    return root.CBCompare.changeCell((entry.columns_change_minor || [])[at], (entry.columns_change_bp || [])[at], series.currency, costs);
  }

  /* ---- the verdict ---- */

  /** 'ok' | 'bad' | 'unknown', from the server's own verdicts: a month not read is unknown, never balanced */
  function verdict(view) {
    var reply = page.reply;
    if (view === 'day') return root.bkBsBalanced(reply) && reply.net_assets_ok !== false && reply.groups_ok !== false ? 'ok' : 'bad';
    var series = page.series;
    if (!series) return '';
    var said = series.months.map(function (month, at) { return month.before_books ? true : (series.balanced || [])[at]; });
    if (said.indexOf(false) >= 0) return 'bad';
    return said.every(function (one) { return one === true; }) ? 'ok' : 'unknown';
  }
  var VERDICT = { ok: '✓ Balances', bad: '⚠ does not balance', unknown: 'could not be read' };

  function rowHTML(view) {
    var said = verdict(view);
    var large = root.esc(root.tx('Focus') + ': ' + root.tx('Open this box large'));
    var dates = view === 'day' && dayValue(days(root.bkToday(), page.reply.fy_from || root.bkFyFrom())) === 'custom' ? '<span data-testid="bsp-dates">' + root.bkBsDatesHTML(page.reply) + '</span>' : '';
    return '<span class="plm-row" data-testid="bsp-bar">' + root.CBTopRow.html({ testid: 'bsp-row', menus: menus(view) }) + dates +
      (said ? '<span class="optchip bsp-' + said + '" data-testid="bsp-verdict">' + root.esc(root.tx(VERDICT[said])) + '</span>' : '') +
      '<button data-cbsid="CMP069-B01" type="button" class="btn sm ghost" data-testid="bsp-large" title="' + large + '" aria-label="' + large + '" onclick="CBBsPage.large(this)">⤢</button></span>';
  }

  /* ---- one day: the figures filter, the sections fold ---- */

  /** which rows of the sheet stand: the pressed side only, a folded side only its heading and total */
  function rowShown(classes, picked, shut) {
    var side = (/bk-side-(\w+)/.exec(classes) || [])[1];
    if (!side) return !picked;
    if (picked && side !== picked) return false;
    return !shut[side] || /\bbk-(sec|tot)\b/.test(classes);
  }
  /** one day: the rows that stand are shown and each section heading becomes its fold button */
  function dressDay() {
    var table = page.body.querySelector('[data-testid=bs-table]');
    if (!table) return;
    [].forEach.call(table.querySelectorAll('tbody tr'), function (row) {
      row.hidden = !rowShown(row.className, page.picked, page.shut);
      var side = (/bk-side-(\w+)/.exec(row.className) || [])[1];
      if (!/\bbk-sec\b/.test(row.className) || !side) return;
      var cell = row.cells[0];
      cell.innerHTML = '<button type="button" data-cbsid="CMP033-B01" class="plm-fold" data-testid="bsp-fold-' + side + '" aria-expanded="' + !page.shut[side] + '" data-side="' + side + '" onclick="CBBsPage.fold(this.dataset.side)">' + (page.shut[side] ? '▸ ' : '▾ ') + root.esc(cell.textContent.replace(/^[▸▾] /, '')) + '</button>';
    });
  }
  /** the three figure cards become buttons that press their side */
  function dressTiles(press) {
    Object.keys(TILE_SIDE).forEach(function (testid) {
      var card = page.body.querySelector('[data-testid=' + testid + ']');
      if (!card) return;
      var side = TILE_SIDE[testid];
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-pressed', String(page.picked === side));
      card.onclick = function () { press(side); };
      card.onkeydown = function (event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); press(side); } };
    });
  }

  /* ---- months ---- */

  /** one month's figure: blank before the books, said when not read, else the server's */
  function figureWords(minor, month) {
    if (month.before_books) return '';
    return minor == null ? root.tx('could not be read') : root.bkFig(minor, page.series.currency);
  }
  function firstMonth() {
    var found = page.series.months.filter(function (month) { return !month.before_books; })[0];
    return found ? monthName(found.month, true) : '';
  }
  var asHeld = function (list) { return list; };
  /** the month table: a ledger a row, a month a column, the change since the first month with books */
  function monthsHTML(series, picked, shut) {
    page.series = series;
    var months = series.months, escaped = root.esc, spans = !!series.by, wide = spans ? months.length * 2 : months.length + 2;
    var head = '<thead><tr><th>' + escaped(root.tx('Ledger')) + '</th>' + (spans ? root.CBCompare.arrange : asHeld)(months.map(function (month, at) {
      return '<th class="num"' + (month.before_books ? ' data-before="1"' : '') + '>' + escaped(monthName(month.month)) + (month.before_books ? '<small> ' + escaped(root.tx('before your books')) + '</small>' : month.to_date ? '<small> ' + escaped(root.tx('to date')) + '</small>' : '') + '</th>' + (spans && at ? root.CBCompare.changeHead() : '');
    })).join('') + (spans ? '' : '<th class="num">' + escaped(root.tx('Since') + ' ' + firstMonth()) + '</th>') + '</tr></thead>';
    var cells = function (entry, costs) {
      return (spans ? root.CBCompare.arrange : asHeld)(months.map(function (month, at) {
        var change = spans && at ? changeHTML(entry, at, costs) : '';
        return '<td class="num">' + figureWords((entry.minor || [])[at], month) + '</td>' + change; /* the figure, then its change, as on every report */
      })).join('') + (spans ? '' : '<td class="num">' + (entry.change_first_minor == null ? '' : root.bkFig(entry.change_first_minor, series.currency)) + '</td>');
    };
    var line = function (cls, label, entry) { return '<tr class="' + cls + '"><td>' + label + '</td>' + cells(entry, /bk-side-liabilities/.test(cls)) + '</tr>'; };
    var body = SIDES.filter(function (side) { return !picked || picked === side; }).map(function (side) {
      var rows = (series.rows || []).filter(function (row) { return row.side === side; });
      var open = '<tr class="bk-sec bk-side-' + side + '"><td colspan="' + wide + '"><button type="button" data-cbsid="CMP033-B01" class="plm-fold" data-testid="bsp-fold-' + side + '" aria-expanded="' + !shut[side] + '" data-side="' + side + '" onclick="CBBsPage.fold(this.dataset.side)">' + (shut[side] ? '▸ ' : '▾ ') + escaped(root.tx(SIDE_WORDS[side])) + '</button></td></tr>';
      var lines = shut[side] ? '' : rows.map(function (row) { return line('bk-side-' + side, '<span class="bk-ind">' + nameHTML(row) + '</span>', row); }).join('');
      return open + lines + line('bk-tot bk-side-' + side, escaped(root.tx('Total') + ' ' + root.tx(SIDE_WORDS[side]).toLowerCase()), series.totals[TOTALS[side]]);
    }).join('');
    var foot = picked ? '' : '<tfoot>' + line('bk-tot', escaped(root.tx('Total liabilities and equity')), series.totals.total_liab_equity) + '</tfoot>';
    var begins = series.dropped && root.bkBooksStart() ? '<div class="muted" data-testid="cmp-begins" style="font-size:12px;margin-top:4px">' + escaped(root.tx('Your books begin') + ' ' + root.shopDay(root.bkBooksStart())) + '</div>' : '';
    return '<table class="bk-st" data-testid="bs-months-table">' + head + '<tbody>' + body + '</tbody>' + foot + '</table>' + begins;
  }
  /** a ledger's name, its net-of names, and where else it stands */
  function nameHTML(row) {
    var escaped = root.esc, pair = row.net_of && row.net_of.length === 2 ? row.net_of : null;
    var note = pair ? '<span class="bk-note" data-testid="st-netof">' + escaped(root.tx('net of') + ' ' + pair[0].name + ' ' + root.tx('less') + ' ' + pair[1].name) + '</span>' : '';
    var other = row.code && (page.series.rows || []).filter(function (twin) { return twin !== row && twin.code === row.code; })[0];
    if (other) note += '<span class="bk-note" data-testid="st-otherside">' + escaped(root.tx('Also under') + ' ' + root.tx(SIDE_WORDS[other.side])) + '</span>';
    var held = (row.minor || []).filter(function (minor) { return minor != null; });
    var name = row.role === 'profit_to_date' && held.length ? String(row.name).replace(/^Profit(?= for )/, root.bkProfitWord(held)) : row.name; /* Profit or Loss by the page's one helper */
    return escaped(name) + note;
  }
  /** the three figures of the last month shown that has books, with the change since the first */
  function monthTiles() {
    var series = page.series, at = series.months.length - 1;
    while (at > 0 && series.months[at].before_books) at--;
    return '<div class="bsf-cards" data-testid="bs-cards">' + Object.keys(TILE_SIDE).map(function (testid) {
      var side = TILE_SIDE[testid], total = series.totals[TILE_TOTAL[side][1]];
      return '<div class="bsf-card" data-testid="' + testid + '"><span>' + root.esc(root.tx(TILE_TOTAL[side][0])) + '</span><b>' + figureWords((total.minor || [])[at], series.months[at]) + '</b><small>' + movedSince(total.change_first_minor) + '</small></div>';
    }).join('') + '</div>';
  }
  /** "up A$x since Jul 2026": said, never coloured good or bad */
  function movedSince(minor) {
    if (minor == null) return '';
    var from = ' ' + root.tx('since') + ' ' + firstMonth();
    if (!minor) return root.esc(root.tx('no change') + from);
    return root.esc((minor > 0 ? '↑ ' + root.tx('up') : '↓ ' + root.tx('down')) + ' ' + root.bkMoney(Math.abs(minor), page.series.currency) + from); /* sum-ok: the sign is said by the word */
  }

  /* ---- the chart ---- */

  function points(entry) {
    var series = page.series;
    return series.months.map(function (month, at) {
      return { key: month.month, label: monthName(month.month).slice(0, 3), title: monthName(month.month, true), value: month.before_books ? null : (entry.minor || [])[at], reason: month.before_books ? 'before' : null };
    });
  }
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

  /* ---- the page ---- */

  function hide(selector) { [].forEach.call(page.body.querySelectorAll(selector), function (node) { node.style.display = 'none'; }); }

  /** puts the one row beside the title, or above the sheet, and hears its choices */
  function placeRow(view) {
    var host = typeof root.bkTitleMore === 'function' ? root.bkTitleMore() : null;
    var old = page.body.querySelector('.bsp-host');
    if (old) old.remove();
    if (host) host.innerHTML = rowHTML(view);
    else page.body.insertAdjacentHTML('afterbegin', '<div class="bsp-host">' + rowHTML(view) + '</div>');
    var row = (host || page.body).querySelector('[data-testid=bsp-row]');
    if (!row) return;
    root.CBTopRow.bind(row, { pick: chose, remove: function () {} });
    row.addEventListener('change', function (event) { /* the phone's panel holds plain lists */
      var key = event.target.getAttribute && event.target.getAttribute('data-cmp');
      if (key) chose(key, event.target.value);
    });
  }

  /** today's month chart under the sheet, kept only for an answer with no months */
  function standOldChart(older, oldChart) {
    if (!older) return;
    older.style.display = oldChart ? '' : 'none';
    if (oldChart) older.open = true; /* only after an answer with no months: today's month chart, never read before */
  }
  /** the date box of the older bar goes: the row holds the one */
  function dropBarDate() {
    if (root.document && root.document.querySelectorAll) [].forEach.call(root.document.querySelectorAll('[data-testid=bs-bar] #bs_asof'), function (box) { box.remove(); }); /* one date box: the row's */
  }
  /** clears what an earlier paint drew and hides what the view replaces; gives back the sheet's scroll box */
  function standAside(view, series) {
    var oldChart = view !== 'day' && !series && page.older;
    var drawnBefore = page.body.querySelector('.bsp-part-host');
    if (drawnBefore) drawnBefore.remove();
    hide('[data-testid=bs-bar], [data-testid=bs-compare], [data-testid=bs-beside], [data-testid=bs-range], .bk-tb-foot');
    var sheet = page.body.querySelector('[data-testid=bs-table]');
    var scroll = sheet.closest('.bk-scroll'), cards = page.body.querySelector('.bsf-cards'), older = page.body.querySelector('#bs_chart');
    scroll.style.display = view === 'day' || !series ? '' : 'none';
    cards.style.display = series ? 'none' : '';
    standOldChart(older, oldChart);
    dropBarDate();
    return scroll;
  }
  /** "Highlighted: ..." speaks of the one-day sheet: nothing is highlighted in the columns */
  function standOverNote(series) {
    var over = page.body.querySelector('[data-testid=bs-over-note]');
    if (over) over.style.display = series ? 'none' : '';
  }
  /** the columns: the month table or the chart, above the sheet's scroll box */
  function paintColumns(view, series, scroll) {
    var groups = view === 'chart' && page.shown === 'groups';
    var host = '<div class="bsp-part-host" data-testid="bsp-months">' + (view === 'chart' && groups ? '' : monthTiles()) + '<div class="bsp-content' + (view === 'months' ? ' bk-scroll' : '') + '"></div></div>';
    scroll.insertAdjacentHTML('beforebegin', host);
    var part = page.body.querySelector('.bsp-content');
    if (view === 'months') part.innerHTML = monthsHTML(series, page.picked, page.shut);
    else chartMount(part);
    if (!groups) dressTiles(view === 'chart' ? function (side) { show(side); } : pick);
  }
  /** draw what is chosen from what is held */
  function paint() {
    if (!page.body || !page.body.querySelector('[data-testid=bs-table]')) return; /* another tab was opened while the months were read */
    var view = viewNow(), series = view === 'day' ? null : page.series;
    var scroll = standAside(view, series);
    placeRow(view);
    standOverNote(series);
    if (!series) {
      dressTiles(pick);
      return dressDay();
    }
    paintColumns(view, series, scroll);
  }

  /** the columns come beside the sheet, under by_month, the server's one key (ACC-475); an older server answered them at the top */
  function heldMonths(reply) {
    var months = reply && (reply.by_month || reply);
    return months && months.months && months.months.length ? Object.assign({ currency: reply.currency }, months) : null; /* by_month's figures carry no currency of their own */
  }
  /** the months, read once for the period chosen; a reply without `by_month` is an older server's sheet and leaves series empty */
  async function readMonths() {
    var token = ++page.token, today = root.bkToday();
    if (!(root.CBDraw && root.CBDraw.periodKeys) && root.CBLate) await root.CBLate.ready('overview');
    await root.bkPeriodsLoad().catch(function (failure) { if (root.cbQuiet) root.cbQuiet('bs-page:periods', failure); });
    var keys = keysOf(page.period, today).filter(function (key) { return key <= today.slice(0, 7); });
    var asked = periodsAsked();
    var reply = await root.api('booksBS', { query: asked || { by: 'month', from: keys[0], to: keys[keys.length - 1] } });
    if (token !== page.token) return false;
    var held = heldMonths(reply);
    page.series = held && asked ? trimmed(held) : held;
    page.older = !page.series;
    return true;
  }

  /** reads the months when the view needs them, then paints; a refusal is said under the sheet */
  async function refresh() {
    if (viewNow() === 'day') return paint();
    try {
      if (await readMonths()) paint();
    } catch (failure) {
      page.series = null;
      if (!page.body.querySelector('[data-testid=bs-table]')) return; /* the tab was left: nothing to refuse on */
      paint();
      page.body.insertAdjacentHTML('beforeend', root.bkRefused(failure, 'Balance sheet'));
    }
  }

  /** called by books-bs-form.js once it has drawn the sheet from bkBS's reply */
  function draw(body, reply) {
    if (!root.CBTopRow || !body.querySelector('[data-testid=bs-table]') || !body.querySelector('[data-testid=bs-table]').closest) return;
    page.body = body;
    page.reply = reply;
    page.series = null; /* a fresh read of the sheet: months held from before may predate an entry */
    page.older = false;
    paint();
    if (viewNow() !== 'day') return refresh();
  }

  /** the day box: a listed month end is a picked day, the rest are the sheet's own kinds */
  function pickDay(value) {
    page.byDate = value === 'custom';
    if (value === 'today' || value === 'year' || value === 'custom') return root.bkBsPick(value);
    root.BK_BS.asOf = value.slice(2);
    root.bkBsPick('custom');
  }
  /** a choice of the chooser: on the one-day sheet it opens the columns */
  function columnsChosen() {
    if (viewNow() === 'day') keep('cb_bs_view', 'months');
    return refresh();
  }
  /** what a choice in the row does */
  function chose(key, value) {
    if (key === 'view') { keep('cb_bs_view', value); return refresh(); }
    if (key === 'type') { keep('cb_bs_chart', value); return paint(); }
    if (key === 'shown') return show(value);
    if (key === 'period') { page.period = value; return refresh(); }
    if (comparing() && root.CBCompare.choose('bs', key, value)) return columnsChosen();
    if (key === 'compare') { root.cbBsForm.beside(value); return root.cbBsForm.paint(page.body, page.reply); }
    if (key === 'download') return download(value);
    return pickDay(value);
  }

  /** the figure pressed: only its side of the table; pressed again, all */
  function pick(side) {
    page.picked = page.picked === side ? '' : side;
    paint();
  }
  function fold(side) {
    page.shut[side] = !page.shut[side];
    paint();
  }
  function show(key) {
    page.shown = page.shown === key && key !== 'groups' ? 'groups' : key;
    paint();
  }
  /** "All accounts": the month table holds every one of them */
  function all() {
    keep('cb_bs_view', 'months');
    paint();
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
  function download(value) {
    if (value === 'print' || value === 'pdf') return root.print();
    if (value !== 'csv') return;
    var series = viewNow() === 'day' ? null : page.series;
    var day = series ? series.months[0].as_at + '-to-' + series.months[series.months.length - 1].as_at : root.bkBsShownDay(page.reply);
    root.bkSaveCsv('balance-sheet-' + day + '.csv', csvText());
  }
  /** the page's box in the large window (the shared Focus popup); already large, the press does nothing */
  function large(button) {
    var box = root.document.getElementById('bk_body');
    if (!box || !root.CBFocusPop || box.closest('.fp-body')) return;
    box.setAttribute('data-focus', root.tx('Balance sheet'));
    root.CBFocusPop.open(box, button);
  }

  /* Esc leaves a chart opened large for the groups */
  if (root.document && root.document.addEventListener) root.document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && page.body && page.body.querySelector('[data-testid=bsp-close]')) { event.stopPropagation(); show('groups'); }
  });
  /* one client's months are never handed to another's books */
  if (root.CBBooksActing) root.CBBooksActing.onClear(function () { page.series = null; page.reply = null; page.picked = ''; page.shown = 'groups'; page.byDate = false; });

  root.CBBsPage = { draw: draw, large: large, fold: fold, show: show, all: all };
  if (typeof module !== 'undefined') module.exports = { days: days, periods: periods, rowShown: rowShown, monthsHTML: monthsHTML, columnSVG: columnSVG, csv: csvText, menus: menus, hold: function (state) { Object.assign(page, state); }, groupsHTML: groupsHTML, verdict: verdict, advanceWords: advanceWords };
})(typeof window !== 'undefined' ? window : globalThis);
