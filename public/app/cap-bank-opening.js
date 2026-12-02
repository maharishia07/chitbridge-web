/* cap-bank-opening.js — the Bank page's opening-balance offer (W-16) and its "dated after today" note (W-17): the words and the press, over the pure rule in bank-opening-offer.js. Split out of cap-bank.js (which may not grow), code moved new.
 * OWNS      bankOpeningOffer (the third answer of the opening check) · bankOpeningUse (the press) · bankLaterNote (the note for a line dated after today)
 * CALLED BY public/accounts.html (script tag, before cap-bank.js); cap-bank.js calls them at run time (bankOpeningFacts · bankOpeningHtml · bankPaint); its functions are global
 * FLOW      bankOpeningFacts → bankOpeningOffer → CBBankOpening.offerOf → the button in bankOpeningHtml → bankOpeningUse → OPENING.seed + bkTab('opening') (cap-opening.js obNew → obSeedApply: the owner balances and saves there)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money
 * ⭐ NOTHING IS POSTED FROM HERE. The press only opens the existing Opening balances page with the bank ledger's Dr and the books' start day filled; its live Difference (the server's) and its Save are the only way a figure reaches the books.
 */
'use strict';
/** { offer: { minor, date, figure, start } } when the statement's opening may be the books' opening bank balance (the rule: bank-opening-offer.js), else { offer: null }. The books' start: api GET /bank/statement-files books_start (#1629, kept by cap-bank-statements.js), else GET /periods books_start (cap-books.js) */
function bankOpeningOffer(stated, books) {
  const start = BKB.booksStart || (typeof BK !== 'undefined' && BK.lk && BK.lk.booksStart) || null,
    found = typeof CBBankOpening !== 'undefined' ? CBBankOpening.offerOf({ statementOpeningMinor: Number(stated), booksOpeningMinor: Number(books), statementFrom: BKB.parsed.from, booksStart: start, today: bkToday() }) : null;
  return { offer: found && { minor: found.minor, date: found.date, figure: bkbFig(found.minor), start: bkDate(found.date) } };
}
/** the third answer pressed: the existing Opening balances page with the bank row filled; the owner sees the Difference and saves there */
function bankOpeningUse() {
  const facts = bankOpeningFacts(), offer = facts && facts.offer;
  if (!offer || typeof OPENING === 'undefined') return;
  OPENING.seed = { code: BKB.acct, dr_minor: offer.minor, date: offer.date };
  bkTab('opening');
}
/** [] or one sentence: the statement holds lines dated after today (the shop's day), said beside the other notes, never silently read */
function bankLaterNote(parsed) {
  const later = typeof CBBankOpening !== 'undefined' ? CBBankOpening.afterToday(parsed.lines, bkToday()) : null;
  return later ? [txn('{count} line is dated after today (the latest is {day}).', '{count} lines are dated after today (the latest is {day}).', later.count, { day: bkDate(later.last) })] : [];
}
