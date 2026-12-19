/**
 * bank-opening-offer.js — the Bank page's two small questions about a statement's days: may its opening figure BE the books' opening bank balance (W-16), and is a line dated after today (W-17).
 * OWNS      offerOf (the one rule for "Use 20,000.00 as your opening bank balance") · afterToday (the lines dated after the shop's today). Pure: figures and days in, a plain answer out; nothing is posted, nothing is worked out beyond a compare.
 * CALLED BY cap-bank.js (bankOpeningHtml, bankPaint) · e2e/bank-opening-offer.test.cjs
 * FLOW      cap-bank.js bankOpeningFacts → offerOf(...) → the third button of the opening check → bankOpeningUse → bkTab('opening') (cap-opening.js, the existing opening path, the owner presses Save)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money
 * ⭐ THE RULE (walk 2 Dec 2026, W-16; W-53 3 Dec): a statement that opens on or after the books' start (or before it: the figure is then the running balance at the start), over books whose balance the day before it is exactly 0, is the shop's own opening bank balance, not a wrong account. Books that already
 *   hold a figure, an overdrawn bank, a statement that starts before the books do, or an unknown books start keep the old question ("Is it the right bank account?"). A statement that starts before the books do (W-53) is offered at the books' start with the running balance then. books_start: api GET /bank/statement-files (lib/books-start.js, api #1629).
 */
(function (root) {
  'use strict';
  var ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
  /** the first ten characters of a day (YYYY-MM-DD), empty when there is none */
  function dayOf(value) {
    return String(value || '').slice(0, 10);
  }
  /** the one money door (the page has CBMoney; a node test loads the vendored engine) */
  function moneyUnit() {
    return root.CBMoney || require('../engine/money.js');
  }
  /** CUR-1 D0: the ONE currency the statement's figures are in: the statement's own, read from nowhere else (never the books' account or the shop setting); '' when it names none (then no figure is comparable) */
  function currencyOf(facts) {
    return String(facts.statementCurrency || '').toUpperCase();
  }
  /** true when the statement names no currency and nothing else blocks an offer: the shop is then asked to say it (no stand-in currency is made up: the one test that needs a currency is skipped) */
  function offerNeedsCurrency(facts) {
    return !currencyOf(facts) && !offerBlocked(facts, dayOf(facts.statementFrom), dayOf(facts.booksStart), dayOf(facts.today), true);
  }
  /** true when both sides name a currency and they differ (no currency named on either side is not a difference) */
  function otherCurrency(facts) {
    if (!facts.statementCurrency || !facts.booksCurrency) return false;
    return String(facts.statementCurrency).toUpperCase() !== String(facts.booksCurrency).toUpperCase();
  }
  /** ACC-510: THE ONE classification of "dated before the books start" is the engine's before_books_start item (bank-statement-check.js); every reader (the Bank page, its band, the Add sheet, this offer, the saved-opening adjuster) asks here. { count, first, at: { lineIndex: true } }; nothing before when the engine is not loaded. */
  function beforeStart(lines, start) {
    var none = { count: 0, first: '', at: {} }, engine = root.CBBankStatementCheck || (typeof require === 'function' ? require('../engine/bank-statement-check.js') : null);
    if (!engine || !start || !lines) return none;
    var answer = engine.check({ statement: {}, lines: lines, books: { start_date: start } }), found = ((answer && answer.items) || []).filter(function (item) { return item.code === 'before_books_start'; })[0];
    return found ? { count: found.lines.length, first: found.lines[0].date, at: found.lines.reduce(function (map, line) { map[line.i] = true; return map; }, {}) } : none;
  }
  /** THE one running balance (the offer reads it, and so does the saved opening's adjuster in cap-bank-opening.js: a second reduce is refused by tests/books-dup-1211.test.cjs) - the statement's running balance at the books' start: its opening plus the lines dated before that day (credit minus debit), and how many those lines are */
  function runningAt(facts, start) {
    var at = beforeStart(facts.lines, start).at, early = (facts.lines || []).filter(function (item, index) { return at[index]; }); /* ACC-510: the engine's classification, never a second date test */
    return { minor: runningMinor(facts, early), before: early.length, at: at, early: early };
  }
  /** CUR-1 D0: the opening plus the early lines' credit less debit, through the money value type in the statement's currency; null (not known, never summed as the shop's) when no currency is named or a figure is not whole */
  function runningMinor(facts, early) {
    var money = moneyUnit(), currency = currencyOf(facts), total = facts.statementOpeningMinor;
    if (!currency || !Number.isSafeInteger(total)) return null;
    for (var index = 0; index < early.length; index++) {
      var credit = Number(early[index].credit_minor) || 0, debit = Number(early[index].debit_minor) || 0;
      if (!Number.isSafeInteger(credit) || !Number.isSafeInteger(debit)) return null;
      total = money.addMinor(total, money.diffMinor(credit, debit, currency), currency);
    }
    return total;
  }
  /** true when no opening can be offered: a day that is not a day · an overdrawn bank, or books that already hold a figure (a different question) · a statement in another currency (never the books' opening figure) · books that start after today */
  function offerBlocked(facts, from, start, today, currencyAsked) {
    if (!ISO_DAY.test(from) || !ISO_DAY.test(start) || !ISO_DAY.test(today)) return true;
    if (!currencyOf(facts) && !currencyAsked) return true; /* CUR-1 D0: no currency is not comparable */
    return figuresBlock(facts) || otherCurrency(facts) || start > today;
  }
  /** true when the two opening figures cannot be compared or do not allow an offer: not whole numbers (CUR-1 D0), a statement opening that is not above nothing, or books that already hold a figure */
  function figuresBlock(facts) {
    if (!Number.isSafeInteger(facts.statementOpeningMinor) || !Number.isSafeInteger(facts.booksOpeningMinor)) return true;
    return moneyUnit().signMinor(facts.statementOpeningMinor) <= 0 || !moneyUnit().isZeroMinor(facts.booksOpeningMinor);
  }
  /** { minor, date } when the statement's opening may become the books' opening bank balance, else null. in: statementOpeningMinor, booksOpeningMinor (the books' balance the day before the statement), statementFrom, booksStart, today (days 'YYYY-MM-DD') */
  function offerOf(facts) {
    var from = dayOf(facts.statementFrom), start = dayOf(facts.booksStart), today = dayOf(facts.today);
    if (offerBlocked(facts, from, start, today)) return null;
    var dayBefore = new Date(Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10)) - 86400000).toISOString().slice(0, 10); /* critic: the opening is the figure the statement states, the day BEFORE its first day (never before the books' start) */
    if (from >= start) return { minor: facts.statementOpeningMinor, date: dayBefore > start ? dayBefore : start, before: 0 };
    /* W-53 (walk 3 Dec, critic): a statement that starts BEFORE the books do: the opening is the statement's running balance at the books' start minus a day = its opening plus the lines dated before the start; those lines are in the figure, so they are counted and said, never posted again */
    var running = runningAt(facts, start);
    return running.minor !== null && moneyUnit().signMinor(running.minor) > 0 ? { minor: running.minor, date: start, before: running.before } : null;
  }
  /** the lines dated after the shop's today: { count, last } (last = the latest day), or null when none */
  function afterToday(lines, today) {
    var day = String(today || '').slice(0, 10), later = (lines || []).map(function (item) { return String(item.date || '').slice(0, 10); }).filter(function (one) { return ISO_DAY.test(one) && ISO_DAY.test(day) && one > day; }).sort();
    return later.length ? { count: later.length, last: later[later.length - 1] } : null;
  }
  root.CBBankOpening = { offerOf: offerOf, afterToday: afterToday, offerNeedsCurrency: offerNeedsCurrency, beforeStart: beforeStart, runningAt: runningAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankOpening;
})(typeof window !== 'undefined' ? window : globalThis);
