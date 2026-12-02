/* cap-bank-opening.js — the Bank page's opening-balance offer (W-16) and its "dated after today" note (W-17): the words and the press, over the pure rule in bank-opening-offer.js. Split out of cap-bank.js (which may not grow), code moved new (bankWarnings moved verbatim, filesize).
 * OWNS      bankOpeningOffer (the third answer of the opening check) · bankOpeningSaved · bankOpeningAnswer · bankOpeningUse (the press) · bankLaterNote (the note for a line dated after today) · bankWarnings (the warnings above a parsed statement, the later-note among them)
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
  const saved = bankOpeningSaved();
  if (saved === undefined || saved) return { offer: null, saved: saved || null }; /* an opening already set: said, never offered again; not read yet: nothing offered yet */
  const start = BKB.booksStart || (typeof BK !== 'undefined' && BK.lk && BK.lk.booksStart) || null,
    found = typeof CBBankOpening !== 'undefined' ? CBBankOpening.offerOf({ statementOpeningMinor: Number(stated), booksOpeningMinor: Number(books), statementFrom: BKB.parsed.from, booksStart: start, today: bkToday(), statementCurrency: BKB.stmtCur, booksCurrency: bkbAcctCur() }) : null;
  return { offer: found && { minor: found.minor, date: found.date, figure: bkbFig(found.minor, undefined, true), start: bkDate(found.date) } };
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
/** the opening already saved for THIS bank ledger: { figure, date } · null = none · undefined = not read yet (the read is started, the page repaints when it lands). Kept per statement (BKB.curKey). */
function bankOpeningSaved() {
  if (BKB.openingSavedKey !== BKB.curKey) {
    BKB.openingSavedKey = BKB.curKey;
    BKB.openingSaved = undefined;
    api('booksOpeningSaved', { fresh: true }).then(function (reply) {
      const own = ((reply && reply.lines) || []).filter((line) => String(line.code) === String(BKB.acct) && !line.party_id),
        net = own.reduce((sum, line) => sum + (Number(line.dr_minor) || 0) - (Number(line.cr_minor) || 0), 0);
      BKB.openingSaved = own.length ? { figure: bkbFig(Math.abs(net), undefined, true), date: bkDate(reply.date) } : null;
      bankPaint();
    }).catch(function (failure) { BKB.openingSaved = null; bkQuiet('bank-opening-saved', failure); });
  }
  return BKB.openingSaved;
}
/** the third answer's html: the offer button, or (an opening already saved for this account) the sentence with View, never a dead button; '' when neither */
function bankOpeningAnswer(facts) {
  if (facts.offer) return '<button data-cbsid="BKS014-B67" type="button" class="act" data-testid="bank-opening-use" onclick="bankOpeningUse()">' + bkbE(txf('Use {figure} as your opening bank balance (books start {start})', facts.offer)) + '</button>';
  if (!facts.saved) return '';
  return '<span data-testid="bank-opening-saved">' + bkbE(txf('Opening balance already set: {figure} on {date}', facts.saved)) + '</span> <button data-cbsid="BKS014-B68" type="button" class="act" data-testid="bank-opening-view" onclick="bkTab(&quot;opening&quot;)">' + bkbE(tx('View')) + '</button>';
}
/** the warnings above a parsed statement, in the shop's words: the engine's note that a bank's format is not confirmed is for its builders, so the shop is told what to do about it; W-17: a line dated after today is said */
function bankWarnings(parsed) {
  const own = (parsed.warnings || []).map((item) =>
    /verify against a real file/i.test(item) ? tx('Check the lines against your statement — this bank format is not confirmed yet.') : item
  );
  return own.concat(typeof bankLaterNote === 'function' ? bankLaterNote(parsed) : []);
}
