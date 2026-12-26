/* app/place-risk-cash.js — the Cash part of Risk & Compliance: its tile and its table, both from the cash forecast the page read (GET /cashflow) through CBRiskCash.
 * ID        LIB015
 * OWNER     cb-compliance
 * OWNS      the registration 'cash' (switch word risk-cash; this file is fetched only when the word is on, books-places.js)
 * CALLED BY app/books-places.js (fetch) · cap-books-risk.js through CBRiskParts (the registration waits in CBRiskQueue until risk-parts.js loads)
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is worked out here)
 */
'use strict';
(function (root) {
  var read = function (cash) { return cash && !cash.failed ? cash : null; };

  /** the same spell and the same lowest figure the table's head line says */
  function tile(ctx) {
    var cash = read(ctx.data), say = ctx.say;
    if (!cash) return { big: say.tx('Could not be read'), under: '', bad: false };
    var short = root.CBRiskCash.table(cash).short, lowest = cash.lowest || {};
    if (!short) return { big: say.tx('Nothing short'), under: say.txf('lowest {amount}', { amount: say.money(lowest.balance_minor) }), bad: false };
    return { big: say.txf('{amount} short', { amount: say.money(Math.abs(lowest.balance_minor)) }), under: say.txf('from {date}', { date: say.date(short.from) }), bad: true };
  }
  /** the table, what it does not count; or why there is none */
  function body(ctx) {
    var cash = read(ctx.data), say = ctx.say;
    var hint = function (words) { return '<p class="hint">' + say.esc(words) + '</p>'; };
    if (!cash) return hint((ctx.data && ctx.data.failed) || say.tx('The cash figures could not be read'));
    var left = cash.uncounted && cash.uncounted.words;
    return root.CBRiskCash.html(cash, say) + (left ? hint(left) : '') + hint(say.tx('Wages and super are counted only if entered as bills or entries that repeat.'));
  }

  (root.CBRiskQueue = root.CBRiskQueue || []).push({ key: 'cash', order: 2, title: 'Cash', tile: tile, body: body });
})(typeof window !== 'undefined' ? window : globalThis);
