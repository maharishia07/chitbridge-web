/* app/risk-dues.js — the one read of the Dues figures the Risk page needs beside its own answer: what is not due yet and what customers owe in all.
 * ID        LIB101
 * OWNER     cb-compliance
 * OWNS      CBRiskDues.read(ctx) → { answer, failed } (both empty while it is on its way; the page is painted again when it lands)
 * CALLED BY app/place-risk-credit.js
 * FLOW      GET /api/books/dues (one row asked: its side_net and aged_totals are the whole set's)
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is added or netted here)
 */
'use strict';
(function (root) {
  /** one read for one risk answer: { of, answer, failed } */
  var held = { of: null, answer: null, failed: '' };

  function start(ctx) {
    var mine = (held = { of: ctx.answer, answer: null, failed: '' });
    api('booksDues', { query: { finance: '1', limit: '1' } }).then(function (answer) { mine.answer = answer; }, function (error) {
      mine.failed = cbRefusalSaid(error, ctx.say.tx('Could not be read'));
    }).then(function () {
      if (held === mine && typeof rkPaint === 'function') rkPaint();
    });
  }
  function read(ctx) {
    if (held.of !== ctx.answer) start(ctx);
    return held;
  }

  root.CBRiskDues = { read: read };
})(typeof window !== 'undefined' ? window : globalThis);
