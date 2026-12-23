/**
 * cap-trail.js — the trail of steps over a sheet that hides the band: Practice › <client> › <the screen on show> › deeper steps (a ledger, an entry).
 *
 * ID        CMP091
 * OWNER     cb-accounting
 * RISK      none (display only: nothing is read from the server and nothing is computed)
 * OWNS      CBTrail.html(deeper) → the one small nav ('' outside a client's books)
 * CALLED BY books-grant-drill.js (the auditor's ledger and entry sheets)
 * FLOW      the client = CBBooksActing.current(); the screen = the page's own breadcrumb (#ba_screen); the deeper steps are given by the sheet; the last step is the current one
 * CARD      14-accounting/ACC-358-AUDIT-MARKERS-REQUIREMENT
 */
(function (root) {
  'use strict';
  function words(text) { return typeof root.tx === 'function' ? root.tx(text) : text; }
  function escapeText(text) { return typeof root.esc === 'function' ? root.esc(text) : String(text); }
  /** the steps from the practice to where the person is; the owner's own books have no trail */
  function html(deeper) {
    var acting = root.CBBooksActing && root.CBBooksActing.current();
    if (!acting || !root.CBBooksActing.isFirm()) return ''; /* the one seat question (isFirm), never a role typed here */
    var node = root.document && root.document.getElementById('ba_screen'), screen = node ? node.textContent : '';
    var steps = [words('Practice'), (acting.store && acting.store.name) || '', screen].concat(deeper || []).filter(Boolean);
    return '<nav class="ba-trail" data-testid="ba-trail" aria-label="' + escapeText(words('Where you are')) + '" style="font-size:var(--fs-1,13px);color:var(--grey,#667);margin:0 0 6px">' + steps.map(function (step, at) {
      return at === steps.length - 1 ? '<b aria-current="page" data-testid="ba-trail-now">' + escapeText(step) + '</b>' : '<span>' + escapeText(step) + '</span> <span aria-hidden="true">›</span> ';
    }).join('') + '</nav>';
  }
  root.CBTrail = { html: html };
})(typeof window !== 'undefined' ? window : globalThis);
