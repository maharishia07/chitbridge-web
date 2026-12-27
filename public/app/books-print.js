/* app/books-print.js — THE ONE paper form of a books statement (the owner, 25 Dec 2026), behind the part 'head' of bookForm: trial balance, profit and loss and balance sheet.
 * OWNS      the print sheet (business, statement and day, tax number and basis, currency — repeated on every page — then every row of the table on screen, its total once at the end) · when it is built and removed
 * CALLED BY accounts.html loads it after cap-books.js and books-bs-form.js; the browser's beforeprint calls it, so Ctrl+P, the menu's Print and Export → "Print or save as PDF" (window.print) all pass here
 * FLOW      the table on screen ──▶ its own cells' text ──▶ #bk_print_sheet ──▶ print ──▶ removed
 * ⭐ NOTHING IS WORKED OUT, READ OR CHANGED ON A FIGURE: paper says what the screen says. Part off = nothing is registered and the page prints as before. A print that has its own sheet (bank statement, return, chit) is left alone.
 * CARD      14-accounting/books
 * ID        BKS034
 * OWNER     cb-accounting
 * RISK      ui (paper form only)
 */
'use strict';
(function (root) {
  if (!root.document) return;
  var printing = typeof root.bookForm === 'function' && root.bookForm('head'); /* the print sheet is the part; the sheet for the arrow's tab (sheet-tab.js) is always there */
  var doc = root.document, SHEET = 'bk_print_sheet', OTHER_SHEETS = ['brs-printing', 'ret-printing', 'cs-open'];
  var facts = { owner: null, answer: null };
  var STYLE = '#bk_print_sheet{display:none}@media print{' +
    'html:has(body.bk-printing),body.bk-printing{height:auto!important;min-height:0!important;overflow:visible!important;display:block!important;background:none!important;margin:0!important;padding:0!important}' +
    'body.bk-printing>*{display:none!important}body.bk-printing>#bk_print_sheet{display:block!important;color-scheme:light;color:CanvasText;font-size:10px}' +
    '#bk_print_sheet table{width:100%;border-collapse:collapse}#bk_print_sheet thead{display:table-header-group}#bk_print_sheet tr{break-inside:avoid;page-break-inside:avoid}' +
    '#bk_print_sheet th,#bk_print_sheet td{padding:2px 4px;border-bottom:1px dotted;text-align:left;vertical-align:baseline}#bk_print_sheet .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}' +
    '#bk_print_sheet th.top{border:0;padding:0 0 1px;font-weight:400}#bk_print_sheet th.top.name{font-size:14px;font-weight:700}#bk_print_sheet th.top.title{font-size:12px;font-weight:700}' +
    '#bk_print_sheet th.top.warn{font-weight:700;border:1px solid;padding:3px 4px}' +
    '#bk_print_sheet tr.cols th{border-bottom:1px solid;padding-top:6px}#bk_print_sheet tr.strong td{font-weight:700}#bk_print_sheet tr.total td{border-top:1px solid}}';

  /** one cell's words as the screen says them: the drill arrow and the change dot are not for paper */
  function cellWords(cell) {
    var copy = cell.cloneNode(true);
    Array.prototype.forEach.call(copy.querySelectorAll('select,input,style,script,.bk-ex,.tbr-bank,.tbr-sort [aria-hidden]'), function (node) { node.remove(); });
    Array.prototype.forEach.call(copy.querySelectorAll('.bk-note,div,br,small'), function (node) { node.insertAdjacentText('beforebegin', ' '); });
    return String(copy.textContent || '').replace(/[▸▾●]/g, '').replace(/\s+/g, ' ').trim();
  }
  /** one row of the screen's table as a row of paper */
  function paperRow(row, total) {
    var cells = Array.prototype.map.call(row.cells, function (cell) {
      var words = cellWords(cell), tag = cell.tagName === 'TH' ? 'th' : 'td';
      return '<' + tag + (cell.colSpan > 1 ? ' colspan="' + cell.colSpan + '"' : '') + (cell.classList.contains('num') ? ' class="n"' : '') + '>' + root.esc(words) + '</' + tag + '>';
    }).join('');
    var strong = total || /(^| )bk-(tot|sub|sec|grp)( |$)/.test(row.className);
    return '<tr class="' + (strong ? 'strong' : '') + (total || /(^| )bk-tot( |$)/.test(row.className) ? ' total' : '') + '">' + cells + '</tr>';
  }
  var TB_SAYS = [['tb-balanced'], ['tbr-noopen']], BS_SAYS = [['bsf-unbalanced', 'bsp-verdict', 'bs-balanced']], MONTHS_SAY = [['bsp-verdict', 'bsf-unbalanced', 'bs-balanced']];
  /** what the statement's own screen says is wrong or missing, in the screen's words ('' when all is well): read off the page, nothing is worked out again. Each list: the first mark that speaks wins */
  function screenSays(body, marks) {
    var said = (marks || []).map(function (names) {
      for (var at = 0; at < names.length; at++) {
        var mark = '[data-testid="' + names[at] + '"]';
        var node = body.querySelector(mark) || (doc.querySelector && doc.querySelector(mark)); /* the verdict may stand on the page's title line */
        var words = node && node.getAttribute && node.getAttribute('data-testid') === names[at] ? String(node.textContent || '').trim() : '';
        if (words) return words.charAt(0) === '\u2713' ? '' : words;
      }
      return '';
    });
    return said.filter(Boolean).join(' \u00b7 ');
  }
  /** the profit and loss on screen (its table, its own range), or null */
  function profitOnScreen(body) {
    var table = body.querySelector('[data-testid="pl-cols-table"],[data-testid="pl-table"]'), reply = (root.BK || {}).plLast;
    if (!table || !reply) return null;
    var period = reply.period || {};
    return { table: table, name: root.tx('Profit and loss'), when: root.bkSpan(reply.from, period.through || reply.to), currency: reply.currency };
  }
  /** the balance sheet's month table: from its first month with books to its last */
  function monthsOnScreen(months, sheetReply) {
    var heads = months.tHead.rows[0].cells;
    return { table: months, says: MONTHS_SAY, name: root.tx('Balance sheet'), when: cellWords([].slice.call(heads, 1, -1).filter(function (head) { return !head.getAttribute('data-before'); })[0] || heads[1]) +' ' + root.tx('to') + ' ' + cellWords(heads[heads.length - 2]), currency: sheetReply.currency };
  }
  /** a chart stands over a hidden sheet */
  function sheetHidden(table) {
    var pane = table && table.closest && table.closest('.bk-scroll');
    return !!(pane && pane.style && pane.style.display === 'none');
  }
  /** the trial balance on screen; null when it is not drawn */
  function trialOnScreen(body) {
    var total = body.querySelector('[data-testid="tb-dr"]'), books = root.BK || {}, reply = books.tbLast;
    if (total && reply && total.closest('table')) return { table: total.closest('table'), says: TB_SAYS, name: root.tx('Trial balance'), day: root.bkShownAsAt(reply), currency: reply.currency };
    return null;
  }
  /** the statement on screen: its table, its name and its day; null when neither statement is drawn */
  function onScreen() {
    var body = doc.getElementById('bk_body');
    if (!body) return null;
    var table = body.querySelector('[data-testid="bs-table"]');
    var sheetReply = table && root.cbBsForm && root.cbBsForm.lastReply(); /* the balance sheet's day and currency: books-bs-form.js keeps them */
    var months = body.querySelector('[data-testid="bs-months-table"]');
    if (months && sheetReply) return monthsOnScreen(months, sheetReply);
    if (sheetHidden(table)) return null; /* the screen is printed, never the sheet behind the chart */
    if (sheetReply) return { table: table, says: BS_SAYS, name: root.tx('Balance sheet'), day: root.bkBsShownDay(sheetReply), currency: sheetReply.currency };
    var profitAndLoss = profitOnScreen(body);
    if (profitAndLoss) return profitAndLoss;
    return trialOnScreen(body);
  }
  /** the business the books belong to, by the books' one name helper */
  function business() {
    return String((root.CBBooksActing && root.CBBooksActing.booksName()) || '');
  }
  /** whose books these are, as the paper says it: the business's name and its tax line ('' until read); the one answer for every printed statement and return */
  function whose() {
    var owner = business();
    return { name: owner, facts: owner && facts.owner === owner && facts.answer ? root.CBTaxReg.bandWords(facts.answer, true) : '' }; /* worded at print time: the number is spaced once the country's pack is in */
  }
  /** the whole sheet as HTML: the four top lines sit in the head, so every page repeats them */
  function sheetHTML(page) {
    var head = page.table.tHead, body = [], totals = [];
    Array.prototype.forEach.call(page.table.rows, function (row) {
      if (head && row.parentNode === head) return;
      if (row.style.display === 'none' || row.hidden) return;
      var isTotal = row.parentNode.tagName === 'TFOOT';
      (isTotal ? totals : body).push(paperRow(row, isTotal));
    });
    var columns = head && head.rows[0] ? head.rows[0].cells.length : 2;
    var top = function (cls, words) { return words ? '<tr><th class="top ' + cls + '" colspan="' + columns + '">' + root.esc(words) + '</th></tr>' : ''; };
    var heads = head && head.rows[0] ? paperRow(head.rows[0], false).replace('<tr class="', '<tr class="cols ') : '';
    var owner = whose();
    return (columns > 8 ? '<style>@page{size:A4 landscape;margin:10mm}</style>' : '<style>@page{size:A4 portrait;margin:12mm}</style>') +
      '<table><thead>' + top('name', owner.name) + top('title', page.when ? page.name + ' ' + page.when : page.name + ' ' + root.tx('as at') + ' ' + root.bkDate(page.day)) +
      top('facts', owner.facts) + top('currency', root.bkAmountsIn(page.currency)) + top('warn', screenSays(doc.getElementById('bk_body'), page.says)) + heads + '</thead><tbody>' + body.join('') + totals.join('') + '</tbody></table>';
  }
  /** take the sheet away */
  function clear() {
    var sheet = doc.getElementById(SHEET);
    if (sheet) sheet.remove();
    doc.body.classList.remove('bk-printing');
  }
  /** build the sheet for the statement on screen, just before the browser draws the paper */
  function build() {
    clear();
    if (OTHER_SHEETS.some(function (name) { return doc.body.classList.contains(name); })) return;
    var page = onScreen();
    if (!page) return;
    var sheet = doc.createElement('div');
    sheet.id = SHEET;
    sheet.setAttribute('data-testid', 'bk-print-sheet');
    sheet.innerHTML = sheetHTML(page);
    doc.body.appendChild(sheet);
    doc.body.classList.add('bk-printing');
  }
  /** the tax number and basis, read while the page is used (a print cannot wait): the registration's one read and one wording (tax-registration.js) */
  function keepFacts() {
    var body = doc.getElementById('bk_body');
    if (!root.CBTaxReg || !body || !business()) return; /* asked while the statement is still loading, so a print in its first second carries them */
    var owner = business();
    if (facts.owner === owner) return;
    facts = { owner: owner, answer: null };
    return root.CBTaxReg.readAnswer().then(function (answer) {
      if (facts.owner === owner && answer) facts.answer = answer;
      else if (facts.owner === owner) root.setTimeout(function () { if (facts.owner === owner) facts.owner = null; }, 5000); /* a failed read is asked again, not at every redraw */
    });
  }
  /** the statement on screen as { title, html }, for a tab of its own (sheet-tab.js); null on any other view */
  function sheet() {
    var page = onScreen();
    return page ? { title: page.name + ' ' + whose().name, html: sheetHTML(page) } : null;
  }
  /** paper: the style, the browser's print, and the facts kept ready for it */
  function paper() {
    var style = doc.createElement('style');
    style.textContent = STYLE;
    doc.head.appendChild(style);
    root.addEventListener('beforeprint', build);
    root.addEventListener('afterprint', clear);
    if (typeof root.MutationObserver === 'function') new root.MutationObserver(keepFacts).observe(doc.body || doc.documentElement, { childList: true, subtree: true });
    root.CBBooksPrint = { build: build, clear: clear, whose: whose };
  }
  if (printing) paper();
  if (root.CBBooksActing) root.CBBooksActing.onClear(function () { facts = { owner: null, answer: null }; }); /* one client's facts never print on another's books */
  /** the line a window says whose it is by: "business · words and day · currency"; a part that is not known is left out */
  function line(words, currency) {
    return [business(), words, currency].filter(Boolean).join(' · ');
  }
  root.CBBooksSheet = { sheet: sheet, whose: whose, line: line, read: keepFacts };
})(typeof window !== 'undefined' ? window : globalThis);
