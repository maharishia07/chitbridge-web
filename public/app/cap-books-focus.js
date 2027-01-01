/**
 * cap-books-focus.js - the Books screens that open in a Focus popup (ACC-472): Bank home, Ledgers (tree + entries), Trial balance, Day book, Profit and loss, Balance sheet, How we are doing, Receivables, Payables, Dues, Tax close & pay (W6-20, ACC-498).
 *
 * ID        CMP069
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      which boxes of the Accounts page CBFocusPop.mark makes poppable · the resolver that opens a ledger line (a drill button) ON TOP of the popup it was pressed in
 * CALLED BY accounts-start.js (loadFocusPopups, the Accounts page) · app.html (the books capability loads this half with it); it brings sheet-keys.js and focus-pop.js itself
 * FLOW      page paints a box → CBFocusPop adds the Focus button → press → popup; press a ledger name inside it → that ledger's newest entries in a second popup on top
 * CARD      14-accounting/books
 */
(function (root) {
  'use strict';
  var HELPERS = [['sheet-keys', 'CBSheetKeys'], ['focus-pop-frame', 'CBFocusFrame'], ['focus-pop', 'CBFocusPop']];
  /** the three helper files, once, in order (app.html loads capabilities lazily; accounts.html already has them and this does nothing there) */
  function helpers(done, at) {
    at = at || 0;
    if (at >= HELPERS.length || root.CBFocusPop) return done();
    if (root[HELPERS[at][1]]) return helpers(done, at + 1);
    var node = root.document.createElement('script');
    node.src = '/app/' + HELPERS[at][0] + '.js?v=' + (typeof CB_BUILD !== 'undefined' ? CB_BUILD : '');
    node.onload = function () { helpers(done, at + 1); };
    root.document.head.appendChild(node);
  }
  /** the line under a ledger popup that holds fewer lines than the ledger has: the server's total, never counted here ('' when the popup holds them all) */
  root.CBFocusLedger = {
    cutNote: function (reply) {
      var held = ((reply && reply.lines) || []).length, total = Number(reply && reply.total);
      if (!held || !(total > held)) return '';
      return '<div class="sub" data-testid="focus-ledger-cut">' + root.esc(root.txf('The newest {n} of {m} entries. Open the ledger for all of them.', { n: held, m: total })) + '</div>';
    }
  };
  /** bookForm('ledgerwin'): the ledger box's button opens the ledger's own window (books-ledger-window.js) for the ledger and period on screen; a party's statement keeps the popup */
  function ledgerWindow(page) {
    if (typeof page.bookForm !== 'function' || !page.bookForm('ledgerwin') || !page.CBFocusPop.takeOver) return;
    if (page.CBLate) page.CBLate.file('books-ledger-window.js', 'CBLedgerWindow').catch(function (failure) { if (typeof page.cbQuiet === 'function') page.cbQuiet('ledger window file', failure); /* said by the loader; the large button then does nothing new */ });
    page.CBFocusPop.takeOver('#lt_pane', 'Open this ledger large', function (button) {
      var chosen = page.BK && page.BK.lt && page.BK.lt.sel;
      if (!chosen || chosen.party || !page.CBLedgerWindow) return false;
      var range = page.bkRange('lg');
      page.CBLedgerWindow.open(chosen.code, range.from, range.to, button);
      return true;
    });
  }
  var TABS = { tb: 'Trial balance', daybook: 'Day book', pl: 'Profit and loss', bs: 'Balance sheet', overview: 'How we are doing', receivables: 'Receivables', payables: 'Payables', dues: 'Dues', gstclose: 'Tax close & pay' }; /* W6-20: every statement box of the journey opens large too */
  /** a word as the screen's language says it */
  function said(text) {
    return root.tx ? root.tx(text) : text;
  }
  helpers(wire);
  /** tell the popup which boxes of the Books page open large, and what they are called */
  function wire() {
  if (!root.CBFocusPop) return;
  root.CBFocusPop.mark('#lt_tree', said('Ledgers'));
  root.CBFocusPop.mark('#lt_pane', said('Ledger entries'));
  ledgerWindow(root);
  if (root.CBSheetTab) root.CBSheetTab.books();
  /* the body of the Books page is one box for every tab: only these tabs are poppable, the title follows the tab */
  root.CBFocusPop.mark('#bk_body', function () {
    var tab = root.BK && root.BK.tab;
    var own = { pl: 'plm', bs: 'bsp', daybook: 'dbd' }[tab];
    if (root.document.querySelector('[data-testid=bkd-large], [data-testid=duesrow-large]')) return ''; /* the drawn reports and the dues pages carry it in the one top (CBPageTop) */
    if (own && root.document.querySelector('[data-testid="' + own + '-large"]')) return ''; /* the new Profit and loss, Balance sheet and Day book have the button in their own row: no second, floating one */
    return TABS[tab] ? said(TABS[tab]) : '';
  });
  /** a ledger's name pressed inside a popup: its newest entries (the same read and the same drawing as the line that opens below it) in a popup on top */
  root.CBFocusPop.item(function (el) {
    var onclick = el.getAttribute && el.getAttribute('onclick'),
      found = onclick && /^bkDrillToggle\(this,'([^']*)','([^']*)','([^']*)','([^']*)','([^']*)'\)/.exec(onclick);
    if (!found || typeof root.api !== 'function' || typeof root.bkDrillBody !== 'function') return null;
    var code = found[1], from = found[2], to = found[3];
    return (typeof root.bkDrillReadAll === 'function' ? root.bkDrillReadAll(code, from, to) : root.api('booksLedger', { params: { account: code }, query: { from: from, to: to, limit: 10, order: 'desc' } })).then(function (reply) {
      var name = reply && reply.account && reply.account.name;
      return { title: code + (name ? ' · ' + name : ''), html: root.bkDrillBody(code, reply, from, to, found[4], found[5], null) };
    });
  });
  /** "Open all" pressed inside a popup: the ledger's entries (newest 50) in a popup on top, so the page behind stays where it is */
  root.CBFocusPop.item(function (el) {
    var onclick = el.getAttribute && el.getAttribute('onclick'),
      found = onclick && /^bkOpenLedgerIn\('([^']*)','([^']*)','([^']*)'/.exec(onclick);
    if (!found || typeof root.api !== 'function' || typeof root.bkMoney !== 'function') return null;
    var code = found[1];
    return root.api('booksLedger', { params: { account: code }, query: { from: found[2], to: found[3], limit: 50, order: 'desc' } }).then(function (reply) {
      var rows = (reply.lines || []).map(function (line) {
        return '<div style="display:flex;gap:10px;justify-content:space-between"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + root.esc(root.bkDate(line.date) + ' · ' + (line.what || '')) + '</span><span class="num" style="white-space:nowrap">' + root.esc(root.bkMoney(line.dr_minor ? line.dr_minor : line.cr_minor, reply.currency)) + ' ' + root.esc(said(line.dr_minor ? 'Dr' : 'Cr')) + '</span></div>';
      });
      var cut = root.CBFocusLedger.cutNote(reply);
      return { title: code + (reply.account && reply.account.name ? ' · ' + reply.account.name : ''), html: (rows.length ? rows.join('') + cut : '') || root.bkDrillBody(code, reply, found[2], found[3], '', '', null) /* no lines: the line below says it in the one sentence the page already has */ };
    });
  });
  }
})(typeof window !== 'undefined' ? window : globalThis);
