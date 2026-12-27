/* app/sort-heads.js — one column heading that orders a list: a press takes its first order, a second turns it over; a mark says which way (Athi, 27 Dec: the sort is part of the data).
 * OWNS      CBSortHeads.button(spec) · CBSortHeads.next(sort, spec): the heading's button and the order its press asks for
 * CALLED BY books-ledger-window-narrow.js (the ledger window's list and groups); the T-account's headings are to use this file, never a copy of it
 * FLOW      the page's order in force ──▶ button(spec) ──▶ a press sends the next order ──▶ the page orders and draws again
 * RULE      it orders nothing and keeps nothing: the page says the order in force and what a press sends
 * CARD      14-accounting/books
 * ID        CMP033
 * OWNER     cb-finance
 * RISK      ui (read only)
 */
'use strict';
(function (root) {
  var escape = function (text) {
    return root.esc(String(text === null || text === undefined ? '' : text));
  };

  /** the order a press asks for: the first, or the second when the first is in force */
  function next(sort, spec) {
    return sort === spec.first ? spec.second : spec.first;
  }

  /** spec = { sort, first, second, firstMark, secondMark, words, testid, cbsid, cls, press: attributes that carry the press to the page } */
  function button(spec) {
    var mark = spec.sort === spec.first ? ' ' + spec.firstMark : spec.sort === spec.second ? ' ' + spec.secondMark : '';
    return '<button data-cbsid="' + escape(spec.cbsid) + '" type="button" class="' + escape(spec.cls) + '" data-testid="' + escape(spec.testid) + '" data-value="' + escape(next(spec.sort, spec)) + '" ' + spec.press + '>' + escape(spec.words) + mark + '</button>';
  }

  root.CBSortHeads = { button: button, next: next };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBSortHeads;
})(typeof window !== 'undefined' ? window : globalThis);
