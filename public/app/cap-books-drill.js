/* cap-books-drill.js — the entries under a statement figure (ACC-497b, moved out of cap-books.js 22 Dec 2026): a click on a P&L / Balance sheet / Trial balance line opens EVERY entry of that ledger for the period, page after page, with the server's own balance as the total line.
 * ID        BKS007
 * OWNER     cb-accounting
 * RISK      none (display only: every figure is the server's; nothing is added here)
 * CARD      14-accounting/books-reports-drill
 * OWNS      bkDrillToggle (open or close the entries under a row) · bkDrillReadAll (all pages of one ledger, by the server's cursor) · bkDrillMembers · bkDrillMemberHTML · bkDrillFigure (the figure clicked: P&L movement, else the balance) · bkDrillBody (one ledger's entries and its total line)
 * CALLED BY the onclick of bkDrillLink in cap-books.js · cap-books-focus.js (bkDrillBody) · tests/acc497b-drill-sum-1222.test.cjs; loaded by accounts-start.js
 * FLOW      click → bkDrillReadAll(account) pages with limit + after=next until none left → bkDrillBody paints the entries and "All N entries make this figure · balance X" (the ledger's own closing_minor, so the entries and the figure agree); "Open all" goes on to the Ledgers page, Back returning here
 * FIT       the block is at most one screen wide and sticks to the left of the report's own scroll, so at 390 an entry's amount (flex:none, never shrinks) stays on screen while its text ellipsizes
 * ⭐ ONE FIGURE: the total is the figure the clicked line shows (P&L: closing less opening by CBMoney.diffMinor; Balance sheet and Trial balance: the server's closing_minor); the running sum of the lines is the server's running_minor (oldest first), never worked out here.
 */
'use strict';
/** every page of one ledger for the period, oldest first, joined into ONE reply (lines in order, total and closing from the first read); at most BK_ALL_PAGES pages, then "next" stays set and the total line says so */
async function bkDrillReadAll(account, from, to) {
  var reply = await api('booksLedger', { params: { account: account }, query: { from: from, to: to, limit: BK_PAGE } });
  for (var pages = 1; reply.next && pages < BK_ALL_PAGES; pages++) {
    var more = await api('booksLedger', { params: { account: account }, query: { from: from, to: to, limit: BK_PAGE, after: reply.next } });
    reply.lines = (reply.lines || []).concat(more.lines || []);
    reply.next = more.next;
  }
  return reply;
}
/** open or close the entries of one ledger under its row: every entry (page after page), then the total line */
async function bkDrillToggle(btn, code, from, to, fromTab, label) {
  var row = btn.closest('tr'),
    next = row && row.nextElementSibling;
  if (bkDrillLarge(btn, code, from, to, fromTab)) return;
  if (next && next.getAttribute('data-drill') === code) {
    next.remove();
    btn.setAttribute('aria-expanded', 'false');
    return;
  }
  btn.setAttribute('aria-expanded', 'true');
  var td = document.createElement('td');
  td.colSpan = row.cells.length;
  td.innerHTML = '<span style="color:var(--grey);font-size:var(--fs-1)">' + esc(tx('Reading the entries…')) + '</span>';
  var tr = document.createElement('tr');
  tr.setAttribute('data-drill', code);
  tr.appendChild(td);
  row.parentNode.insertBefore(tr, row.nextSibling);
  try {
    var members = bkDrillMembers(btn, code);
    var replies = await Promise.all(members.map(function (member) { return bkDrillReadAll(member.code, from, to).catch(function (failure) { return { failed: bkErr(failure) }; }); /* one member's failed read never blanks the other */ }));
    td.innerHTML = members.map(function (member, position) { return bkDrillBody(member.code, replies[position], from, to, fromTab, label, members.length > 1 ? member : null); }).join('');
    bkDrillShow(tr);
  } catch (failure) {
    td.innerHTML = '<span class="pe-bad">' + bkErr(failure) + '</span>';
  }
}
/** REP-86: with the ledger window on, a line opens it at once on the statement's own period, with the line's own figure to be held against the entries; a netted line (two ledgers) keeps the list under it */
function bkDrillLarge(btn, code, from, to, fromTab) {
  if (typeof bookForm !== 'function' || !(bookForm('ledgerwin') || bookForm('plmonths')) || !window.CBLedgerWindow || bkDrillMembers(btn, code).length > 1) return false;
  var said = btn.getAttribute('data-minor');
  window.CBLedgerWindow.open(code, from, to, btn, { tab: fromTab, minor: said === null ? null : Number(said) });
  return true;
}
/** LW25-07: a line opened low in the pane brings its box and figure line into sight (only where the entries have a box of their own: on a phone the page is left where it is) */
function bkDrillShow(row) {
  var box = row.querySelector && row.querySelector('.bk-drill-lines');
  if (box && window.getComputedStyle && window.getComputedStyle(box).maxHeight !== 'none') row.scrollIntoView({ block: 'nearest' });
}
/** NOPR9 R5#7a: the ledgers a drill opens: the line's own, or (a netted line) each ledger that makes it up, the server's own net_of pair; one ledger when the line is one */
function bkDrillMembers(btn, code) {
  try {
    var named = JSON.parse(btn.getAttribute('data-members') || 'null');
    if (Array.isArray(named) && named.length > 1) return named;
  } catch (failure) { if (window.cbQuiet) window.cbQuiet('drill:members', failure); /* a damaged attribute: the line's own ledger is read */ }
  return [{ code: code }];
}
/** the line a netted member of a drill says first: its code and name, and its own closing balance */
function bkDrillMemberHTML(code, ledgerReply, member, currency) {
  return '<div data-testid="drill-member-' + esc(code) + '"><b>' + esc(code + ' · ' + (member.name || ledgerReply.account && ledgerReply.account.name || '')) + '</b> · ' + esc(tx('balance')) + ' ' + esc(bkDrCr(ledgerReply.closing_minor, currency)) + '</div>';
}
/** the figure the entries make, as the line that was clicked shows it: a Profit and loss line is the period's MOVEMENT (closing less opening, the one money helper), a Balance sheet or Trial balance line the balance as at the end; { words, minor } */
function bkDrillFigure(ledgerReply, fromTab, currency) {
  if (fromTab !== 'pl') return { words: 'balance', minor: ledgerReply.closing_minor };
  return { words: 'movement in the period', minor: window.CBMoney.diffMinor(Number(ledgerReply.closing_minor || 0), Number(ledgerReply.opening_minor || 0), currency) };
}
/** LW25-06: the entries stand in a box of their own that scrolls (accounts-page.css .bk-drill-lines, desktop widths on screen; print and phone show every line in the page): named and focusable for the keyboard */
function bkDrillLinesOpen(code, ledgerReply) {
  var name = ledgerReply.account && ledgerReply.account.name;
  return '<div class="bk-drill-lines" role="region" tabindex="0" aria-label="' + esc(tx('Entries') + ' · ' + code + (name ? ' ' + name : '')) + '" data-testid="drill-lines-' + esc(code) + '">';
}
/** one ledger's entries under a line: its carried opening words, its newest ten, "Open all"; a member of a netted line also says its own balance, so the members read against the line */
function bkDrillBody(code, ledgerReply, from, to, fromTab, label, member) {
  if (ledgerReply.failed) return '<div class="pe-bad" data-testid="drill-failed-' + esc(code) + '">' + esc(code) + ' · ' + ledgerReply.failed + '</div>';
  {
    var currency = ledgerReply.currency,
      lines = ledgerReply.lines || [],
      total = ledgerReply.total != null ? ledgerReply.total : lines.length,
      carriedWords = bkCarriedWords(ledgerReply.carried, currency),
      figure = bkDrillFigure(ledgerReply, fromTab, currency);
    return (
      '<div style="padding:4px 0 8px 16px;font-size:var(--fs-1);position:sticky;left:0;max-width:calc(100vw - 56px);box-sizing:border-box" data-testid="drill-' + esc(code) + '">' +
      (member ? bkDrillMemberHTML(code, ledgerReply, member, currency) : '') +
      (carriedWords ? '<div data-testid="drill-carried-' + esc(code) + '">' + esc(carriedWords) + '</div>' : '') +
      (lines.length
        ? bkDrillLinesOpen(code, ledgerReply) + lines
            .map(function (entry, position) {
              return (
                '<div style="display:flex;gap:10px;justify-content:space-between;min-width:0"><button data-cbsid="SCR013-B01" type="button" class="bk-dl" data-testid="drill-line-' + esc(code) + '-' + position + '" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:start;min-width:0" onclick="bkOpenLedgerIn(\'' + escJs(code) + '\',\'' + escJs(from) + '\',\'' + escJs(to) + '\',\'' + escJs(fromTab) + '\',\'' + escJs(label) + '\',\'' + escJs(entry.entry_id || '') + '\',\'' + escJs(entry.entry_no || '') + '\')">' +
                esc(bkDate(entry.date)) + ' · ' + bkDrillEntryNo(entry) + esc(entry.what || '') + '</button><span class="num" style="white-space:nowrap;flex:none">' + esc(bkMoney(entry.dr_minor ? entry.dr_minor : entry.cr_minor, currency)) + ' ' + esc(tx(entry.dr_minor ? 'Dr' : 'Cr')) + '</span></div>'
              );
            })
            .join('') + '</div>'
        : '<span style="color:var(--grey)">' + esc(tx('No entries in this period')) + '</span>') +
      (total > 0 ? '<div style="margin-top:4px"><button data-cbsid="SCR013-B01" type="button" class="bk-dl" data-testid="drill-all-' + esc(code) + '" onclick="bkOpenLedgerIn(\'' + escJs(code) + '\',\'' + escJs(from) + '\',\'' + escJs(to) + '\',\'' + escJs(fromTab) + '\',\'' + escJs(label) + '\')">' +
        esc(txn('Open the {count} entry ▸', 'Open all {count} entries ▸', total, { count: total })) + '</button></div>' : '') +
      (total > 0 ? '<div data-testid="drill-total-' + esc(code) + '" style="margin-top:4px;font-weight:600">' + esc(txn('The {count} entry makes this figure', 'All {count} entries make this figure', total, { count: total })) + ' · ' + esc(tx(figure.words)) + ' ' + esc(bkDrCr(figure.minor, currency)) + (ledgerReply.next ? ' · ' + esc(tx('more entries are in the ledger itself')) : '') + '</div>' : '') +
      '</div>'
    );
  }
}
