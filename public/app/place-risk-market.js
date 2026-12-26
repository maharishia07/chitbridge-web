/* app/place-risk-market.js — the Market part of Risk & Compliance: items that cost more to buy while the selling price has not caught up. Until the server sends them it says so.
 * ID        LIB019
 * OWNER     cb-compliance
 * OWNS      the registration 'market' (switch word risk-market; this file is fetched only when the word is on, books-places.js)
 * CALLED BY app/books-places.js (fetch) · cap-books-risk.js through CBRiskParts (the registration waits in CBRiskQueue until risk-parts.js loads)
 * FLOW      word on ──▶ this file waits in CBRiskQueue ──▶ the market figures of GET /api/books/risk (none yet: "not ready yet"), else one row an item
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is added or worked out here)
 */
'use strict';
(function (root) {
  var cell = function (words, classes) { return '<td' + (classes ? ' class="' + classes + '"' : '') + '>' + words + '</td>'; };
  var found = function (ctx) { var market = ctx.kind.market; return market && market.state === 'ok' ? market : null; };
  /** what there is to say when there are no rows */
  function none(ctx) {
    var market = ctx.kind.market;
    if (ctx.kind.state === 'failed') return 'Could not be read';
    if (!market) return 'Not ready yet';
    return market.state === 'not_for_login' ? 'Not shown to this login' : 'Nothing found';
  }
  function tile(ctx) {
    var say = ctx.say, market = found(ctx);
    if (!market) return { big: say.tx(none(ctx)), under: '', bad: false };
    var under = market.items_count === 1 ? say.tx('less a month, 1 item') : say.txf('less a month, {n} items', { n: market.items_count });
    return { big: say.money(market.less_a_month_minor), under: under, bad: true };
  }
  function row(item, say) {
    return '<tr>' + cell(say.esc(item.name)) + cell(say.esc(say.money(item.paid_minor)), 'num') + cell(say.esc(say.money(item.pay_now_minor)), 'num') +
      cell(say.esc(say.money(item.sell_minor)), 'num') + cell(say.esc(say.money(item.less_a_month_minor)), 'num rk-neg') + '</tr>';
  }
  /** no rows: '' and the page's own words stand */
  function body(ctx) {
    var say = ctx.say, market = found(ctx);
    if (!market) return '';
    var head = [['Item', ''], ['You paid', 'num'], ['You pay now', 'num'], ['You sell at', 'num'], ['Less a month', 'num']].map(function (col) { return '<th class="' + col[1] + '">' + say.esc(say.tx(col[0])) + '</th>'; }).join('');
    var more = market.more ? '<p class="hint">' + say.esc(say.txf('{n} more items', { n: market.more })) + '</p>' : '';
    return '<div class="rk-cash-wrap"><table class="rk-cash"><thead><tr>' + head + '</tr></thead><tbody>' + market.items.map(function (item) { return row(item, say); }).join('') + '</tbody></table></div>' + more;
  }

  (root.CBRiskQueue = root.CBRiskQueue || []).push({ key: 'market', order: 4, title: 'Market', tile: tile, body: body });
})(typeof window !== 'undefined' ? window : globalThis);
