/* app/books-tb-row.js — the TRIAL BALANCE on one row: one title, the day, Compare and Download on the shared top row, the bank's note beside the bank account, only the list scrolling (the owner, 27 Dec).
 * ID        BKS004
 * OWNER     cb-accounting
 *           the period chooser every report shares (books-compare.js, requirement 17): while it is on, its "Ending" is the trial balance's day
 * OWNS      CBTbRow.on() · CBTbRow.prepare() · CBTbRow.paint(body, read): the form of the page behind bookForm('tbrow'); off = today's page, untouched
 * CALLED BY cap-books.js bkTB; loaded by accounts.html; tests/tb-row-form.test.cjs
 * FLOW      bkTB reads the server's trial balance ──▶ paint: the top row (top-row.js) + bkTable of today's own row, total and compare cells ──▶ a pick goes back through bkTbSet / bkTbExport
 * ⭐ NOTHING IS WORKED OUT HERE: every figure, the balanced verdict and the lines that moved are the ones today's page draws, by its own functions.
 * CARD      14-accounting/books
 * RISK      money
 */
'use strict';
(function (root) {
  var SORTS = { code: 'code', ledger: 'name', debit: 'dr_minor', credit: 'cr_minor' };
  var order = { by: 'code', dir: 1 }; /* this visit only */
  var last = null; /* what was painted last: a press on a heading draws it again, without a second read */
  var COMPARE = [['none', 'No comparison'], ['open', 'Opening to closing'], ['month', 'Month before'], ['year', 'Last year'], ['trend', '12-month trend'], ['side', '12 months'], ['quarters', '4 quarters']];

  /** is the new form on for this device (the shared top row has to be on the page) */
  function on() {
    return typeof root.bookForm === 'function' && !!root.bookForm('tbrow') && !!root.CBTopRow;
  }
  /** Opening to closing picked, with its part on the page */
  function opening() {
    return root.BK.tbCmp === 'open' && !!root.CBTbPeriod;
  }
  /** the period chooser (books-compare.js) is on for this device, and has a period picked */
  function chooser() {
    return !!(root.CBCompare && root.CBCompare.on());
  }
  /** periods are picked for the trial balance */
  function periods() {
    return chooser() && root.CBCompare.active('tb');
  }
  /** the day the columns end at: the chooser's "Ending", else today */
  function endingDay() {
    return root.CBCompare.query('tb').last || root.bkToday();
  }
  /** what the read asks: periods end at the day; Opening to closing carries its first day and no comparison; every other pick is today's question */
  function query(asOf) {
    if (on() && periods()) {
      var asked = root.CBCompare.query('tb');
      delete asked.last; /* the trial balance's read takes the day as asOf */
      return Object.assign({ asOf: asOf }, asked);
    }
    if (!on() || !opening()) return { asOf: asOf, compare: root.bkTbKind() };
    root.BK.tbFrom = root.CBTbPeriod.fit(root.BK.tbFrom, asOf);
    return { asOf: asOf, from: root.BK.tbFrom, compare: 'none' };
  }
  /** before the read: the page opens with no comparison until one is picked */
  function prepare() {
    if (on() && !root.BK.tbCmp) root.BK.tbCmp = 'none';
  }
  function pickButton(key, value, words, chosen, code) {
    return root.CBTopRow.pickButton({ key: key, value: value, words: words, chosen: chosen, code: code, testid: 'tbr-' + key + '-' + value });
  }
  /** the day box: today and each month end, or another day typed */
  function dayMenu(asOf) {
    if (opening()) return { key: 'day', label: root.bkDate(root.BK.tbFrom) + ' – ' + root.bkDate(asOf), panel: root.CBTbPeriod.panel(root.BK.tbFrom, asOf), testid: 'tbr-day' };
    var list = root.bkTbDays(asOf).map(function (day) { return pickButton('day', day, root.bkTbDayWords(day), day === asOf, 'BKS004-S01'); }).join('');
    var other = '<label style="display:flex;gap:8px;align-items:center;padding:6px 10px">' + root.esc(root.tx('Another day')) + ' <input type="date" data-cbdate data-cbsid="BKS004-S01" data-testid="tbr-date" data-tbr-date max="' + root.esc(root.bkToday()) + '" value="' + root.esc(asOf) + '"></label>';
    return { key: 'day', label: root.bkTbDayWords(asOf), panel: list + other, testid: 'tbr-day' };
  }
  /** the old Compare box; beside the period chooser it is "Show", without the two picks the chooser holds (12 months, 4 quarters) */
  function compareMenu(read) {
    var chosen = root.BK.tbCmp || 'none';
    var offered = COMPARE.filter(function (item) {
      if (chooser() && (item[0] === 'side' || item[0] === 'quarters')) return false;
      return item[0] !== 'open' || !!(read.reply && (read.reply.can_open_from || read.reply.from)); /* "Opening to closing" only when the server says it can give opening figures (REP-96) */
    });
    return { key: 'compare', label: root.tx(chooser() ? 'Show' : 'Compare'), value: chosen, plain: chosen === 'none', testid: 'tbr-compare', options: offered.map(function (item) { return [item[0], root.tx(item[1])]; }) };
  }
  /** the one row: the day (or the chooser), Show or Compare, Download */
  function topRow(read) {
    var downloads = [['print', 'Print'], ['pdf', 'Print or save as PDF'], ['csv', 'CSV file (Excel opens it)']].map(function (item) { return pickButton('get', item[0], root.tx(item[1]), false, 'BKS004-B05'); }).join('');
    var menus = periods() ? [] : [dayMenu(read.asOf)]; /* with periods picked the chooser's "Ending" is the day */
    if (chooser()) { root.CBCompare.seen('tb', read.reply && read.reply.series); menus = menus.concat(root.CBCompare.menus('tb')); }
    return root.CBTopRow.html({ testid: 'tbr-row', menus: menus.concat([compareMenu(read), { key: 'get', label: root.tx('Download'), panel: downloads, testid: 'tbr-get' }]) });
  }
  /** "Only what changed": only while a comparison of one earlier day stands */
  function onlyTick() {
    if (['month', 'year', 'open'].indexOf(root.BK.tbCmp) < 0) return '';
    return '<label class="tbr-only"><input type="checkbox" data-cbsid="BKS004-S03" data-testid="tbr-only" data-tbr-only' + (root.BK.tbShowOnly === 'moved' ? ' checked' : '') + '> ' + root.esc(root.tx('Only what changed')) + '</label>';
  }
  /** the verdict: books that balance get a chip at the end of the row of choices, books that do not get a line of their own above it */
  function verdictHTML(ok) {
    var chip = '<span class="optchip ' + (ok ? 'tbr-ok' : 'tbr-bad') + '" data-testid="tb-balanced">' + root.esc(root.tx(ok ? '✓ balances' : '⚠ does not balance')) + '</span>';
    return ok ? { above: '', after: chip } : { above: '<div class="tbr-alarm">' + chip + '</div>', after: '' };
  }
  function headHtml(read) {
    var named = root.document && root.document.getElementById && root.document.getElementById('title');
    var said = named && named.getClientRects && named.getClientRects().length && named.textContent.trim() === root.tx('Trial balance');
    var mark = verdictHTML(read.ok);
    return '<div class="tbr-head">' + (said ? '' : '<h1>' + root.esc(root.tx('Trial balance')) + '</h1>') + mark.above +
      (opening() && read.currency ? '<span class="sub" data-testid="amounts-in">' + root.esc(root.bkAmountsIn(read.currency)) + '</span>' : '') + /* opening to closing has no Debit and Credit head to carry it */
      '<span class="tbr-gap"></span>' + onlyTick() + '<span class="tbr-slide" data-testid="tbr-bar">' + topRow(read) + '</span>' + mark.after + '<input type="hidden" id="tb_asof" value="' + root.esc(read.asOf) + '"></div>';
  }
  /** an account never signed off gets the short chip (a press goes to the bank's sign-off), only where its own line says which account it is; anywhere else the one helper's note, which names it */
  function bankBox(line, options, ownLine) {
    if (!ownLine || line.state !== 'never' || !options.canSign) return root.CBBankTbLine.html([line], options);
    return '<button type="button" class="tbr-flag" data-cbsid="BKS004-B02" data-testid="bv-tb-bank-open-' + root.esc(line.account_id) + '" data-account="' + root.esc(line.account_id) + '" title="' + root.esc(root.CBBankTbLine.wordsOf(line, options)) + '">' + root.esc(root.tx('Not signed off yet')) + '</button>';
  }
  /** each bank account's note put inside its own line; a bank account with no line on screen keeps its note above the list. .tbr-bank is left off paper (books-print.js) */
  function placeBank(body, read) {
    if (!root.CBBankTbLine || !read.reply.bank) return;
    var above = body.querySelector('[data-tbr-above]'), options = root.bkTbBankOptions(read.reply, read.asOf);
    var bank = read.reply.bank.filter(Boolean);
    bank.forEach(function (line) {
      var at = body.querySelector('[data-testid="tb-open-' + line.code + '"]');
      var box = root.document.createElement('span');
      box.className = 'tbr-bank';
      var host = at && at.parentNode, alone = !bank.some(function (other) { return other !== line && other.code === line.code; }); /* two accounts under one line are told apart by name */
      box.innerHTML = bankBox(line, options, !!host && alone);
      (host || above).appendChild(box);
    });
    root.CBBankTbLine.wire(body, read.reply.bank, options);
  }
  /** what stands under the list: the highlight rule for one earlier day, the colour legend for the 12 months */
  function noteUnder(read) {
    if (!read.comparison) return '';
    if (read.comparison.how === 'periods') return root.bkTbPeriodNotes(read.reply, read.comparison);
    var why = read.comparison.change_why ? root.CBCompare.note({ columns: [{ from: read.asOf, to: read.asOf, change_why: read.comparison.change_why }], by: 'month' }) : ''; /* the period columns' own sentence */
    return read.monthly ? root.bkTbLegend() : why + root.bkOverNote(read.reply.over_rule, read.currency, 'BKS004-P03', 'tb-over-note');
  }
  /** what a line orders by under the heading picked */
  function sortKey(row, field, number, value) {
    if (value) return value(row);
    return number ? Number(row[field] || 0) : String(row[field] || '');
  }
  /** the lines in the order the headings say; only the order changes, never a figure */
  function sorted(rows) {
    var field = SORTS[order.by], number = order.by === 'debit' || order.by === 'credit';
    var value = opening() && root.CBTbPeriod.values[order.by];
    return rows.slice().sort(function (one, two) {
      var a = sortKey(one, field, number, value), b = sortKey(two, field, number, value);
      return (a < b ? -1 : a > b ? 1 : 0) * order.dir;
    });
  }
  /** one line as today's page draws it; "New" where nothing was before */
  function rowHtml(read, row) {
    var said = root.bkTbRowHTML(row, read.reply, read.monthly ? null : read.comparison, read.currency, read.asOf, read.monthly ? root.bkTbMonthCells(row, read.reply, read.comparison, read.currency) : '');
    var fresh = !read.monthly && !!read.comparison && row.prior_net_minor != null && Number(row.prior_net_minor) === 0 && Number(row.change_minor || 0) !== 0; /* sum-ok: zero tests of the server's prior figure and change: is the account new this period */
    return fresh ? said.replace(/(data-testid="tb-prior">[^]*?<\/td><td class="num">)/, '$1<span class="tbr-new" data-testid="tbr-new">' + root.esc(root.tx('New')) + '</span> ') : said;
  }
  function sortHead(key, words, num) {
    var on = order.by === key, mark = on ? (order.dir === 1 ? '↑' : '↓') : '↕';
    return { num: num, t: '<button type="button" class="tbr-sort" data-cbsid="CMP039-B01" data-tbr-sort="' + key + '" data-testid="tbr-sort-' + key + '"' + (on ? ' data-on="' + (order.dir === 1 ? 'ascending' : 'descending') + '"' : '') + '>' + root.esc(words) + ' <span aria-hidden="true">' + mark + '</span></button>' };
  }
  /** a comparison with one earlier day is headed with that day, as the server answered it */
  function compareHeads(read) {
    var heads = root.bkTbExtraHeads(read.reply, read.comparison), seen = read.comparison;
    if (seen && !read.monthly && !seen.none && seen.as_at && heads.length) heads[0] = { t: root.esc(root.bkDate(seen.as_at)), num: 1 };
    return heads;
  }
  /** on paper the controls are not printed, so the day the server says these figures are of is written out */
  function printedDay(read) {
    return '<div class="tbr-printed" role="heading" aria-level="2" data-testid="tbr-heading">' + root.esc(root.txf('Trial balance as at {d}', { d: root.bkDate(root.bkShownAsAt(read.reply) || read.asOf) })) + '</div>';
  }
  /** Opening to closing: the server's columns, the lines that changed when asked, its own totals */
  function periodTable(read) {
    var reply = read.reply;
    if (!reply.from) return '<p data-testid="tbr-noopen">' + root.esc(root.tx('The opening figures could not be read.')) + '</p>';
    var all = reply.rows || [], shown = root.BK.tbShowOnly === 'moved' ? all.filter(root.CBTbPeriod.changed) : all;
    var days = { from: reply.from, asOf: read.asOf, currency: read.currency, reply: reply };
    var heads = root.CBTbPeriod.heads(days).map(function (column) { return sortHead(column.key, column.words, column.num); });
    var rows = sorted(shown).map(function (row) { return root.CBTbPeriod.rowHtml(days, row); }).join('');
    return root.bkTable(heads, rows, root.CBTbPeriod.total(days, all.length - shown.length), 'bk-tbm bk-tbm-series');
  }
  function html(read) {
    if (opening()) return page(read, periodTable(read));
    var inMoney = read.currency ? ', ' + read.currency : '';
    var heads = [sortHead('code', root.tx('Code')), sortHead('ledger', root.tx('Ledger')), sortHead('debit', root.tx('Debit') + inMoney, 1), sortHead('credit', root.tx('Credit') + inMoney, 1)].concat(compareHeads(read));
    var rows = sorted(read.moved.rows).map(function (row) { return rowHtml(read, row); }).join('');
    return page(read, root.bkTable(heads, rows, root.bkTbTotalRowHTML(read.reply, read.currency, read.comparison, read.moved.hidden), root.bkTbTableClass(read.monthly)));
  }
  function page(read, table) {
    return root.bkStmtCss() + '<div class="tbr" data-testid="tbr">' + headHtml(read) + printedDay(read) + '<div data-tbr-above></div><div class="tbr-list">' + table +
      '</div>' + (opening() ? '' : root.bkTbPhoneCompareStyle(read.comparison) + noteUnder(read)) + '</div>';
  }
  /** the file in the order the screen shows: today's writer reads the answer last read, handed to it with its lines in that order for this one export */
  function csvFile() {
    var held = root.BK.tbLast;
    if (held) root.BK.tbLast = Object.assign({}, held, { rows: sorted(held.rows || []) });
    try {
      if (opening() && held && held.from) return root.bkSaveCsv('trial-balance-' + held.from + '-to-' + root.BK.tbDayShown + '.csv', root.CBTbPeriod.csv(held, root.BK.tbShowOnly === 'moved' ? root.BK.tbLast.rows.filter(root.CBTbPeriod.changed) : root.BK.tbLast.rows, root.BK.tbDayShown));
      root.bkTbExport({ value: 'csv', getAttribute: function () { return 'tb'; } });
    } finally {
      root.BK.tbLast = held;
    }
  }
  function days(from, to) {
    root.BK.tbFrom = from;
    return root.bkTbSet('day', to);
  }
  /** the two typed days: read only when both are whole and in one year, else the box says why */
  function typedDays(body) {
    var from = body.querySelector('[data-tbr-from]').value, to = body.querySelector('[data-tbr-to]').value;
    var why = root.CBTbPeriod.refusal(from, to, root.bkToday());
    if (why) body.querySelector('[data-testid="tbr-days-said"]').textContent = why;
    else days(from, to);
  }
  /** a choice of the period chooser: the old Compare box steps back, and the day follows the chooser */
  function choosePeriods() {
    root.BK.tbCmp = 'none';
    root.BK.tbShowOnly = 'all';
    root.BK.tbDay = periods() ? endingDay() : root.BK.tbDayShown;
    return root.bkTab('tb');
  }
  /** a pick in the old Compare box: the chooser steps back */
  function pickCompare(value) {
    if (['month', 'year', 'open'].indexOf(value) < 0 || value === 'open') root.BK.tbShowOnly = 'all';
    if (value !== 'none' && chooser()) root.CBCompare.choose('tb', 'cmp_by', '');
    return root.bkTbSet('compare', value);
  }
  /** a pick on the trial balance's row */
  function pick(key, value) {
    if (chooser() && root.CBCompare.choose('tb', key, value)) return choosePeriods();
    if (key === 'day') return root.bkTbSet('day', value);
    if (key === 'period') return days(value.split('|')[0], value.split('|')[1]);
    if (key === 'compare') return pickCompare(value);
    if (value !== 'csv') return root.print();
    return csvFile();
  }
  /** a whole day, not one half typed (a year of 0002 while the figures go in) and not one still to come */
  function wholeDay(value) {
    return /^(19|20)\d\d-\d\d-\d\d$/.test(value) && value <= root.bkToday();
  }
  /** once per page box: the picks, the typed day, the tick, and a press anywhere on a line opening its account */
  function wire(body) {
    if (body.tbrWired) return;
    body.tbrWired = true;
    body.addEventListener('change', function (event) {
      var from = event.target;
      if (from.hasAttribute && from.hasAttribute('data-tbr-date') && wholeDay(from.value)) root.bkTbSet('day', from.value);
      if (from.hasAttribute && from.hasAttribute('data-tbr-only')) root.bkTbSet('only', from.checked ? 'moved' : 'all');
    });
    body.addEventListener('click', function (event) {
      if (!event.target.closest) return;
      var head = event.target.closest('[data-tbr-sort]');
      if (head) return reorder(body, head.getAttribute('data-tbr-sort'));
      if (event.target.closest('[data-tbr-days]')) return typedDays(body);
      if (event.target.closest('button,a,input,label,select')) return;
      var line = event.target.closest('.tbr-list tbody tr'), open = line && line.querySelector('.bk-dl');
      if (open) open.click();
    });
  }
  /** a press on a heading: this column, or the other way round; the keyboard stays on the heading */
  function reorder(body, key) {
    order = { by: key, dir: order.by === key ? -order.dir : 1 };
    paint(body, last);
    var again = body.querySelector('[data-testid="tbr-sort-' + key + '"]');
    if (again) again.focus();
  }
  /** the verdict, the tick and the menus stand on the page's title line where there is one; books that do not balance keep their line above the list */
  function titleLine(head) {
    var host = typeof root.bkTitleMore === 'function' ? root.bkTitleMore() : null;
    if (!host) return head;
    var bar = root.document.createElement('span');
    bar.className = 'plm-row tbr-bar';
    ['.tbr-only', '.tbr-slide', '.tbr-head > [data-testid="tb-balanced"]'].forEach(function (selector) {
      var part = head.querySelector(selector);
      if (part) bar.appendChild(part);
    });
    host.innerHTML = '';
    host.appendChild(bar);
    wire(bar);
    return bar;
  }
  /** draws the page from one read; with periods picked the day is the one the server read (their last) */
  function paint(body, read) {
    if (periods()) read = Object.assign({}, read, { asOf: read.reply.asOf });
    last = read;
    root.BK.tbDayShown = read.asOf;
    body.innerHTML = html(read);
    Array.prototype.forEach.call(body.querySelectorAll('[data-on]'), function (button) { button.closest('th').setAttribute('aria-sort', button.getAttribute('data-on')); });
    var box = titleLine(body.querySelector('.tbr-head'));
    root.CBTopRow.bind(box, { pick: pick, remove: function () {} });
    wire(body);
    placeBank(body, read);
  }

  root.CBTbRow = { on: on, prepare: prepare, query: query, paint: paint, html: html, pick: pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBTbRow;
})(typeof window !== 'undefined' ? window : globalThis);
