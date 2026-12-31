/* app/books-form.js — THE ONE SWITCH of the books pages' new form (the owner, 25 Dec 2026): is a part of it on, on this device?
 * OWNS      the device key cb_books_form (a comma list of parts) · bookForm(part) · the class bf-<part> on <html> for each part that is on (the CSS of a part hangs under it and nowhere else)
 * CALLED BY the books pages (accounts.html and network.html load it after device-id.js); each part's own code asks bookForm('<part>'); tests/books-form-switch.test.cjs
 * FLOW      cb_books_form (read through cbStoreRead) ──▶ the known parts named in it ──▶ bookForm(part) true, html.bf-<part>
 * THE ANSWERS  no key, or a store that is shut (the one safe read cannot tell them apart) = DEFAULT_PARTS, the one place the default stands · an empty key, "none" or a broken text = all off · a list = exactly that list.
 *           Screen only: it posts nothing and keeps nothing.
 * CARD      14-accounting/books
 * ID        BKS035
 * OWNER     cb-accounting
 * RISK      ui (screen form only; off leaves every page as it was)
 */
'use strict';
(function (root) {
  var KEY = 'cb_books_form';
  var PARTS = ['head', 'plchart', 'ledgerwin', 'ledgergroup', 'bas', 'letters', 'bs', 'daybook', 'ledgerpick', 'findings', 'bankwin',
    'dueslist', 'paylist', 'duesrow', 'plmonths', 'todolist', 'doing', 'newentry', 'periodend', 'daybookrow', 'risk-credit', 'risk-cash', 'risk-operations', 'risk-market', 'risk-compliance', 'shortmenu', 'tbrow', 'ledgerrow',
    'addbank', 'renew', 'risk-calendar', 'firmbank', 'compare', 'bankflow']; /* three words the preview's joins had dropped: their pages could not be switched on */
  /* what a device that never chose gets: the one joined version (the owner, 27 Dec 2026). Not yet for everybody: risk-operations, risk-market. "shortmenu" takes out of the menu what a new page has replaced: Period end's six old entries */
  var DEFAULT_PARTS = ['head', 'plchart', 'ledgerwin', 'ledgergroup', 'bas', 'letters', 'bs', 'daybook', 'ledgerpick', 'findings', 'dueslist', 'paylist', 'plmonths', 'todolist', 'doing', 'newentry',
    'periodend', 'daybookrow', 'ledgerrow', 'tbrow', 'risk-credit', 'risk-cash', 'risk-compliance', 'renew', 'risk-calendar', 'addbank', 'duesrow', 'bankwin', 'compare', 'firmbank', 'bankflow', 'shortmenu'];
  /** the parts this device has switched on: the known words of the saved list */
  function partsOn() {
    if (typeof root.cbStoreRead !== 'function') return [];
    var saved = root.cbStoreRead(KEY, null, { where: 'books-form', root: root });
    if (saved === null) return PARTS.filter(function (part) { return DEFAULT_PARTS.indexOf(part) >= 0; }); /* the classes stand in one order, however chosen */
    var named = String(saved).split(',').map(function (word) { return word.trim(); });
    return PARTS.filter(function (part) { return named.indexOf(part) >= 0; });
  }
  /** is this part of the new form on for this device */
  function bookForm(part) {
    return partsOn().indexOf(part) >= 0;
  }
  root.bookForm = bookForm;
  var page = root.document && root.document.documentElement;
  if (page) partsOn().forEach(function (part) { page.classList.add('bf-' + part); });
})(typeof window !== 'undefined' ? window : globalThis);
