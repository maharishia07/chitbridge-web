/* app/place-risk-operations.js — the Operations part of Risk & Compliance as a table: what was looked at, what was found, and what is not looked at yet.
 * ID        LIB018
 * OWNER     cb-compliance
 * OWNS      the registration 'operations' (switch word risk-operations; this file is fetched only when the word is on, books-places.js)
 * CALLED BY app/books-places.js (fetch) · cap-books-risk.js through CBRiskParts (the registration waits in CBRiskQueue until risk-parts.js loads)
 * FLOW      word on ──▶ this file waits in CBRiskQueue ──▶ the server's operations checks and points of GET /api/books/risk, one row a check; cash drawer counts and stock named as not looked at
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is added or counted here)
 */
'use strict';
(function (root) {
  /** the server's checks: what each is called, and the screen that puts it right */
  var CHECKS = { cash_below_zero: ['Cash on hand below zero', 'overview', 'Open cash'], bank_unexplained: ['Bank difference not explained', 'bank', 'Open Bank'] };
  /** nothing on the server looks at these yet */
  var NOT_YET = ['Cash drawer counted at day close', 'Stock'];
  var cell = function (words) { return '<td>' + words + '</td>'; };

  function found(check, point, say) {
    if (check.state === 'failed') return say.tx('Could not be read');
    if (check.state !== 'looked') return say.tx('Not looked at yet');
    if (!point) return say.tx('Nothing to look at today');
    if (point.date) return say.txf('Since {date}', { date: say.date(point.date) });
    return say.txf('{n} open', { n: point.count });
  }
  function row(check, ctx) {
    var say = ctx.say, known = CHECKS[check.key];
    var point = ctx.kind.groups.find(function (group) { return group.rule === check.key; });
    var step = point ? '<a href="/accounts.html#' + known[1] + '" target="_blank" rel="noopener">' + say.esc(say.tx(known[2])) + '</a>' : '';
    return '<tr>' + cell(say.esc(say.tx(known[0]))) + cell(say.esc(found(check, point, say))) + cell(step) + '</tr>';
  }
  function tile(ctx) {
    var say = ctx.say, kind = ctx.kind;
    if (kind.state !== 'looked') return { big: say.tx(kind.state === 'failed' ? 'Could not be read' : 'Not looked at'), under: '', bad: false };
    var open = kind.groups.length;
    var big = !open ? say.tx('Nothing found') : open === 1 ? say.tx('1 to look at') : say.txf('{n} to look at', { n: open });
    return { big: big, under: say.tx('Stock not looked at yet'), bad: open > 0 };
  }
  function body(ctx) {
    var say = ctx.say;
    var head = ['What', 'Found', 'Next step'].map(function (words) { return '<th>' + say.esc(say.tx(words)) + '</th>'; }).join('');
    var rows = ctx.kind.checks.filter(function (check) { return CHECKS[check.key]; }).map(function (check) { return row(check, ctx); }).join('');
    var rest = NOT_YET.map(function (words) { return '<tr>' + cell(say.esc(say.tx(words))) + cell(say.esc(say.tx('Not looked at yet'))) + cell('') + '</tr>'; }).join('');
    return '<div class="rk-cash-wrap"><table class="rk-cash"><thead><tr>' + head + '</tr></thead><tbody>' + rows + rest + '</tbody></table></div>';
  }

  (root.CBRiskQueue = root.CBRiskQueue || []).push({ key: 'operations', order: 3, title: 'Operations', tile: tile, body: body });
})(typeof window !== 'undefined' ? window : globalThis);
