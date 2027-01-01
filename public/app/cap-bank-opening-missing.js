/* cap-bank-opening-missing.js — the sentence when what a signed month still lacks is the opening balance: no line is open and the difference is the opening question's own.
 * OWNS      bankOpeningMissingWords (the words, or '')
 *           bankEarlierWords / bankEarlierHtml (an earlier kept statement is not in the books yet, so no opening is offered for this one)
 * CALLED BY public/accounts.html (script tag, after cap-bank.js; nothing here runs while the files load); cap-bank-store.js bankStoreDifferenceWords and bank-flow.js (steps 3 and 4) call them at run time; the functions are global
 * FLOW      difference ──▶ only the opening's own? ──▶ earlier month named · saved opening differs · no opening saved ──▶ one sentence or ''
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (words only; nothing is posted)
 */
'use strict';
/** an earlier statement of the SAME account is kept but not in the books yet: the sentence names its month; '' when none, or the list is not read */
function bankEarlierWords() {
  if (typeof bflEarlierWaiting !== 'function' || !BANK_PAGE.parsed || typeof bkhAccountByCode !== 'function') return '';
  const file = bflEarlierWaiting(bkhAccountByCode(BANK_PAGE.acct), BANK_PAGE.parsed.from, booksStartOf());
  if (!file) return '';
  const month = String(file.period_to).slice(0, 7);
  return month === String(BANK_PAGE.parsed.from).slice(0, 7)
    ? txf('The statement of {days} still has lines to post. Post them first; then this statement opens where your books stand.', { days: file.period_from === file.period_to ? bkDate(file.period_to) : txf('{from} to {to}', { from: bkDate(file.period_from), to: bkDate(file.period_to) }) })
    : txf('{month} is not in your books yet. Add its lines first; then this statement opens where your books stand.', { month: bkhMonthLong(month) });
}
/** that sentence in the place of the opening question's own answer; '' when there is nothing to say */
function bankEarlierHtml() {
  const said = bankEarlierWords();
  return said ? '<span data-testid="bank-opening-earlier">' + bkbE(said) + '</span>' : '';
}
/** no line is open and nothing waits, and the statement's opening differs from the books' balance the day before (two carried figures) */
function bankOpeningOnlyOpen(difference, stated, books) {
  const counts = bankLineCounts();
  return !!difference && stated != null && books != null && Number(stated) !== Number(books) && !bankStoreOpenLines() && !bankStoreLinesUnread() && !counts.toAdd && !counts.waiting;
}
/** every other statement is truly read and none holds an open line up to this statement's last day; only then may what is left be laid on the opening */
function bankOpeningOthersSettled() {
  if (typeof bankOthers !== 'function') return true;
  const others = bankOthers();
  return others.complete && !bankOthersSides(BANK_PAGE.ledger, [], others, String(BANK_PAGE.to || '9999-12-31')).unmatched_stmt.length;
}
/** an opening is saved and the statement opens elsewhere */
function bankOpeningSetWords(stated, books) {
  const said = { s: bkbFig(stated, undefined), b: bkbFig(books, undefined) };
  return txf('This statement opens at {s}; the books show {b} the day before. The owner sets this right under Opening balances; then this month can be signed off.', said);
}
/* no opening saved: the figure to record is the statement's opening only when the books hold nothing that day and the statement starts on or after their start */
function bankOpeningNoneWords(stated, books) {
  const start = booksStartOf();
  if (Number(books) !== 0 || (start && String(BANK_PAGE.parsed.from) < String(start))) return '';
  const figure = { s: bkbFig(stated, undefined) };
  return txf('The books have no opening balance for this account. The owner records {s} under Opening balances; then this month can be signed off.', figure);
}
/**
 * No line is open and what is left unexplained is exactly the opening question's own difference (the statement's opening against the books' balance the day before, two carried figures): the sentence that says
 * what is missing and who sets it right, the same for every seat (the server's per-action answer has no 'POST /opening' yet, so no seat is asked and no button is drawn), asked for by the sign-off (step 4) and the balance check (step 3); '' otherwise, and whenever it is not exactly that, so the usual sentence stands. difference = the engine's difference.
 */
function bankOpeningMissingWords(difference) {
  const stated = bankStatedOpening().minor, books = bankBooksOpening();
  if (!bankOpeningOnlyOpen(difference, stated, books)) return '';
  const earlier = bankEarlierWords(); /* the month before is not in the books: that is what is missing, and recording this statement's opening would be wrong */
  if (earlier || brApart(stated, books) !== Math.abs(difference) || !bankOpeningOthersSettled()) return earlier;
  const saved = bankOpeningSaved();
  if (saved === undefined) return '';
  return saved ? bankOpeningSetWords(stated, books) : bankOpeningNoneWords(stated, books);
}
