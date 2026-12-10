/* cap-bank-opening.js — the Bank page's opening-balance offer (W-16) and its "dated after today" note (W-17): the words and the press, over the pure rule in bank-opening-offer.js. Split out of cap-bank.js (which may not grow), code moved new (bankWarnings moved verbatim, filesize).
 * ALSO      the page's paint helpers moved here so cap-bank.js does not grow (file-size ratchet): bankPaintInstead (nothing to reconcile: no statement, or W-06 before the books start) · bankWarnHtml · bankBandActsHtml · bankBandTypeClosingHtml
 * ALSO      the band's small pieces moved here too (cap-bank.js does not grow): bankBandChangeHtml · bankBandRightActHtml · bankBooksOpeningMinor
 * OWNS      bankOpeningRecord (W-53: Record the opening balance, one confirm, the existing POST /opening) · bankOpeningOffer (the third answer of the opening check) · bankOpeningSaved · bankOpeningAnswer · bankOpeningUse (the press) · bankLaterNote (the note for a line dated after today) · bankWarnings (the warnings above a parsed statement, the later-note among them)
 * CALLED BY public/accounts.html (script tag, before cap-bank.js); cap-bank.js calls them at run time (bankOpeningFacts · bankOpeningHtml · bankPaint); its functions are global
 * FLOW      bankOpeningFacts → bankOpeningOffer → CBBankOpening.offerOf → the button in bankOpeningHtml → bankOpeningUse → OPENING.seed + bkTab('opening') (cap-opening.js obNew → obSeedApply: the owner balances and saves there)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money
 * ⭐ NOTHING IS POSTED WITHOUT THE OWNER'S CONFIRM (W-53). Review first only opens the existing Opening balances page with the bank ledger's Dr and the books' start day filled; its live Difference (the server's) and its Save are the only way a figure reaches the books.
 */
'use strict';
/** the band's "Load another statement" button; none when the files are kept on the server (the trail's Back, cap-bank-home.js, is the way to the files and the other statements) */
function bankBandChangeHtml() {
  if (typeof BKST !== 'undefined' && BKST.mode === 'server') return '';
  return '<button data-cbsid="BKS014-B21" type="button" class="act" data-testid="bank-change" aria-expanded="false" onclick="bankChange(this)">' + bkbE(tx('Load another statement')) + '</button>';
}
/** the band's right-hand actions: Wrong account? Change and Bank details; none for a read-only seat */
function bankBandRightActHtml() {
  if (bkbReadOnly()) return '';
  return bkbWrongAccountButton('bank-wrong-account', 'Wrong account? Change') + '<button data-cbsid="BKS014-B27" type="button" class="act" data-testid="bank-details-open" onclick="bankDetailsOpen()">' + bkbE(tx('Bank details')) + '</button>';
}
/** the books' opening balance (minor units) at the statement's start when the server answered it, else null */
function bankBooksOpeningMinor() {
  const asAt = BKB.ledgerRaw && BKB.ledgerRaw.asat;
  return asAt && asAt.ok ? asAt.opening_minor : null;
}
/** the day the books start: the bank sheet's own read, else the Bank page's last read of it, else null */
function booksStartOf() {
  return BKB.booksStart || (typeof BK !== 'undefined' && BK.lk && BK.lk.booksStart) || null;
}
/** { offer: { minor, date, figure, start } } when the statement's opening may be the books' opening bank balance (the rule: bank-opening-offer.js), else { offer: null }. The books' start: api GET /bank/statement-files books_start (#1629, kept by cap-bank-statements.js), else GET /periods books_start (cap-books.js) */
function bankOpeningOffer(stated, books) {
  const saved = bankOpeningSaved();
  if (saved === undefined || saved) return { offer: null, saved: saved || null }; /* an opening already set: said, never offered again; not read yet: nothing offered yet */
  const start = booksStartOf(),
    found = typeof CBBankOpening !== 'undefined' ? CBBankOpening.offerOf({ statementOpeningMinor: Number(stated), booksOpeningMinor: Number(books), statementFrom: BKB.parsed.from, lines: BKB.parsed.lines, booksStart: start, today: bkToday(), statementCurrency: BKB.stmtCur, booksCurrency: bkbAcctCur() }) : null;
  return { offer: found && { minor: found.minor, date: found.date, before: bankBeforeStart().count, /* ACC-510: the one count */ figure: bkbFig(found.minor, undefined), start: bkDate(found.date) } };
}
/** the third answer pressed: the existing Opening balances page with the bank row filled; the owner sees the Difference and saves there */
function bankOpeningUse() {
  const facts = bankOpeningFacts(), offer = facts && facts.offer;
  if (!offer || typeof OPENING === 'undefined') return;
  OPENING.seed = { code: BKB.acct, dr_minor: offer.minor, date: offer.date };
  bkTab('opening');
}
/** W-53: the first answer pressed: ONE confirm, then the EXISTING POST /opening (the Opening balances page's own body: the bank ledger's Dr, the owner's capital ledger as the page's Balance button sets it, require_balanced) records the figure on the books' start; the check then reads the books again. Never posts without the confirm. */
function bankOpeningRecord() {
  const facts = bankOpeningFacts(), offer = facts && facts.offer;
  if (!offer || typeof confirmAsk !== 'function') return;
  confirmAsk(tx('Record the opening balance?'), bkbE(txf('{figure} goes in as your opening bank balance on {start}, against your opening equity. You can change it later on the Opening balances page.', offer)), tx('Record'), bankOpeningRecordGo);
}
/** the confirmed press: read the ledgers the Opening page pins (its owner's-capital row), post once per press (the ref), say it, read the books again */
async function bankOpeningRecordGo() {
  const facts = bankOpeningFacts(), offer = facts && facts.offer;
  if (!offer) return;
  try {
    const saved = await api('booksOpeningSaved', { fresh: true }),
      capital = ((saved && saved.pinned) || []).filter((item) => item.role === 'capital')[0];
    if (!capital) return toast(tx('Open the Opening balances page: this shop has no owner equity ledger to balance against.'));
    const reply = await api('booksOpening', { body: bankOpeningBody(offer, capital.code) });
    bankOpeningRecorded(reply);
  } catch (failure) {
    toast(tx('Could not record the opening balance: ') + ((failure && failure.message) || ''));
    bkQuiet('bank-opening-record', failure);
  }
}
/** the existing Opening balances body: the bank ledger's Dr against the owner's capital ledger, balanced, one ref per press */
function bankOpeningBody(offer, capitalCode) {
  BKB.openingRef = BKB.openingRef || 'bank-opening:' + (typeof bkRef === 'function' ? bkRef() : String(Date.now()));
  return { rows: [{ code: String(BKB.acct), dr_minor: offer.minor }, { code: String(capitalCode), cr_minor: offer.minor }], date: offer.date, client_ref: BKB.openingRef, require_balanced: true };
}
/** the opening is saved: the check is answered, the saved opening re-read, the Add sheet reads the statement again (without the lines the opening holds), the books are read again */
function bankOpeningRecorded(reply) {
  BKB.openingRef = null;
  BKB.openingOk = true;
  BKB.openingSavedKey = null;
  if (typeof BKSH !== 'undefined') BKSH.ctl = null;
  toast(txf('Saved as {no}.', { no: (reply && reply.entry_no) || '' }));
  if (typeof bankRun === 'function') bankRun();
}
/**
 * W-53: lines dated BEFORE the day the shop's opening balance stands on are already in that opening (its figure is the statement's running balance at that day): they are left off the Add list and the statement's opening becomes that running balance,
 * so "opening + lines = closing" still adds up and no line is posted twice. The day is the saved opening of THIS bank ledger (bankOpeningSaved); no saved opening, or none dated after a line, changes nothing.
 */
function bankOpeningAfterParse(parsed) {
  const saved = bankOpeningSaved(), day = saved && saved.day;
  if (!day || !parsed || !Array.isArray(parsed.lines)) return parsed;
  const before = CBBankOpening.beforeStart(parsed.lines, day).at, early = parsed.lines.filter((item, at) => before[at]); /* ACC-510: the one classification */
  if (!early.length) return parsed;
  const moved = early.reduce((sum, item) => sum + (Number(item.credit_minor) || 0) - (Number(item.debit_minor) || 0), Number(parsed.opening_minor) || 0);
  return Object.assign({}, parsed, { lines: parsed.lines.filter((item) => early.indexOf(item) < 0), opening_minor: moved, left_in_opening: early.length });
}
/** W-06: the page reads the statement through the saved opening, the SAME adjuster the Add sheet runs (bankOpeningAfterParse): lines dated before the opening's day are in the opening already. true when the page's statement changed */
function bankReadThroughOpening() {
  if (!BKB.parsedRaw) return false;
  const next = bankOpeningAfterParse(BKB.parsedRaw);
  if (next === BKB.parsed) return false;
  BKB.parsed = next;
  return true;
}
/** W-06: html when EVERY line of the statement is dated before the day the books start (all of it is in the opening balance): the words, no figures, no reconciliation, no sign-off; '' otherwise */
function bankBeforeBooksStartHtml() {
  const parsed = BKB.parsed, saved = BKB.openingSaved;
  if (!parsed || !saved || !parsed.left_in_opening || parsed.lines.length) return '';
  return '<div class="pe-note" role="status" data-testid="bank-before-books-start">' + bkbE(txf('Before your books start: this statement is already in your opening balance of {figure} on {date}. Nothing is added again.', saved)) + '</div>';
}
/** ACC-510: the page's read of the ONE classification (CBBankOpening.beforeStart, the engine's before_books_start), cached per statement and start day. { count, first, date, at: { lineIndex: true } }. The banner, the band, the Add button and the counts all read this, so a line is never "already in the figure" and "to go" at once. */
function bankBeforeStart() {
  const start = booksStartOf(), parsed = BKB.parsed, none = { count: 0, first: '', date: '', at: {} };
  if (!start || !parsed || typeof CBBankOpening === 'undefined') return none;
  const stamp = BKB.beforeStart;
  if (stamp && stamp.parsed === parsed && stamp.start === start) return stamp.value;
  const value = Object.assign({ date: start }, CBBankOpening.beforeStart(parsed.lines, start));
  BKB.beforeStart = { parsed, start, value };
  return value;
}
/** ACC-510: the band's one sentence for the lines before the books start; '' when there are none or lines remain to answer */
function bankBeforeStartWords() {
  const before = bankBeforeStart();
  return before.count && !bkbCount('books') ? txn('Nothing to answer. This line is before your books start ({date}), so it belongs in your opening balance.', 'Nothing to answer. These {count} lines are before your books start ({date}), so they belong in your opening balance.', before.count, { date: bkDate(before.date) }) : '';
}
/** true when this seat on this page may open the Add sheet (app.html loads cap-bank.js without the Statements box, so the sheet may not exist) */
function bankCanOpenSheet() {
  return typeof bankSheetOpen === 'function' && !!BKB.text && !!bkbMayAct();
}
/** the words why this seat may not add (the Statements box's one test, bkbSeatNoPrimary), '' when it may or when that box is not loaded */
function bankSeatRefusal(fig) {
  return typeof bkbSeatNoPrimary === 'function' ? bkbSeatNoPrimary(fig) : '';
}
/** the Add button when lines can be added: held (disabled) while the opening question is open, greyed with a sentence when no line is ready, else live with its count */
function bankAddReadyHtml(fig) {
  const held = bankOpeningFacts() ? ' disabled title="' + bkbE(tx('Answer the question above first')) + '"' : '',
    ready = bkbReadyCount();
  if (!ready) return bankPrimaryGreyed(tx('No line is ready to add yet: answer the lines that need you first.')) + bankStoreGreySign(fig); /* AD-F-02: greyed with a sentence, never an Add that promises lines that are not ready */
  return bankAddButton(held + ' onclick="bankAdd()"', txn('Add {count} line to your books', 'Add {count} lines to your books', ready)) + bankStoreGreySign(fig);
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
      BKB.openingSaved = own.length ? { figure: bkbFig(Math.abs(net), undefined), date: bkDate(reply.date), day: String(reply.date || '').slice(0, 10) } : null;
      if (bankReadThroughOpening() && typeof bankExplain === 'function' && BKB.rail) { bankExplain(); if (typeof bankBrs === 'function') bankBrs(); }
      bankPaint();
    }).catch(function (failure) { BKB.openingSaved = null; bkQuiet('bank-opening-saved', failure); toast(cbRefusalSaid(failure, tx('Could not be read'))); /* the saved opening could not be read: said, with the api's code */ });
  }
  return BKB.openingSaved;
}
/** the third answer's html: the offer button, or (an opening already saved for this account) the sentence with View, never a dead button; '' when neither */
function bankOpeningAnswer(facts) {
  if (facts.offer) return '<button data-cbsid="BKS014-B69" type="button" class="act" data-testid="bank-opening-record" onclick="bankOpeningRecord()">' + bkbE(txf('Record {figure} as the opening balance on {start} (books start)', facts.offer)) + '</button> <button data-cbsid="BKS014-B67" type="button" class="act" data-testid="bank-opening-use" onclick="bankOpeningUse()">' + bkbE(tx('Review first')) + '</button>' + (facts.offer.before ? '<span class="pe-note" data-testid="bank-opening-before">' + bkbE(txn('{count} line is dated before your books start: it is already in this figure, so it is not added again.', '{count} lines are dated before your books start: they are already in this figure, so they are not added again.', facts.offer.before)) + '</span>' : '');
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
/** nothing to reconcile on screen: no statement (empty), or W-06 a statement wholly before the books start (said in words: already in the opening balance, nothing added again); true when it painted that and the page stops there */
function bankPaintInstead(res, parsed) {
  const said = parsed && typeof bankBeforeBooksStartHtml === 'function' ? bankBeforeBooksStartHtml() : '';
  if (parsed && !said) return false;
  res.innerHTML = said;
  bankLayout(false, false);
  return true;
}
/** the warnings above a statement (up to three, then an ellipsis) as one amber box; '' when there are none */
function bankWarnHtml(parsed) {
  const warnings = bankWarnings(parsed);
  return warnings.length ? '<div class="pe-warn" data-testid="bank-warn">⚠ ' + bkbE(warnings.slice(0, 3).join(' · ')) + (warnings.length > 3 ? ' …' : '') + '</div>' : '';
}
/** the band's actions: the one primary button and the More menu */
function bankBandActsHtml(figures) {
  return '<div class="bk-acts" data-testid="bank-actions">' + '<span id="bk_primary">' + bankPrimaryHtml(figures) + '</span>' + bankMoreHtml(BKB.brs, BKB.tab !== 'brs', bankBandDetails(figures)) + '</div>';
}
/** the band when the file does not say the closing balance: the sentence and the one box to type it in, then the actions (W15-75) */
function bankBandTypeClosingHtml(acts) {
  return (
      '<div class="bk-band" data-testid="bank-finish-ask"><span>' + bkbE(bkbNoClosingWords()) + '</span>' +
      /* W15-75: the answer is typed HERE, in one step (the same box and button the Statement tab has: the library money input and button) */
      '<span class="bk-bal-quick" data-testid="bank-bal-quick">' + peAmt('bk_bal_q', BKB.bal) + ' ' + peBtn('bank-bal-quick-go', 'Show the difference', "BKB.bal=peVal('bk_bal_q');bankBrs();bankPaint()") + '</span>' +
      acts + '</div>'
    );
}
