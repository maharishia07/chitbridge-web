/* app/place-risk-market.js — the Market part of Risk & Compliance: items that cost more to buy while the selling price has not caught up. Until the server sends them it says so.
 * ID        LIB019
 * OWNER     cb-compliance
 * OWNS      the registration 'market' (switch word "risk-market"; this file is fetched only when the word is on, books-places.js)
 * CALLED BY app/books-places.js (fetch) · cap-books-risk.js through CBRiskParts (CBRiskParts.add; risk-parts.js is on the page before any part is fetched)
 * FLOW      word on ──▶ this file adds its part ──▶ the market figures of GET /api/books/risk (none yet: "not ready yet"), else one row an item
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is added or worked out here)
 */
'use strict';
(function (root) {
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
  /** one row per item, in the shared list (sort, column widths, the head that stays); the figures are the server's */
  function columns(say) {
    var moneyColumn = function (key, label, classes) { return { key: key, label: say.tx(label), num: true, html: true, w: 120, sort: true, value: function (item) { return item[key]; },
      cell: function (item) { return '<span' + (classes ? ' class="' + classes + '"' : '') + '>' + say.esc(say.money(item[key])) + '</span>'; } }; };
    return [{ key: 'name', label: say.tx('Item'), prio: 1, w: 220, stretch: true, sort: true, cell: function (item) { return item.name; } },
      moneyColumn('paid_minor', 'You paid'), moneyColumn('pay_now_minor', 'You pay now'), moneyColumn('sell_minor', 'You sell at'), moneyColumn('less_a_month_minor', 'Less a month', 'rk-neg')];
  }
  /** the frame puts the returned words on the page in one go; the list is mounted into its place right after */
  function mount(items, say) {
    if (!root.CBList || !root.document) return;
    Array.from(root.document.querySelectorAll('[data-rk-market]:not(.cbl)')).forEach(function (host) {
      root.CBList.mount(host, { key: 'rk-market', t: say.tx, rows: items, id: function (item) { return item.item_id || item.name; }, columns: columns(say), defaultCols: columns(say).map(function (c) { return c.key; }) });
    });
  }
  /** no rows: '' and the page's own words stand */
  function body(ctx) {
    var say = ctx.say, market = found(ctx);
    if (!market) return '';
    var more = market.more ? '<p class="hint">' + say.esc(say.txf('{n} more items', { n: market.more })) + '</p>' : '';
    root.queueMicrotask(function () { mount(market.items, say); });
    return '<div data-rk-market></div>' + more;
  }

  root.CBRiskParts.add({ key: 'market', order: 4, title: 'Market', tile: tile, body: body });
})(typeof window !== 'undefined' ? window : globalThis);
