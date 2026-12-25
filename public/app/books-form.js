/* app/books-form.js — THE ONE SWITCH of the books pages' new form (the owner, 25 Dec 2026): is a part of it on, on this device?
 * OWNS      the device key cb_books_form (a comma list of parts) · bookForm(part) · the class bf-<part> on <html> for each part that is on (the CSS of a part hangs under it and nowhere else)
 * CALLED BY the books pages (accounts.html and network.html load it after device-id.js); each part's own code asks bookForm('<part>'); tests/books-form-switch.test.cjs
 * FLOW      cb_books_form (read through cbStoreRead) ──▶ the known parts named in it ──▶ bookForm(part) true, html.bf-<part>
 * THE FOUR ANSWERS  no key = DEFAULT_PARTS, the one place the default stands · an empty key or "none" = all off · a list = exactly that list · a blocked store or a broken text = the old page.
 *           Screen only: it posts nothing and keeps nothing.
 * CARD      14-accounting/books
 * ID        BKS031
 * OWNER     cb-accounting
 * RISK      ui (screen form only; off leaves every page as it was)
 */
'use strict';
(function (root) {
  var KEY = 'cb_books_form';
  var PARTS = ['head', 'plchart', 'ledgerwin', 'bas', 'letters', 'bs', 'daybook', 'ledgerpick', 'findings'];
  var DEFAULT_PARTS = ['plchart', 'ledgerwin', 'ledgerpick', 'findings']; /* what a device that never chose gets */
  /** the saved text; null = no key, '' = the store is shut. The one safe read answers both alike, so the store is asked through here and remembers that it answered */
  function savedText() {
    var answered = false;
    var store = { getItem: function (key) { var text = root.localStorage.getItem(key); answered = true; return text; } };
    var saved = root.cbStoreRead(KEY, null, { where: 'books-form', root: { localStorage: store } });
    return saved === null && !answered ? '' : saved;
  }
  /** the parts this device has switched on: the known words of the saved list */
  function partsOn() {
    if (typeof root.cbStoreRead !== 'function') return [];
    var saved = savedText();
    if (saved === null) return DEFAULT_PARTS.slice();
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
