/* cap-bank-opening-missing.js — the sentence and the owner's button when what a signed month still lacks is the opening balance: no line is open and the difference is the opening question's own.
 * OWNS      bankOpeningMissingWords (the words, or '') · bankOpeningMissingDoor (the owner's "Enter the opening balance" beside them)
 * CALLED BY public/accounts.html (script tag, beside cap-bank-opening.js); cap-bank-store.js bankStoreDifferenceWords and bank-flow.js (steps 3 and 4) call them at run time; the functions are global
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (words only; nothing is posted)
 */
'use strict';
/**
 * No line is open and what is left unexplained is exactly the opening question's own difference (the statement's opening against the books' balance the day before, two carried figures): the sentence that says
 * what is missing and who sets it right, asked for by the sign-off (step 4) and the balance check (step 3); '' otherwise, and whenever it is not exactly that, so the usual sentence stands. gap = the engine's difference.
 */
function bankOpeningMissingWords(gap) {
  const stated = bankStatedOpening().minor, books = bankBooksOpening(), counts = bankLineCounts();
  if (!gap || stated == null || books == null || brApart(stated, books) !== Math.abs(gap) || bankStoreOpenLines() || bankStoreLinesUnread() || counts.toAdd || counts.waiting) return '';
  const saved = bankOpeningSaved(), start = booksStartOf(), owner = peOwner() && !bkbActing(); /* a firm acting reads as the owner to peOwner, but cannot record an opening */
  if (saved === undefined) return '';
  if (saved) {
    const said = { s: bkbFig(stated, undefined), b: bkbFig(books, undefined) };
    return owner ? txf('This statement opens at {s}; your books show {b} the day before. Set this right under Opening balances; then this month can be signed off.', said)
      : txf('This statement opens at {s}; the books show {b} the day before. The owner sets this right under Opening balances; then this month can be signed off.', said);
  }
  /* no opening saved: the figure to record is the statement's opening only when the books hold nothing that day and the statement starts on or after their start */
  if (Number(books) !== 0 || (start && String(BANK_PAGE.parsed.from) < String(start))) return '';
  const figure = { s: bkbFig(stated, undefined) };
  return owner ? txf('The books have no opening balance for this account. Record {s} under Opening balances; then this month can be signed off.', figure)
    : txf('The books have no opening balance for this account. The owner records {s} under Opening balances; then this month can be signed off.', figure);
}
/** the owner's door beside that sentence (the existing "Enter the opening balance" button); '' for everyone else and when the sentence is not said */
function bankOpeningMissingDoor(said, testid) {
  const worked = bankStoreState.view && bankStoreState.view.brs, gap = worked && worked.ok ? Math.abs(Number(worked.difference_minor) || 0) : 0;
  return said && said === bankOpeningMissingWords(gap) && peOwner() && !bkbActing() && !bkbReadOnly() ? bankReviewButton(testid, 'Enter the opening balance', 'act', 'door') : '';
}
