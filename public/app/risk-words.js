/* app/risk-words.js — CBRiskWords: the one set of words for the summary of GET /api/books/risk: cash short, what is not counted.
 * ID        LIB011
 * OWNER     cb-compliance with cb-ux-locale
 * OWNS      CBRiskWords.whole(answer) · CBRiskWords.parts(summary, say) → the phrases, in order; say = { tx, txf, money(minor), date(day) } are the page's own writers
 * CALLED BY cap-books-risk.js (the page's heading) · home2-risk.js (the line on Home)
 * FLOW      summary { below_zero_now, short, next } ──▶ phrases (the next return: the server's form and day)
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      plain (words only; every figure and date is the server's)
 */
'use strict';
(function (root) {
  /** the server's summary as phrases; a part it could not give is left out, and nothing says "not short" */
  function parts(summary, say) {
    var words = [];
    if (summary.below_zero_now) words.push(say.tx('Cash below zero today'));
    else if (summary.short) words.push(say.txf('Cash short {amount} on {date}', { amount: say.money(summary.short.minor), date: say.date(summary.short.date) }));
    words.push(say.tx('wages and super not counted'));
    var next = summary.next;
    if (next && next.date) words.push(say.txf('{form} due {date}', { form: next.form || say.tx('Return'), date: say.date(next.date) }));
    return words;
  }
  /** a whole answer of GET /api/books/risk: the page and Home's line take no part of a half one */
  const whole = (answer) => !!(answer && answer.summary && Array.isArray(answer.kinds));
  root.CBRiskWords = { parts: parts, whole: whole };
})(typeof window !== 'undefined' ? window : globalThis);
