/* app/risk-words.js — CBRiskWords: the one set of words for the summary of GET /api/books/risk: cash short, what is not counted.
 * ID        LIB011
 * OWNER     cb-compliance with cb-ux-locale
 * OWNS      CBRiskWords.whole(answer) · parts(summary, say) → the phrases, in order · checked(kind, say, found) and gaps(kind, say) → what was and was not looked at
 *           say = { tx, txf, money(minor), date(day) } are the page's own writers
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
  /** what each of the server's checks looks at */
  var CHECKED = { customers_late: 'late customers', forecast: 'the cash ahead', suppliers_late: 'suppliers we pay late', cash_below_zero: 'cash on hand', bank_unexplained: 'bank difference', prices: 'buying and selling prices', returns: 'returns due', privacy: 'privacy requests', tax_invoices: 'supplier bills with no tax invoice', own_papers: 'your own registrations and licences' };
  /** the names of a kind's checks in one state */
  var namesIn = function (kind, state, say) {
    return (kind.checks || []).filter(function (check) { return check.state === state && CHECKED[check.key]; }).map(function (check) { return say.tx(CHECKED[check.key]); }).join(', ');
  };
  /** what was not looked at or could not be read, for every kind; '' when every check ran. Returns not looked at are a matter of the country */
  function gaps(kind, say) {
    var failed = namesIn(kind, 'failed', say);
    var rest = (kind.checks || []).filter(function (check) { return check.key !== 'returns'; });
    var unread = namesIn({ checks: rest }, 'not_looked', say);
    var words = [];
    if ((kind.checks || []).some(function (check) { return check.key === 'returns' && check.state === 'not_looked'; })) words.push(say.tx('Returns are not looked at yet for this country.'));
    if (failed) words.push(say.txf('Could not be read: {names}.', { names: failed }));
    if (unread) words.push(say.txf('Not looked at yet: {names}.', { names: unread }));
    return words.join(' ');
  }
  /** the whole sentence of a kind: what was looked at, that nothing was found there (only when `found` is 0), then the gaps. Never "nothing" for a check that did not run */
  function checked(kind, say, found) {
    var looked = namesIn(kind, 'looked', say), words = [];
    if (looked && !found) words.push(say.txf('Looked at: {names}. Nothing found there.', { names: looked }));
    var rest = gaps(kind, say);
    if (rest) words.push(rest);
    return words.join(' ');
  }
  /** a whole answer of GET /api/books/risk: the page and Home's line take no part of a half one */
  const whole = (answer) => !!(answer && answer.summary && Array.isArray(answer.kinds));
  root.CBRiskWords = { parts: parts, whole: whole, checked: checked, gaps: gaps };
})(typeof window !== 'undefined' ? window : globalThis);
