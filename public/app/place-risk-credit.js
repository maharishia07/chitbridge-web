/* app/place-risk-credit.js — the Credit part of Risk & Compliance: its tile says how much is late and from how many customers; the late list below is the page's own.
 * ID        LIB017
 * OWNER     cb-compliance
 * OWNS      the registration 'credit' (switch word "risk-credit"; this file is fetched only when the word is on, books-places.js)
 * CALLED BY app/books-places.js (fetch) · cap-books-risk.js through CBRiskParts (CBRiskParts.add; risk-parts.js is on the page before any part is fetched)
 * FLOW      word on ──▶ this file adds its part ──▶ tile from the credit figures of GET /api/books/risk; body '' keeps the page's late list
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is added or counted here)
 */
'use strict';
(function (root) {
  function tile(ctx) {
    var kind = ctx.kind, say = ctx.say;
    if (kind.state === 'failed') return { big: say.tx('Could not be read'), under: '', bad: false };
    if (kind.late_count === 0) return { big: say.tx('Nothing late'), under: '', bad: false };
    var late = kind.late_count;
    var under = late === 1 ? say.tx('1 customer late') : late ? say.txf('{n} customers late', { n: late }) : '';
    return { big: say.money(kind.amount_minor), under: under, bad: !!under };
  }

  root.CBRiskParts.add({ key: 'credit', order: 1, title: 'Credit', tile: tile, body: function () { return ''; }, above: function (ctx) { return (root.CBRiskDues ? root.CBRiskDues.html('customer', ctx) : '') + (root.CBRiskCalendar ? root.CBRiskCalendar.html(ctx) : ''); } });
})(typeof window !== 'undefined' ? window : globalThis);
