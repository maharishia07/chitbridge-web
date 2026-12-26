/* app/risk-dues.js — what stands above the Credit and Cash parts: To collect or To pay (owed, paid ahead, net) and the same money by age.
 * ID        LIB101
 * OWNER     cb-compliance
 * OWNS      CBRiskDues.html(side, ctx) (side 'customer' | 'supplier') and the one read behind it
 * CALLED BY app/place-risk-credit.js · app/place-risk-cash.js (each part's `above`)
 * FLOW      GET /api/books/dues (one row asked: its side_net and aged_totals are the whole set's) ──▶ three figures and the age bars (mis-charts duesRows · CBDraw.hbars)
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is added or netted here)
 */
'use strict';
(function (root) {
  var SIDES = { customer: ['To collect', 'Owed to you', 'They paid ahead', 'Owed to you, by age'], supplier: ['To pay', 'You owe', 'You paid ahead', 'You owe, by age'] };
  /** one read for one risk answer: { of, answer, failed } */
  var held = { of: null, answer: null, failed: '' };

  function read(ctx) {
    var mine = (held = { of: ctx.answer, answer: null, failed: '' });
    api('booksDues', { query: { finance: '1', limit: '1' } }).then(function (answer) { mine.answer = answer; }, function (error) {
      mine.failed = cbRefusalSaid(error, ctx.say.tx('Could not be read'));
    }).then(function () {
      if (held === mine && typeof rkPaint === 'function') rkPaint();
    });
  }
  /** the three figures of one side, each the server's; nothing when the server sent none */
  function figures(net, words, say) {
    if (!net || net.net_minor === null || net.net_minor === undefined) return '';
    var figure = function (label, minor) { return '<span>' + say.esc(say.tx(label)) + ' <b>' + say.esc(say.money(minor)) + '</b></span>'; };
    return '<p class="rk-net"><b>' + say.esc(say.tx(words[0])) + '</b> ' + figure(words[1], net.owed_minor) + ' · ' + figure(words[2], net.paid_ahead_minor) + ' · ' + figure('Net', net.net_minor) + '</p>';
  }
  function bars(answer, side, title, say) {
    if (!root.MC || !root.CBDraw) return '';
    var out = root.MC.duesRows(answer, side, { tx: say.tx, money: bkMoney, date: say.date, cur: answer.currency });
    if (!out.rows.some(function (row) { return row.value > 0; })) return '';
    var width = Math.max(220, Math.min(640, (root.innerWidth || 640) - 80));
    return root.CBDraw.hbars(out.rows, { width: width, id: 'rk-age-' + side, tid: 'rk-age-' + side, title: say.tx(title), desc: out.rows.map(function (row) { return row.title; }).join(', ') });
  }
  function html(side, ctx) {
    var say = ctx.say, words = SIDES[side];
    if (held.of !== ctx.answer) read(ctx);
    if (held.failed) return '<p class="hint">' + say.esc(held.failed) + '</p>';
    if (!held.answer) return '<p class="hint">' + say.esc(say.tx('Being read')) + '</p>';
    var net = held.answer.side_net && held.answer.side_net[side];
    return '<div class="rk-dues" data-testid="rk-dues-' + side + '">' + figures(net, words, say) + bars(held.answer, side, words[3], say) + '</div>';
  }

  root.CBRiskDues = { html: html };
})(typeof window !== 'undefined' ? window : globalThis);
