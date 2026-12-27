/* app/place-risk-credit.js — the Credit part of Risk & Compliance: its figure says how much is late and from how many customers; below it the same money by age, a line opening the page's late window.
 * ID        LIB017
 * OWNER     cb-compliance
 * OWNS      the registration 'credit' (switch word "risk-credit"; this file is fetched only when the word is on, books-places.js)
 * CALLED BY app/books-places.js (fetch) · cap-books-risk.js through CBRiskParts (CBRiskParts.add; risk-parts.js is on the page before any part is fetched)
 * FLOW      word on ──▶ this file adds its part ──▶ figure from GET /api/books/risk ──▶ the table from its groups, not due yet and the total from app/risk-dues.js
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is added or counted here)
 */
'use strict';
(function (root) {
  function tile(ctx) {
    var kind = ctx.kind, say = ctx.say;
    if (kind.state === 'failed') return { big: say.tx('Could not be read'), under: '', bad: false };
    if (kind.late_count === 0) return { big: say.tx('Nobody is late'), under: '', bad: false };
    var late = kind.late_count;
    var under = late === 1 ? say.tx('1 customer late') : late ? say.txf('{n} customers late', { n: late }) : '';
    return { big: say.money(kind.amount_minor), under: under, bad: !!under };
  }

  /** the late ages as the server groups them; each opens the page's late window with that filter */
  var AGES = [['over_60', 'Over 60 days'], ['31_60', '31–60 days'], ['up_to_30', '0–30 days']];
  var cell = function (words, classes) { return '<td' + (classes ? ' class="' + classes + '"' : '') + '>' + words + '</td>'; };
  var lateRows = function (ctx) {
    return AGES.map(function (age) {
      var group = ctx.kind.groups.find(function (one) { return one.rule === age[0]; });
      return group ? { words: age[1], band: age[0], count: group.count, minor: group.amount_minor } : null;
    }).filter(Boolean);
  };
  /** the figures that come from the Dues read: not due yet and the total; while it is away, or failed, its words stand (never a nought) */
  function duesFigures(ctx) {
    var held = root.CBRiskDues.read(ctx), answer = held.answer || {};
    var totals = (answer.aged_totals || {}).customer || {}, net = (answer.side_net || {}).customer || {};
    return { away: held.failed || (held.answer ? '' : ctx.say.tx('Being read')), notDue: totals.not_due, owed: net.owed_minor };
  }
  var sent = function (minor) { return minor !== undefined && minor !== null; };
  /** the bar's width against the largest line: a picture of the amounts beside it, no figure of its own */
  function bar(row, most) {
    if (!(row.minor > 0)) return '';
    return '<span class="rk-bar' + (row.band ? ' rk-bar-late' : '') + '" style="width:' + Math.max(1, Math.round((100 * row.minor) / most)) + '%"></span>'; /* sum-ok: the width of a bar in percent, a picture of the amount written beside it */
  }
  function line(row, most, say) {
    var words = say.esc(say.tx(row.words)), opens = row.band ? ' data-rk-pop="' + row.band + '"' : '';
    var name = row.band ? '<button type="button" class="rk-age" data-testid="rk-age-' + row.band + '" data-cbsid="BKS031-B02"' + opens + '>' + words + '</button>' : words;
    return '<tr' + opens + '>' + cell(name) + cell(bar(row, most), 'rk-bars') + cell(row.count ? say.esc(String(row.count)) : '', 'num') +
      cell(say.esc(sent(row.minor) ? say.money(row.minor) : row.away || ''), 'num') + '</tr>';
  }
  function table(ctx) {
    var say = ctx.say, dues = duesFigures(ctx);
    var rows = lateRows(ctx).concat(sent(dues.notDue) || dues.away ? [{ words: 'Not due yet', minor: dues.notDue, away: dues.away }] : []);
    var most = Math.max.apply(null, rows.map(function (row) { return row.minor || 0; }).concat(1));
    var head = [['Age', ''], ['', 'rk-bars'], ['Customers', 'num'], ['Amount', 'num']].map(function (col) { return '<th class="' + col[1] + '">' + (col[0] ? say.esc(say.tx(col[0])) : '') + '</th>'; }).join('');
    var total = sent(dues.owed) ? say.money(dues.owed) : ''; /* a read that is away or failed says so once, on the not-due line */
    return '<table class="rk-ages" data-testid="rk-ages"><thead><tr>' + head + '</tr></thead><tbody>' + rows.map(function (row) { return line(row, most, say); }).join('') + '</tbody>' +
      (total ? '<tfoot><tr>' + cell(say.esc(say.tx('Customers owe you'))) + cell('', 'rk-bars') + cell('') + cell(say.esc(total), 'num') + '</tr></tfoot>' : '') + '</table>';
  }
  /** over the credit limit is no age: it keeps its own line under the table; then the one line about customers counted in more than one age */
  function after(ctx) {
    var say = ctx.say;
    var lines = ctx.kind.groups.filter(function (group) { return group.rule === 'over_limit'; }).map(function (group) { return rkPoint(ctx.kind, Object.assign({}, group, { words: say.tx(group.words) })); }).join('');
    var several = ctx.kind.several_ages ? '<p class="hint" data-rk-several>' + say.esc(cbSeveralAges(ctx.kind.several_ages)) + '</p>' : '';
    return (lines ? '<ul class="rk-points">' + lines + '</ul>' : '') + several;
  }

  root.CBRiskParts.add({ key: 'credit', order: 1, title: 'Credit', tile: tile,
    head: function (ctx) { return { title: ctx.say.tx('Late customers, by age') }; },
    body: function (ctx) { return table(ctx) + after(ctx); } });
})(typeof window !== 'undefined' ? window : globalThis);
