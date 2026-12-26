/* app/cap-readiness-renew.js — Trade readiness opened on ONE paper: the link "?renew=" from the To do and from Risk & Compliance.
 * ID        LIB103
 * OWNER     cb-compliance
 * OWNS      rdRenewAsked()
 * CALLED BY app/cap-readiness.js readinessScreen; loaded first through CAP_WITH.readiness (app.html)
 * FLOW      /app.html?renew=standard|doc|title ──▶ the upload box for exactly that paper ──▶ the address forgets it
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      plain (it opens a box; nothing is saved until the person saves)
 */
'use strict';
/** ?renew=standard|doc|title (To do and Risk & Compliance): the upload box for exactly that paper, once; the address then forgets it */
function rdRenewAsked() {
  var ask = /[?&]renew=([^&#]+)/.exec(location.search);
  if (!ask) return;
  var paper = decodeURIComponent(ask[1]).split('|');
  history.replaceState(null, '', location.pathname + location.hash);
  UI.readiness = UI.readiness || { clearances: [{ standard: paper[0], doc: paper[1], title: paper[2] }] };
  setTimeout(gatherReadiness, 0, paper[0], paper[1]);
}
