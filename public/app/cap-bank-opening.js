/* cap-bank-opening.js — the Bank page's opening-balance offer (W-16) and its "dated after today" note (W-17): the words and the press, over the pure rule in bank-opening-offer.js. Split out of cap-bank.js (which may not grow), code moved new (bankWarnings moved verbatim, filesize).
 * ALSO      the page's paint helpers moved here so cap-bank.js does not grow (file-size ratchet): bankPaintInstead (nothing to reconcile: no statement, or W-06 before the books start) · bankWarnHtml · bankBandActsHtml · bankBandTypeClosingHtml
 * ALSO      the TWO SCREENS (ACC-509 option A, the section at the end): bankTraversePaint · bankSummaryHtml · bankLineScreenHtml · bankTraverseGo · bankTraverseAnswer · bankTraverseStep · bankTraverseAdd · bankTraverseKeys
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
  const summary = BANK_PAGE.screen === 'all' ? '<button data-cbsid="BKS014-B79" type="button" class="act" data-testid="bank-all-summary" onclick="bankTraverseGo(&quot;summary&quot;)">← ' + bkbE(tx('Summary')) + '</button>' : '';
  if (typeof BKST !== 'undefined' && BKST.mode === 'server') return summary;
  return summary + '<button data-cbsid="BKS014-B21" type="button" class="act" data-testid="bank-change" aria-expanded="false" onclick="bankChange(this)">' + bkbE(tx('Load another statement')) + '</button>';
}
/** the band's right-hand actions: Wrong account? Change and Bank details; none for a read-only seat */
function bankBandRightActHtml() {
  if (bkbReadOnly()) return '';
  return bkbWrongAccountButton('bank-wrong-account', 'Wrong account? Change') + '<button data-cbsid="BKS014-B27" type="button" class="act" data-testid="bank-details-open" onclick="bankDetailsOpen()">' + bkbE(tx('Bank details')) + '</button>';
}
/** the books' opening balance (minor units) at the statement's start when the server answered it, else null */
function bankBooksOpeningMinor() {
  const asAt = BANK_PAGE.ledgerRaw && BANK_PAGE.ledgerRaw.asat;
  return asAt && asAt.ok ? asAt.opening_minor : null;
}
/** the day the books start: the bank sheet's own read, else the Bank page's last read of it, else null */
function booksStartOf() {
  return (typeof bkhBooksStartDay === 'function' && bkhBooksStartDay()) || BANK_PAGE.booksStart || (typeof BK !== 'undefined' && BK.lk && BK.lk.booksStart) || null;
}
/** { offer: { minor, date, figure, start } } when the statement's opening may be the books' opening bank balance (the rule: bank-opening-offer.js), else { offer: null }. The books' start: api GET /bank/statement-files books_start (#1629, kept by cap-bank-statements.js), else GET /periods books_start (cap-books.js) */
function bankOpeningOffer(stated, books) {
  const saved = bankOpeningSaved();
  if (saved === undefined || saved) return { offer: null, saved: saved || null }; /* an opening already set: said, never offered again; not read yet: nothing offered yet */
  if (typeof bkbActing === 'function' && bkbActing()) return { offer: null, saved: null }; /* a firm acting for the shop: the api refuses it POST /opening, so it is never offered */
  const start = booksStartOf(),
    openingFacts = { statementOpeningMinor: Number(stated), booksOpeningMinor: Number(books), statementFrom: BANK_PAGE.parsed.from, lines: BANK_PAGE.parsed.lines, booksStart: start, today: bkToday(), statementCurrency: BANK_PAGE.stmtCur, booksCurrency: bkbAcctCur() },
    found = typeof CBBankOpening !== 'undefined' ? CBBankOpening.offerOf(openingFacts) : null;
  return { needCurrency: !found && typeof CBBankOpening !== 'undefined' && CBBankOpening.offerNeedsCurrency(openingFacts), offer: found && { minor: found.minor, date: found.date, before: bankBeforeStart().count, /* ACC-510: the one count */ figure: bkbFig(found.minor, undefined), start: bkDate(found.date) } };
}
/** the third answer pressed: the existing Opening balances page with the bank row filled; the owner sees the Difference and saves there */
function bankOpeningUse() {
  const facts = bankOpeningFacts(), offer = facts && facts.offer;
  if (!offer || typeof OPENING === 'undefined') return;
  OPENING.seed = { code: BANK_PAGE.acct, dr_minor: offer.minor, date: offer.date };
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
  BANK_PAGE.openingRef = BANK_PAGE.openingRef || 'bank-opening:' + (typeof bkRef === 'function' ? bkRef() : String(Date.now()));
  return { rows: [{ code: String(BANK_PAGE.acct), dr_minor: offer.minor }, { code: String(capitalCode), cr_minor: offer.minor }], date: offer.date, client_ref: BANK_PAGE.openingRef, require_balanced: true };
}
/** the opening is saved: the check is answered, the saved opening re-read, the Add sheet reads the statement again (without the lines the opening holds), the books are read again */
function bankOpeningRecorded(reply) {
  BANK_PAGE.openingRef = null;
  BANK_PAGE.openingOk = true;
  BANK_PAGE.openingSavedKey = null;
  if (typeof BKSH !== 'undefined') { BKSH.carried = BKSH.ctl && BKSH.ctl.carry ? BKSH.ctl.carry() : null; BKSH.ctl = null; } /* ACC-518: the statement is read again without the lines the opening holds; the answers already given go back on the lines that remain */
  toast(txf('Saved as {no}.', { no: (reply && reply.entry_no) || '' }));
  if (typeof bankRun !== 'function') return;
  const read = bankRun();
  if (typeof bflOn === 'function' && bflOn()) read.then(bflGateRecorded).catch((failure) => bkQuiet('bank-flow-recorded', failure));
}
/**
 * W-53: lines dated BEFORE the day the shop's opening balance stands on are already in that opening (its figure is the statement's running balance at that day): they are left off the Add list and the statement's opening becomes that running balance,
 * so "opening + lines = closing" still adds up and no line is posted twice. The day is the saved opening of THIS bank ledger (bankOpeningSaved); no saved opening, or none dated after a line, changes nothing.
 */
function bankOpeningAfterParse(parsed) {
  const saved = bankOpeningSaved(), day = saved && saved.day;
  if (!day || !parsed || !Array.isArray(parsed.lines)) return parsed;
  const running = CBBankOpening.runningAt({ lines: parsed.lines, statementOpeningMinor: Number(parsed.opening_minor) || 0, statementCurrency: BANK_PAGE.stmtCur }, day); /* ACC-510: the one classification; DUP-5: the one running balance, the same the opening offer reads */
  if (!running.before) return parsed;
  /* which lines fall before the day is a date fact: they ALWAYS leave the Add list (never posted twice); the opening figure is a sum, null (not worked out) when the statement names no currency */
  return Object.assign({}, parsed, { lines: parsed.lines.filter((item) => running.early.indexOf(item) < 0), opening_minor: running.minor, left_in_opening: running.before, opening_unworked: running.minor === null });
}
/** W-06: the page reads the statement through the saved opening, the SAME adjuster the Add sheet runs (bankOpeningAfterParse): lines dated before the opening's day are in the opening already. true when the page's statement changed */
function bankReadThroughOpening() {
  if (!BANK_PAGE.parsedRaw) return false;
  const next = bankOpeningAfterParse(BANK_PAGE.parsedRaw);
  if (next === BANK_PAGE.parsed) return false;
  BANK_PAGE.parsed = next;
  return true;
}
/** W-06: html when EVERY line of the statement is dated before the day the books start (all of it is in the opening balance): the words, no figures, no reconciliation, no sign-off; '' otherwise */
function bankBeforeBooksStartHtml() {
  const parsed = BANK_PAGE.parsed, saved = BANK_PAGE.openingSaved;
  if (!parsed || !saved || !parsed.left_in_opening || parsed.lines.length) return '';
  return '<div class="pe-note" role="status" data-testid="bank-before-books-start">' + bkbE(txf('Before your books start: this statement is already in your opening balance of {figure} on {date}. Nothing is added again.', saved)) + '</div>';
}
/** ACC-510: the page's read of the ONE classification (CBBankOpening.beforeStart, the engine's before_books_start), cached per statement and start day. { count, first, date, at: { lineIndex: true } }. The banner, the band, the Add button and the counts all read this, so a line is never "already in the figure" and "to go" at once. */
function bankBeforeStart() {
  const start = booksStartOf(), parsed = BANK_PAGE.parsed, none = { count: 0, first: '', date: '', at: {} };
  if (!start || !parsed || typeof CBBankOpening === 'undefined') return none;
  const stamp = BANK_PAGE.beforeStart;
  if (stamp && stamp.parsed === parsed && stamp.start === start) return stamp.value;
  const value = Object.assign({ date: start }, CBBankOpening.beforeStart(parsed.lines, start));
  BANK_PAGE.beforeStart = { parsed, start, value };
  return value;
}
/**
 * No line is open and what is left unexplained is exactly the opening question's own difference (the statement's opening against the books' balance the day before, two carried figures): the sentence that says
 * what is missing and who sets it right, asked for by the sign-off (step 4) and the balance check (step 3); '' otherwise, and whenever it is not exactly that, so the usual sentence stands. gap = the engine's difference.
 */
function bankOpeningMissingWords(gap) {
  const stated = bankStatedOpening().minor, books = bankBooksOpening(), counts = bankLineCounts();
  if (!gap || stated == null || books == null || brApart(stated, books) !== Math.abs(gap) || bankStoreOpenLines() || bankStoreLinesUnread() || counts.toAdd || counts.waiting) return '';
  const saved = bankOpeningSaved(), start = booksStartOf(), owner = peOwner();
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
  return said && said === bankStoreDifferenceWords() && peOwner() && !bkbReadOnly() ? bankReviewButton(testid, 'Enter the opening balance', 'act', 'door') : '';
}
/** ACC-518: the ONE reason adding is held, or null when nothing holds it: the opening-balance question is unanswered. { words: the sentence every reader says (the row, the Add button's title, the summary and its button), offer: the Record answer or null }. The row, the Add button and the summary read THIS, never their own copy of the test. */
function bankAddBlocker() {
  const facts = bankOpeningFacts();
  if (!facts) return bankCheckBlocker();
  const offer = facts.offer || null;
  return { words: offer ? txf('First record the opening balance ({figure})', offer) : tx('First confirm this is the right bank account'), offer };
}
/** ACC-447: the second reason Add is held, said BEFORE the press: the statement check has a question still unanswered (a line dated after today, a line before the books start). { words: the check's own sentence, confirm: its code } or null; the Confirm button is the controller's own confirmCheck, nothing new */
function bankCheckBlocker() {
  const check = typeof bkbCheck === 'function' ? bkbCheck() : null,
    owed = (check && check.pending) || [],
    item = owed.length ? ((check.items || []).filter((one) => one.code === (owed[0].code || owed[0]))[0] || null) : null;
  if (!item) return null;
  /* the books refuse a line dated in the future (POST /events: "That date is in the future.", seen on sit-x3), so confirming is only "go on with the others": it says so before the press */
  const confirmWords = () => (item.code === 'future_dated_lines' ? tx('The books do not take a line dated in the future, so it will not be added. Confirm to go on with the other lines.') : tx('Confirm it to go on.'));
  return { words: [tx(item.why).replace(/\s*Say why before going on\.$/, ''), /* the page has no box for a reason: the answer is the Confirm */ item.code === 'opening_not_books' && typeof bankSoRemainderWords === 'function' ? bankSoRemainderWords() : '', confirmWords()].filter(Boolean).join(' '), offer: null, confirm: item.code };
}
/** ACC-447: the owner of the books ticks the question the statement check asked; the statement is read again and the page paints */
function bankConfirmCheck(code) {
  if (BKSH.ctl && BKSH.ctl.confirmCheck(code)) bankPaint();
}
/** ACC-447: what the Add under a ready line does, in words, for an adviser whose grant is owner_approves (it sends the line to the owner, never into the books); '' for everyone else, so the one shared sentence stands */
function bankAddBelow() {
  return typeof CBBooksActing !== 'undefined' && CBBooksActing.proposes() ? tx('It is ready. Press Add to send it to the owner to approve. It joins your books when the owner accepts.') : '';
}
/** the ONE sentence for lines held for the owner (BB-P1-2, owner_approves): the Add sheet and the one-line view both say it, so a person is told plainly it is not in the books yet */
function bankHeldWords(count) {
  return txn('Sent to the owner to approve: it joins your books when the owner accepts.', '{count} sent to the owner to approve: they join your books when the owner accepts.', count, { count });
}
/** ACC-510: the band's one sentence for the lines before the books start; '' when there are none or lines remain to answer */
function bankBeforeStartWords() {
  const before = bankBeforeStart();
  return before.count && !bankLineCounts().toAdd ? txn('Nothing to answer. This line is before your books start ({date}), so it belongs in your opening balance.', 'Nothing to answer. These {count} lines are before your books start ({date}), so they belong in your opening balance.', before.count, { date: bkDate(before.date) }) : '';
}
/** the ONE definition of the button that goes to the Opening balances page (BKS014-B67): "Review first" under the opening question and, ACC-510b, the door beside the before-books-start sentence */
function bankReviewButton(testid, label, cls, press) { /* press: 'door' or 'use' (read by bankReviewPress) */
  return '<button data-cbsid="BKS014-B67" type="button" class="' + cls + '" data-testid="' + testid + '" data-press="' + press + '" onclick="bankReviewPress(this)">' + bkbE(tx(label)) + '</button>';
}
/** the press of bankReviewButton: data-press names which of its two doors */
function bankReviewPress(button) {
  if (button.dataset.press === 'door') bankBeforeDoor();
  else bankOpeningUse();
}
/** ACC-510b: the ONE door beside the "before your books start" sentence: the Opening balances page (the existing one, with the bank row filled when the statement offers a figure); '' when there is nothing before the start or the seat may only read */
function bankBeforeDoorHtml(testid) {
  if (!bankBeforeStartWords() || bkbReadOnly()) return '';
  return bankReviewButton(testid, 'Enter the opening balance', 'act bb-door', 'door');
}
/** ACC-510b: the door pressed: Review first when the statement offers an opening figure (the bank row filled), else the Opening balances page as it is */
function bankBeforeDoor() {
  const facts = bankOpeningFacts();
  if (facts && facts.offer) return bankOpeningUse();
  bkTab('opening');
}
/** true when this seat on this page may open the Add sheet (app.html loads cap-bank.js without the Statements box, so the sheet may not exist) */
function bankCanOpenSheet() {
  return typeof bankSheetOpen === 'function' && !!BANK_PAGE.text && !!bkbMayAct();
}
/** the words why this seat may not add (the Statements box's one test, bkbSeatNoPrimary), '' when it may or when that box is not loaded */
function bankSeatRefusal(fig) {
  return typeof bkbSeatNoPrimary === 'function' ? bkbSeatNoPrimary(fig) : '';
}
/** the Add button when lines can be added: held (disabled) while the opening question is open, greyed with a sentence when no line is ready, else live with its count */
function bankAddReadyHtml(fig) {
  const blocker = bankAddBlocker(), held = blocker ? ' disabled title="' + bkbE(blocker.words) + '"' : '',
    ready = bkbReadyCount();
  if (!ready) return ((blocker ? '' : bankAnswerNextHtml()) || bankPrimaryGreyed(tx('No line is ready to add yet: answer the lines that need you first.'))) + bankStoreGreySign(fig); /* AD-F-02: never an Add that promises lines that are not ready */
  return bankAddButton(held + ' onclick="bankAdd()"', txn('Add {count} line to your books', 'Add {count} lines to your books', ready)) + bankStoreGreySign(fig);
}
/** the lines that have their answer and wait for Add: not in the books (what the sign-off counts) less those still to answer (cap-bank.js bkbCount / bkbToAnswer) */
const bkbAwaitingAdd = () => bankLineCounts().ready;
/** FIN-155: no line is ready and lines need an answer: the ONE primary is the work itself, the summary's own "Answer the N lines" press; '' when there is nothing to open or the seat may not post */
function bankAnswerNextHtml() {
  if (typeof bkbToAnswer !== 'function' || !(bkbToAnswer() > 0) || bkbSeatNoPost() || !bankTraverseKeys().length) return '';
  return bankAnswerButton('bank-lines-answer', bankSummaryNextWords(0));
}
/** [] or one sentence: the statement holds lines dated after today (the shop's day), said beside the other notes, never silently read */
function bankLaterNote(parsed) {
  const later = typeof CBBankOpening !== 'undefined' ? CBBankOpening.afterToday(parsed.lines, bkToday()) : null;
  return later ? [txn('{count} line is dated after today (the latest is {day}).', '{count} lines are dated after today (the latest is {day}).', later.count, { day: bkDate(later.last) })] : [];
}
/** MSC-005: the saved opening's net for this bank ledger: the server's by_account[code].net_minor (an integer, or null = a line of that ledger has no amount: NOT KNOWN, never 0); an older server sends no by_account, so the lines are netted here as before */
function bankOpeningNetOf(reply, own) {
  const entry = ((reply && reply.by_account) || {})[String(BANK_PAGE.acct)];
  if (entry) return Number.isInteger(entry.net_minor) ? entry.net_minor : null; /* anything but a whole number is not known */
  return openingNetOfLines(own);
}
/** CUR-1 D0: the net (Dr less Cr) of one bank ledger's lines through the money value type in the lines' own currency (CBMoney.addMinor / diffMinor); a line with no currency, or two currencies in one ledger, is NOT KNOWN (null), never summed as if in the shop's */
function openingNetOfLines(own) {
  const currency = own.length ? own[0].currency : null;
  if (own.some((line) => !line.currency || line.currency !== currency)) return own.length ? null : 0;
  let net = 0;
  own.forEach((line) => { net = CBMoney.addMinor(net, CBMoney.diffMinor(Number(line.dr_minor) || 0, Number(line.cr_minor) || 0, currency), currency); });
  return net;
}
/** the opening already saved for THIS bank ledger: { figure, date } · null = none · undefined = not read yet (the read is started, the page repaints when it lands). Kept per statement (BANK_PAGE.curKey). */
function bankOpeningSaved() {
  if (BANK_PAGE.openingSavedKey !== BANK_PAGE.curKey) {
    BANK_PAGE.openingSavedKey = BANK_PAGE.curKey;
    BANK_PAGE.openingSaved = undefined;
    api('booksOpeningSaved', { fresh: true }).then(function (reply) {
      const own = ((reply && reply.lines) || []).filter((line) => String(line.code) === String(BANK_PAGE.acct) && !line.party_id),
        net = bankOpeningNetOf(reply, own);
      BANK_PAGE.openingSaved = own.length ? { figure: net === null ? tx('not known') : bkbFig(Math.abs(net), undefined), date: bkDate(reply.date), day: String(reply.date || '').slice(0, 10) } : null;
      if (bankReadThroughOpening() && typeof bankExplain === 'function' && BANK_PAGE.rail) { bankExplain(); if (typeof bankBrs === 'function') bankBrs(); }
      bankPaint();
    }).catch(function (failure) { bkQuiet('bank-opening-saved', failure); toast(cbRefusalSaid(failure, bkWhy(failure))); /* not read, so it stays unknown and nothing is offered; the server's reason is said */ });
  }
  return BANK_PAGE.openingSaved;
}
/** the third answer's html: the offer button, or (an opening already saved for this account) the sentence with View, never a dead button; '' when neither */
function bankOpeningAnswer(facts) {
  if (facts.offer) return '<button data-cbsid="BKS014-B69" type="button" class="act" data-testid="bank-opening-record" onclick="bankOpeningRecord()">' + bkbE(txf('Record {figure} as the opening balance on {start} (books start)', facts.offer)) + '</button> ' + bankReviewButton('bank-opening-use', 'Review first', 'act', 'use') + '' + (facts.offer.before ? '<span class="pe-note" data-testid="bank-opening-before">' + bkbE(txn('{count} line is dated before your books start: it is already in this figure, so it is not added again.', '{count} lines are dated before your books start: they are already in this figure, so they are not added again.', facts.offer.before)) + '</span>' : '');
  if (facts.needCurrency) return bankOpeningUnworkedHtml(true);
  if (!facts.saved || (typeof bkbActing === 'function' && bkbActing())) return ''; /* View opens the Opening balances page, which a firm's seat has not */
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
  if (parsed && !said) return typeof bankTraversePaint === 'function' && bankTraversePaint(res, parsed); /* ACC-509: the summary and the one-line screen (cap-bank-traverse.js); false = the list under the band */
  res.innerHTML = said;
  bankLayout(false, false);
  return true;
}
/** ACC-509 (one objective once): a broken running balance is already a line of the band's "Right account?" facts ("Balance breaks on N lines of M"), so the amber box does not say it a second time, in cents; kept when no band is drawn (the file states no closing balance) */
const bankWarnSaidByBand = (words) => /does not follow from the line before/.test(words) && !!bankFigures();
/** CUR-1 D0: the one sentence when an opening is not worked out because the statement names no currency (its early lines are already off the Add list) */
function bankOpeningUnworkedHtml(unworked) {
  return unworked ? '<div class="pe-note" role="status" data-testid="bank-opening-unworked">' + bkbE(tx('The opening is not worked out: say which currency this statement is in.')) + '</div>' : '';
}
/** the warnings above a statement (up to three, then an ellipsis) as one amber box; '' when there are none */
function bankWarnHtml(parsed) {
  const warnings = bankWarnings(parsed).filter((words) => !bankWarnSaidByBand(words));
  return bankOpeningUnworkedHtml(!!parsed.opening_unworked) + (warnings.length ? '<div class="pe-warn" data-testid="bank-warn">⚠ ' + bkbE(warnings.slice(0, 3).join(' · ')) + (warnings.length > 3 ? ' …' : '') + '</div>' : '');
}
/** the band's actions: the one primary button and the More menu */
function bankBandActsHtml(figures) {
  return '<div class="bk-acts" data-testid="bank-actions">' + '<span id="bk_primary">' + bankPrimaryHtml(figures) + '</span>' + bankMoreHtml(BANK_PAGE.brs, BANK_PAGE.tab !== 'brs', (typeof CBBankBand !== 'undefined' ? CBBankBand.RIGHT_SLOT : '') + bankBandDetails(figures)) + '</div>'; /* ACC-509: the band's "Right account?" press has its place at the top of More */
}
/** the band when the file does not say the closing balance: the sentence and the one box to type it in, then the actions (W15-75) */
function bankBandTypeClosingHtml(acts) {
  return (
      '<div class="bk-band" data-testid="bank-finish-ask"><span>' + bkbE(bkbNoClosingWords()) + '</span>' +
      /* W15-75: the answer is typed HERE, in one step (the same box and button the Statement tab has: the library money input and button) */
      '<span class="bk-bal-quick" data-testid="bank-bal-quick">' + peAmt('bk_bal_q', BANK_PAGE.bal) + ' ' + peBtn('bank-bal-quick-go', 'Show the difference', "BANK_PAGE.bal=peVal('bk_bal_q');bankBrs();bankPaint()") + '</span>' +
      acts + '</div>'
    );
}

/* ── ACC-509 option A (Athi 10 Dec 2026, "follow the leaders"): the Bank page in two screens, the way Xero, QuickBooks and MYOB reconcile: 1 the summary, 2 ONE line with its answer card. bankTraversePaint is asked by bankPaintInstead; nothing is worked out here (every figure is the page's own, every answer is the shared painter on the Add sheet's controller). ── */
/** a new statement starts on the summary; the screen is kept per statement (BANK_PAGE.curKey) */
function bankTraverseReset() {
  if (BANK_PAGE.screenKey === BANK_PAGE.curKey) return;
  BANK_PAGE.screenKey = BANK_PAGE.curKey;
  BANK_PAGE.screen = 'summary';
  BANK_PAGE.lineKey = '';
}
/** the keys of the lines still to answer, in statement order: the Add sheet's own list (bkshToAddItems), never a second count */
function bankTraverseKeys() {
  return typeof BKSH !== 'undefined' && BKSH.ctl && BKSH.key === bkshKey() ? bkshToAddItems(BKSH.ctl.view()).map((item) => item.key) : [];
}
/** the ONE read of the statement into the sheet's controller. ACC-518: answers kept across a re-read (the opening recorded, bankOpeningRecorded) go back onto the new controller, once */
function bkshLoadStatement() {
  const said = BKSH.ctl.load(bkshBook().text, bkshBook().file && bkshBook().file.name);
  if (BKSH.carried && BKSH.ctl.adopt) BKSH.ctl.adopt(BKSH.carried);
  BKSH.carried = null;
  if (typeof bankRightApply === 'function') bankRightApply(); /* the right-account answer already given ticks the check's twin question */
  return said;
}
/** ACC-518: the blocker for the shared row painter (cfg.addBlocker): its words and the Record button; null when nothing holds Add */
function bankRowBlocker() {
  const blocker = bankAddBlocker();
  return blocker && { words: blocker.words, html: bankAddBlockerButton('bank-row-record') };
}
/** ACC-518: the Record button the blocker names (the banner's own press: one confirm, then POST /opening), '' when there is nothing to record */
function bankAddBlockerButton(testid) {
  const blocker = bankAddBlocker();
  if (blocker && blocker.confirm) return '<p class="pe-note" data-testid="' + testid + '-why">' + bkbE(blocker.words) + '</p><button data-cbsid="BKS014-B80" type="button" class="pri bk-primary" data-testid="' + testid + '-confirm" data-confirm="' + bkbE(blocker.confirm) + '" onclick="bankConfirmCheck(this.dataset.confirm)">' + bkbE(tx('Confirm and go on')) + '</button>';
  return blocker && blocker.offer ? '<button data-cbsid="BKS014-B71" type="button" class="pri bk-primary" data-testid="' + testid + '" onclick="bankOpeningRecord()">' + bkbE(blocker.words) + '</button>' : '';
}
/** ACC-518: the summary's Record button, or '' (a reader who may not act gets none: then the banner stays, so the question is never hidden without its button) */
function bankSummaryRecord() {
  return bkbReadOnly() ? '' : bankAddBlockerButton('bank-summary-record');
}
/** the words of the summary's one button, from the SAME count its sentence says (bkbToAnswer: "N of M lines to answer"), so the two never disagree (rehearsal 24 Dec: "0 of 5 lines to answer" beside "Answer the 1 line" after a reversal freed a line that still had its answer). Lines that need an answer: "Answer the N lines"; none needs one and `waiting` lines are answered but not in the books yet: the Add words of the list page, and the press opens those lines, where each has its Add */
function bankSummaryNextWords(waiting) {
  const needs = bkbToAnswer();
  return needs > 0 ? txn('Answer the {count} line', 'Answer the {count} lines', needs) : txn('Add {count} line to your books', 'Add {count} lines to your books', waiting);
}
/** BKS014-B72, the ONE definition of the press that opens the first line still to answer (the summary's and the lines page's) */
function bankAnswerButton(testid, label) {
  return '<button data-cbsid="BKS014-B72" type="button" class="pri bk-primary" data-testid="' + testid + '" onclick="bankTraverseAnswer()">' + bkbE(label) + '</button>';
}
/** the button of the summary: record the opening (the blocker's button, while the opening question is open) · answer the lines · sign off; '' for a reader who may do none */
function bankSummaryButtonHtml(figures, keys) {
  const signHtml = () => (typeof bankStoreSignButton === 'function' ? bankStoreSignButton() : '');
  if (bkbReadOnly()) return signHtml();
  const record = bankSummaryRecord(); /* ACC-518: the blocker's own button, the same words the row and the Add button say */
  if (record) return record;
  if (bankBeforeDoorHtml('bank-summary-before-door')) return bankBeforeDoorHtml('bank-summary-before-door').replace('class="act bb-door"', 'class="pri bk-primary"'); /* ACC-510b: every line is before the books start: the one button is the door to the opening balance */
  if (keys.length && bkbMayAct() && !bkbSeatNoPost()) return bankAnswerButton('bank-summary-answer', bankSummaryNextWords(keys.length));
  return figures.nil || figures.explained ? signHtml() : '';
}
/** the sentence under the figures is drawn only when it says more than the button (lines waiting, lines before the books start); otherwise only a screen reader hears it */
const bankSaySpoken = (waits, before, ready) => (waits || before || ready ? '' : ' sr-only');
/** the summary's "…" menu: Details first, then the page's own More items */
function bankSummaryMoreHtml() {
  const details = '<button data-cbsid="BKS014-B73" type="button" role="menuitem" class="bk-mi" data-testid="bank-summary-details-open" aria-expanded="false" onclick="bankMoreToggle(false);bankTraverseDetails(this)">' + bkbE(tx('Details')) + '</button>';
  return bankMoreHtml(BANK_PAGE.brs, BANK_PAGE.tab !== 'brs', details, true);
}
/** ACC-518: the summary says what holds Add, in the SAME words the row, the Add button and the title-row button say (bankAddBlocker); '' when nothing holds it */
function bankSummaryHeldHtml() {
  const held = bkbReadOnly() ? null : bankAddBlocker(), refused = !held && typeof BKSH !== 'undefined' && BKSH.ctl ? BKSH.ctl.view().refusal : ''; /* a statement the controller refused (a currency the books do not take) says why: no lines and no button was a dead end */
  return held ? '<p class="bkt-held" data-testid="bank-summary-held">' + bkbE(held.words) + '</p>' : refused ? '<p class="bkt-held" data-testid="bank-summary-refused">' + bkbE(refused) + '</p>' : '';
}
/** the title row's own buttons over a statement: the summary's one primary, or the line screen's arrows (the same button, in the title row's class); '' when no summary is drawn */
function bankSummaryPrimaryHtml() {
  if (document.querySelector('[data-testid="bank-line-screen"]')) return bankLineArrowsHtml();
  if (!document.querySelector('[data-testid="bank-summary"]')) return '';
  const figures = bankFigures();
  return figures ? bankSummaryButtonHtml(figures, bankTraverseKeys()).replace('class="pri bk-primary"', 'class="bkp-pri bk-primary"').replace(/<p class="pe-note"[^>]*>[^<]*<\/p>/, '') : ''; /* the title row holds the button only: its sentence is said once, in the summary card (it overlapped the title) */
}
/** what Details holds: money in and out, the three figures, the currency said once, who shows more, and "Not this account?" */
function bankSummaryDetailsHtml(figures) {
  const parts = ['<div class="bk-note" data-testid="bank-summary-totals">' + bkbE(CBBankBand.totalsLine(BANK_PAGE.parsed, bkbFig, tx, BANK_PAGE.stmtCur)) + '</div>',
    '<div class="bk-note" data-testid="bank-summary-figures">' + bkbE(txf('Statement {s} · Your books {b} · Difference {d}', { s: figures.statement, b: figures.books, d: figures.gap })) + '</div>',
    CBBankBand.detailsHtml({ currency: bkCur(), total: BANK_PAGE.parsed.lines.length, inBooks: bankLineCounts().inBooks, differenceWords: figures.dir, tid: 'bank-summary' })];
  return '<div class="bkt-details" id="bkt_details" data-testid="bank-summary-details" hidden>' + parts.join('') + (bkbReadOnly() ? '' : bkbWrongAccountButton('bank-summary-wrong', 'Not this account?')) + '</div>';
}
/** the two chips of the summary: where the statement stands (before the books start · in progress · matched) and whether the account looks right */
function bankSummaryChipsHtml(before, mismatch) {
  const counts = bankLineCounts(), toGo = counts.toAdd, waits = counts.waiting, status = before && !toGo ? 'Before your books start' : toGo ? 'In progress' : waits ? 'Waiting for the owner' : CBBankWaiting.state() === 'unknown' ? 'Not known' : 'Matched'; /* ACC-447b: Matched only when nothing waits and the waiting list was read */
  return '<div class="bkt-chips"><span class="bkt-chip' + (status === 'In progress' || status === 'Matched' ? ' sr-only' : '') + '" data-testid="bank-summary-status">' + bkbE(tx(status)) + '</span>' + (mismatch ? '<span class="bkt-chip" data-testid="bank-summary-account-ok">○ ' + bkbE(tx('Check the account')) + '</span>' : '') + '</div>';
}
/** screen 1: the account and period, opens to closes, the status, ONE sentence, ONE button, and the two ways on */
function bankSummaryHtml(figures) {
  const parsed = BANK_PAGE.parsed, facts = bankOpeningFacts(), offer = facts && facts.offer, keys = bankTraverseKeys(), before = bankBeforeStart().count;
  const waits = bankLineCounts().waiting, ready = bkbAwaitingAdd(), sentence = [CBBankBand.goWords({ toGo: bkbToAnswer(), total: parsed.lines.length, ready, beforeWords: bankBeforeStartWords() }), waits ? txn('{count} line is waiting for the owner. Nothing is posted until the owner accepts it.', '{count} lines are waiting for the owner. Nothing is posted until the owner accepts them.', waits) : ''].filter(Boolean).join(' ');
  const mismatch = facts && !offer;
  const barHtml = () => (bankLineCounts().inBooks ? CBBankBand.progressHtml({ total: parsed.lines.length, inBooks: bankLineCounts().inBooks }, 'bank-summary') : '');
  return (
    (facts && !bankSummaryRecord() ? bankOpeningHtml() : '') + /* the opening question stays asked (Add is held until it is answered) unless this summary's own button answers it */
    '<div class="bkt-sum card" data-testid="bank-summary"><h2 class="bkt-name sr-only" data-testid="bank-summary-account">' + bkbE(bkbAcctName() || BANK_PAGE.stmtAcct) + '</h2>' +
    '<div class="bkt-period" data-testid="bank-summary-period">' + bkbE((bkbAcctName() || BANK_PAGE.stmtAcct) + ' · ' + CBBankBand.periodText(parsed.from, parsed.to) + ' · ' + txn('{count} line', '{count} lines', parsed.lines.length)) + '</div>' +
    (typeof bankSummaryFiguresHtml === 'function' ? bankSummaryFiguresHtml(figures) : '') + (typeof bankSoOnTheWayHtml === 'function' ? bankSoOnTheWayHtml() : '') + /* mock 04: three LABELLED figures, no unlabelled range */
    bankSummaryChipsHtml(before, mismatch) + bankSummaryHeldHtml() +
    '<p class="bkt-say' + bankSaySpoken(waits, before, ready) + '" data-testid="bank-summary-say" aria-live="polite">' + bkbE(sentence) + '</p>' +
    barHtml() + /* the bar says how far the answers are: not drawn at 0 */
    '<div class="bkt-acts">' +
    '<button data-cbsid="BKS014-B74" type="button" class="bks-link" data-testid="bank-summary-all" onclick="bankTraverseGo(\'all\')">' + bkbE(tx('All lines')) + '</button>' +
    bankSummaryMoreHtml() + '</div>' + bankSummaryDetailsHtml(figures) + '</div>'
  );
}
/** the arrows of the line screen, for the TITLE ROW (the slot the summary's primary also uses): ‹ Previous · "2 of 32" · Next ›; '' when no line screen is drawn */
function bankLineArrowsHtml() {
  if (!document.querySelector('[data-testid="bank-line-screen"]')) return '';
  const keys = bankTraverseKeys(), at = keys.indexOf(BANK_PAGE.lineKey);
  return '<span class="bkt-arrows"><button data-cbsid="BKS014-B76" type="button" class="bkt-arrow" data-testid="bank-line-prev" aria-label="' + bkbE(tx('Previous')) + '" onclick="bankTraverseStep(-1)"' + (at > 0 ? '' : ' disabled') + '>‹</button>' +
    '<span class="bkt-of" data-testid="bank-line-of">' + bkbE(txf('{n} of {m}', { n: at + 1, m: keys.length })) + '</span>' +
    '<button data-cbsid="BKS014-B77" type="button" class="bkt-arrow" data-testid="bank-line-next" aria-label="' + bkbE(tx('Next')) + '" onclick="bankTraverseStep(1)"' + (at < keys.length - 1 ? '' : ' disabled') + '>›</button></span>';
}
/** screen 2: ONE line: ← Summary, the question with its answer card and directly under it the ONE button, the statement beside it (arrows are in the title row) */
function bankLineScreenHtml() {
  return (
    '<div class="bkt-line" data-testid="bank-line-screen"><div class="bkt-top"><button data-cbsid="BKS014-B75" type="button" class="bks-link" data-testid="bank-line-back" onclick="bankTraverseGo(\'summary\')">← ' + bkbE(tx('Summary')) + '</button></div>' +
    '<div class="bkt-pair"><div class="bkt-main"><div id="bkt_host" data-testid="bank-line-host"></div>' +
    '<div class="bkt-foot"><button data-cbsid="BKS014-B78" type="button" class="bkp-pri bk-primary" id="bkt_add" data-testid="bank-line-add" onclick="bankTraverseAdd(this)">' + bkbE(tx('Add this line')) + '</button><button data-cbsid="BKS014-B81" type="button" class="bks-link" id="bkt_only" data-testid="bank-line-only" onclick="bankTraverseAdd(this)" hidden>' + bkbE(tx('Only this one')) + '</button></div></div>' +
    (typeof bankLineBesideHtml === 'function' ? bankLineBesideHtml() : '') + '</div></div>' /* walk row 31: the statement beside the question, the open line marked */
  );
}
/** the answer card of the open line: repaint it from the controller, and the Add button's state */
function bankTraverseCard() {
  const host = bkbEl('bkt_host');
  if (!host || !BANK_PAGE.ui || !BKSH.ctl) return;
  BANK_PAGE.ui.paint(BKSH.ctl.view());
  const add = bkbEl('bkt_add'), closed = bankLineClosedWhy();
  if (add) add.disabled = !!closed || !BKSH.ctl.readyCount();
  bankLikeSync(add, closed);
  if (add && closed) { add.textContent = tx('Month closed'); add.title = closed; } /* walk row 47: a line in a locked month offers no Add; the lock's own words are its title */
}
/** "Add this and the N like it": when the open line is a guess and N others of its group (the Guessed tab's own groups) are too, the primary names them and "Only this one" is the plain add; N = 0 shows nothing extra */
function bankLikeSync(add, closed) {
  const group = !closed && typeof bghLikeGroup === 'function' ? bghLikeGroup(BANK_PAGE.lineKey) : { keys: [] }, like = group.keys.length - 1, only = bkbEl('bkt_only');
  if (!add || !only) return;
  add.setAttribute('data-like', like > 0 ? '1' : '');
  if (like > 0) { add.disabled = false; add.textContent = txf('Add this and the {n} like it', { n: like }); }
  only.hidden = like < 1; /* the count is said in the guess card (bank-preview-ui-parts.js guessHead) */
}
/** the lock's words when the open line sits in a locked month, else '' */
function bankLineClosedWhy() {
  const items = (BKSH.ctl && BKSH.ctl.view().items) || [], line = items.filter((item) => item.key === BANK_PAGE.lineKey)[0];
  return line && line.state === 'closed' ? String(line.why || tx('This month is locked.')) : '';
}
/** the answers on this page changed (the shared painter's `changed`): the card and the Add button read the controller again */
function bankTraverseChanged() {
  if (typeof bkshPageFollows === 'function') bkshPageFollows();
  bankTraverseCard();
}
/** screen 2 painted into the page: the key in view (or the first still to answer); '' when there is nothing left, so the caller says the summary */
function bankLinePaint(res) {
  const keys = bankTraverseKeys();
  if (!keys.length) return false;
  const at = Math.max(0, keys.indexOf(BANK_PAGE.lineKey));
  BANK_PAGE.lineKey = keys[at];
  res.innerHTML = bankLineScreenHtml();
  BKSH.ctl.only(BANK_PAGE.lineKey);
  BANK_PAGE.ui = bkshPageUi(bkbEl('bkt_host'), bankTraverseChanged, BANK_PAGE.lineKey);
  bankTraverseCard();
  bankLayout(true, false);
  bankTraverseAfter();
  return true;
}
/** what bankPaint does after the list, said here for the two screens: the Back stack and the Statements box */
function bankTraverseAfter() {
  const body = bkbEl('bk_body');
  if (body) body.classList.toggle('bk-line-on', BANK_PAGE.screen === 'line'); /* the line page has ONE back link ("← Summary"): the trail's "← Bank" and "as at" line step aside (bank-hub.css) */
  if (typeof bankHomeEnter === 'function') bankHomeEnter();
  if (typeof bankStmtPaint === 'function') bankStmtPaint();
}
/** the page asks: paint a traverse screen instead of the band and list? true when it did (cap-bank-opening.js bankPaintInstead) */
function bankTraversePaint(res, parsed) {
  if (!parsed || !parsed.lines.length || BANK_PAGE.tab === 'brs') return false;
  bankTraverseReset();
  const figures = bankFigures();
  if (!figures || BANK_PAGE.screen === 'all') return false;
  if (BANK_PAGE.screen === 'line' && bankLinePaint(res)) return true;
  if (BANK_PAGE.screen === 'line') bankTraverseLeave();
  res.innerHTML = bankSummaryHtml(figures);
  bankLayout(true, false);
  bankTraverseAfter();
  return true;
}
/** leave the one-line screen: the controller answers for the whole statement again */
function bankTraverseLeave() {
  BANK_PAGE.screen = 'summary';
  if (typeof BKSH !== 'undefined' && BKSH.ctl) BKSH.ctl.only('');
}
/** move to the summary, the list of all lines, or (answer) the first line to answer */
function bankTraverseGo(screen) {
  if (screen !== 'line' && typeof BKSH !== 'undefined' && BKSH.ctl) BKSH.ctl.only('');
  BANK_PAGE.screen = screen;
  bankPaint();
}
/** the summary's button: the first line still to answer; the whole list when the sheet's controller is not there yet */
function bankTraverseAnswer() {
  if (typeof bwnOn === 'function' && bwnOn() && typeof bhtBankState === 'function' && bhtBankState().data) return bwnDoor(BANK_PAGE.acct, bkhMonthOf()); /* the payee list of this statement; with no statements box there is no step 2 to go to, so the one-line screen opens */
  if (!bankTraverseKeys().length) return bankTraverseGo('all');
  BANK_PAGE.lineKey = '';
  bankTraverseGo('line');
}
/** Previous (-1) and Next › (+1): the neighbouring line still to answer */
function bankTraverseStep(by) {
  const keys = bankTraverseKeys(), at = keys.indexOf(BANK_PAGE.lineKey) + by;
  if (at < 0 || at >= keys.length) return;
  BANK_PAGE.lineKey = keys[at];
  bankPaint();
}
/** Add this line: the Add sheet's own press (the owner's word, ONE post), then the next line (the repaint finds this one gone) */
async function bankTraverseAdd(button) {
  if (button && button.getAttribute('data-like') === '1') return bghLikePress(BANK_PAGE.lineKey, bankPaint); /* the group's Yes asks, posts, then repaints */
  await bkshAdd(button);
  bankPaint();
}
/** Details: open and close the figures under the summary */
function bankTraverseDetails(button) {
  const box = bkbEl('bkt_details');
  if (!box) return;
  box.hidden = !box.hidden;
  button.setAttribute('aria-expanded', String(!box.hidden));
}
