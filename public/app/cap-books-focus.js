/**
 * cap-books-focus.js - the Books screens that open in a Focus popup (ACC-472): Bank home, Ledgers (tree + entries), Trial balance, Day book.
 *
 * OWNS      which boxes of the Accounts page CBFocusPop.mark makes poppable · the resolver that opens a ledger line (a drill button) ON TOP of the popup it was pressed in
 * CALLED BY accounts.html (after cap-books.js and focus-pop.js)
 * FLOW      page paints a box → CBFocusPop adds the Focus button → press → popup; press a ledger name inside it → that ledger's newest entries in a second popup on top
 * CARD      14-accounting/books
 */
(function (root) {
  'use strict';
  if (!root.CBFocusPop) return;
  var TABS = { tb: 'Trial balance', daybook: 'Day book' };
  function said(text) {
    return root.tx ? root.tx(text) : text;
  }
  root.CBFocusPop.mark('#bk_stmts', said('Bank home'));
  root.CBFocusPop.mark('#lt_tree', said('Ledgers'));
  root.CBFocusPop.mark('#lt_pane', said('Ledger entries'));
  /* the body of the Books page is one box for every tab: only these tabs are poppable, the title follows the tab */
  root.CBFocusPop.mark('#bk_body', function () {
    var tab = root.BK && root.BK.tab;
    return TABS[tab] ? said(TABS[tab]) : '';
  });
  /** a ledger's name pressed inside a popup: its newest entries (the same read and the same drawing as the line that opens below it) in a popup on top */
  root.CBFocusPop.item(function (el) {
    var onclick = el.getAttribute && el.getAttribute('onclick'),
      found = onclick && /^bkDrillToggle\(this,'([^']*)','([^']*)','([^']*)','([^']*)','([^']*)'\)/.exec(onclick);
    if (!found || typeof root.api !== 'function' || typeof root.bkDrillBody !== 'function') return null;
    var code = found[1], from = found[2], to = found[3];
    return root.api('booksLedger', { params: { account: code }, query: { from: from, to: to, limit: 10, order: 'desc' } }).then(function (reply) {
      var name = reply && reply.account && reply.account.name;
      return { title: code + (name ? ' · ' + name : ''), html: root.bkDrillBody(code, reply, from, to, found[4], found[5], null) };
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
