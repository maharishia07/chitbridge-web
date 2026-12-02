/**
 * bank-opening-offer.js — the Bank page's two small questions about a statement's days: may its opening figure BE the books' opening bank balance (W-16), and is a line dated after today (W-17).
 * OWNS      offerOf (the one rule for "Use 20,000.00 as your opening bank balance") · afterToday (the lines dated after the shop's today). Pure: figures and days in, a plain answer out; nothing is posted, nothing is worked out beyond a compare.
 * CALLED BY cap-bank.js (bankOpeningHtml, bankPaint) · e2e/bank-opening-offer.test.cjs
 * FLOW      cap-bank.js bankOpeningFacts → offerOf(...) → the third button of the opening check → bankOpeningUse → bkTab('opening') (cap-opening.js, the existing opening path, the owner presses Save)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money
 * ⭐ THE RULE (walk 2 Dec 2026, W-16): a statement that opens on or right after the books' FIRST day, over books that hold nothing yet, is the shop's own opening bank balance, not a wrong account. Later statements, books that already
 *   hold a figure, an overdrawn bank, a statement that starts before the books do, or an unknown books start keep the old question ("Is it the right bank account?"). books_start: api GET /bank/statement-files (lib/books-start.js, api #1629).
 */
(function (root) {
  'use strict';
  var WITHIN_DAYS = 31; /* "right after the books' first day": the statement starts in the first month of the books */
  var DAY = /^\d{4}-\d{2}-\d{2}$/;
  function daysBetween(from, to) {
    return Math.round((Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10)) - Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10))) / 86400000);
  }
  /** { minor, date } when the statement's opening may become the books' opening bank balance, else null. in: statementOpeningMinor, booksOpeningMinor (the books' balance the day before the statement), statementFrom, booksStart, today (days 'YYYY-MM-DD') */
  function offerOf(facts) {
    var from = String(facts.statementFrom || '').slice(0, 10), start = String(facts.booksStart || '').slice(0, 10), today = String(facts.today || '').slice(0, 10);
    if (!DAY.test(from) || !DAY.test(start) || !DAY.test(today)) return null;
    if (!(facts.statementOpeningMinor > 0) || facts.booksOpeningMinor !== 0) return null; /* an overdrawn bank, or books that already hold a figure, is a different question */
    if (facts.statementCurrency && facts.booksCurrency && String(facts.statementCurrency).toUpperCase() !== String(facts.booksCurrency).toUpperCase()) return null; /* a statement in another currency is never the books' opening figure */
    if (from < start || daysBetween(start, from) > WITHIN_DAYS || start > today) return null;
    var eve = new Date(Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10)) - 86400000).toISOString().slice(0, 10); /* critic: the opening is the figure the statement states, the day BEFORE its first day (never before the books' start) */
    return { minor: facts.statementOpeningMinor, date: eve > start ? eve : start };
  }
  /** the lines dated after the shop's today: { count, last } (last = the latest day), or null when none */
  function afterToday(lines, today) {
    var day = String(today || '').slice(0, 10), later = (lines || []).map(function (item) { return String(item.date || '').slice(0, 10); }).filter(function (one) { return DAY.test(one) && DAY.test(day) && one > day; }).sort();
    return later.length ? { count: later.length, last: later[later.length - 1] } : null;
  }
  root.CBBankOpening = { offerOf: offerOf, afterToday: afterToday };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankOpening;
})(typeof window !== 'undefined' ? window : globalThis);
