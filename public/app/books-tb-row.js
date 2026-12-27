/* app/books-tb-row.js — the TRIAL BALANCE on one row: one title, the day, Compare and Download on the shared top row, the bank's note beside the bank account, only the list scrolling (Athi, 27 Dec).
 * ID        BKS004
 * OWNER     cb-accounting
 * OWNS      CBTbRow.on() · CBTbRow.prepare() · CBTbRow.paint(body, read): the form of the page behind bookForm('tbrow'); off = today's page, untouched
 * CALLED BY cap-books.js bkTB; loaded by accounts.html; tests/tb-row-form.test.cjs
 * FLOW      bkTB reads the server's trial balance ──▶ paint: the top row (top-row.js) + bkTable of today's own row, total and compare cells ──▶ a pick goes back through bkTbSet / bkTbExport
 * ⭐ NOTHING IS WORKED OUT HERE: every figure, the balanced verdict and the lines that moved are the ones today's page draws, by its own functions.
 * CARD      14-accounting/books
 * RISK      money
 */
'use strict';
(function (root) {
  var COMPARE = [['none', 'No comparison'], ['month', 'Month before'], ['year', 'Last year'], ['trend', '12-month trend'], ['side', '12 months'], ['quarters', '4 quarters']];

  /** is the new form on for this device (the shared top row has to be on the page) */
  function on() {
    return typeof root.bookForm === 'function' && !!root.bookForm('tbrow') && !!root.CBTopRow;
  }
  /** before the read: the page opens with no comparison until one is picked */
  function prepare() {
    if (on() && !root.BK.tbCmp) root.BK.tbCmp = 'none';
  }
  function pickButton(key, value, words, chosen, code) {
    return '<button type="button" data-cbsid="' + code + '" role="menuitemradio" aria-checked="' + !!chosen + '" data-cbtr-pick="' + key + '" data-value="' + root.esc(value) + '" data-testid="tbr-' + key + '-' + root.esc(value) + '">' + root.esc(words) + '</button>';
  }
  /** the day box: today and each month end, or another day typed */
  function dayMenu(asOf) {
    var list = root.bkTbDays(asOf).map(function (day) { return pickButton('day', day, root.bkTbDayWords(day), day === asOf, 'BKS004-S01'); }).join('');
    var other = '<label style="display:flex;gap:8px;align-items:center;padding:6px 10px">' + root.esc(root.tx('Another day')) + ' <input type="date" data-cbsid="BKS004-S01" data-testid="tbr-date" data-tbr-date max="' + root.esc(root.bkToday()) + '" value="' + root.esc(asOf) + '"></label>';
    return { key: 'day', label: root.bkTbDayWords(asOf), panel: list + other, testid: 'tbr-day' };
  }
  function topRow(read) {
    var chosen = root.BK.tbCmp || 'none';
    var downloads = [['print', 'Print'], ['pdf', 'Print or save as PDF'], ['csv', 'CSV file (Excel opens it)']].map(function (item) { return pickButton('get', item[0], root.tx(item[1]), false, 'BKS004-B05'); }).join('');
    return root.CBTopRow.html({ testid: 'tbr-row', menus: [dayMenu(read.asOf),
      { key: 'compare', label: root.tx('Compare'), value: chosen, plain: chosen === 'none', testid: 'tbr-compare', options: COMPARE.map(function (item) { return [item[0], root.tx(item[1])]; }) },
      { key: 'get', label: root.tx('Download'), panel: downloads, testid: 'tbr-get' }] });
  }
  /** "Only the lines that changed": only while a comparison of one earlier day stands */
  function onlyTick() {
    if (root.BK.tbCmp !== 'month' && root.BK.tbCmp !== 'year') return '';
    return '<label class="tbr-only"><input type="checkbox" data-cbsid="BKS004-S03" data-testid="tbr-only" data-tbr-only' + (root.BK.tbShowOnly === 'moved' ? ' checked' : '') + '> ' + root.esc(root.tx('Only the lines that changed')) + '</label>';
  }
  function headHtml(read) {
    var named = root.document.getElementById && root.document.getElementById('title');
    var said = named && named.getClientRects && named.getClientRects().length && named.textContent.trim() === root.tx('Trial balance');
    return '<div class="tbr-head">' + (said ? '' : '<h1>' + root.esc(root.tx('Trial balance')) + '</h1>') +
      '<span class="optchip ' + (read.ok ? 'tbr-ok' : 'tbr-bad') + '" data-testid="tb-balanced">' + root.esc(root.tx(read.ok ? '✓ balances' : '⚠ does not balance')) + '</span>' +
      (read.currency ? '<span class="sub" data-testid="amounts-in">' + root.esc(root.bkAmountsIn(read.currency)) + '</span>' : '') +
      '<span class="tbr-gap"></span>' + onlyTick() + topRow(read) + '<input type="hidden" id="tb_asof" value="' + root.esc(read.asOf) + '"></div>';
  }
  /** the bank's note for the account on this code, in the one helper's own words and buttons; '' when the line is not a bank account */
  function bankNote(read, line) {
    return root.CBBankTbLine.html([line], root.bkTbBankOptions(read.reply, read.asOf));
  }
  /** each bank account's note put inside its own line; a bank account with no line on screen keeps its note above the list */
  function placeBank(body, read) {
    if (!root.CBBankTbLine || !read.reply.bank) return;
    var above = body.querySelector('[data-tbr-above]');
    read.reply.bank.filter(Boolean).forEach(function (line) {
      var at = body.querySelector('[data-testid="tb-open-' + line.code + '"]');
      var box = root.document.createElement('span');
      box.innerHTML = bankNote(read, line);
      (at && at.parentNode ? at.parentNode : above).appendChild(box);
    });
    root.CBBankTbLine.wire(body, read.reply.bank, root.bkTbBankOptions(read.reply, read.asOf));
  }
  /** what stands under the list: the highlight rule for one earlier day, the colour legend for the 12 months */
  function noteUnder(read) {
    if (!read.comparison) return '';
    return read.monthly ? root.bkTbLegend() : root.bkOverNote(read.reply.over_rule, read.currency, 'BKS004-P03', 'tb-over-note');
  }
  function html(read) {
    var heads = [{ t: root.tx('Code') }, { t: root.tx('Ledger') }, { t: root.tx('Debit'), num: 1 }, { t: root.tx('Credit'), num: 1 }].concat(root.bkTbExtraHeads(read.reply, read.comparison));
    return root.bkStmtCss() + '<div class="tbr" data-testid="tbr">' + headHtml(read) + '<div data-tbr-above></div><div class="tbr-list">' +
      root.bkTable(heads, read.rows, root.bkTbTotalRowHTML(read.reply, read.currency, read.comparison, read.moved.hidden), root.bkTbTableClass(read.monthly)) +
      '</div>' + root.bkTbPhoneCompareStyle(read.comparison) + noteUnder(read) + '</div>';
  }
  function pick(key, value) {
    if (key === 'day') return root.bkTbSet('day', value);
    if (key === 'compare') {
      if (value !== 'month' && value !== 'year') root.BK.tbShowOnly = 'all';
      return root.bkTbSet('compare', value);
    }
    if (value !== 'csv') return root.print();
    return root.bkTbExport({ value: 'csv', getAttribute: function () { return 'tb'; } });
  }
  /** once per page box: the picks, the typed day, the tick, and a press anywhere on a line opening its account */
  function wire(body) {
    if (body.tbrWired) return;
    body.tbrWired = true;
    body.addEventListener('change', function (event) {
      var from = event.target;
      if (from.hasAttribute && from.hasAttribute('data-tbr-date') && from.value) root.bkTbSet('day', from.value);
      if (from.hasAttribute && from.hasAttribute('data-tbr-only')) root.bkTbSet('only', from.checked ? 'moved' : 'all');
    });
    body.addEventListener('click', function (event) {
      if (!event.target.closest) return;
      var head = event.target.closest('[data-tbr-sort]');
      if (head) return reorder(body, head.getAttribute('data-tbr-sort'));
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
  function paint(body, read) {
    last = read;
    body.innerHTML = html(read);
    Array.prototype.forEach.call(body.querySelectorAll('[data-on]'), function (button) { button.closest('th').setAttribute('aria-sort', button.getAttribute('data-on')); });
    var box = body.querySelector('.tbr-head');
    root.CBTopRow.bind(box, { pick: pick, remove: function () {} });
    wire(body);
    placeBank(body, read);
  }

  root.CBTbRow = { on: on, prepare: prepare, paint: paint, html: html, pick: pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBTbRow;
})(typeof window !== 'undefined' ? window : globalThis);
