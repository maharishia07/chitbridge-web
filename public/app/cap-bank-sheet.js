/* cap-bank-sheet.js — the Bank view's "Add to your books" SHEET (FIN-117): the statement's lines against the books, the questions each line asks, one confirm that says what it reaches, then the lines posted.
 * OWNS      bankSheetOpen (the sheet) · the controller's in-app options (ledger, post, parties, learned rules, who may post) · the confirm and the posting of the ready lines · the read of the books after.
 *           The flow is public/app/bank-preview.js (the same module the no-login demo runs), the lines are painted by public/app/bank-preview-ui.js, each line is posted by public/app/cap-bank-post.js.
 * CALLED BY cap-bank.js (the primary Add button in the band, and Add missing on a line: bankAdd → bankSheetOpen). Loaded by public/accounts.html after cap-bank.js.
 * FLOW      bankSheetOpen → countrySetup (tax registered? unknown stays unknown) → CBBankPreview.create({ ledger: bkshBook().ledger, post: CBBankPost.adapter }) → load(bkshBook().text) → CBBankPreviewUI.mount → answers → Add N → CBAction.ask (reach) → postReady → bankLedger → paint
 * ⭐ THE STATEMENT NEVER LEAVES THE DEVICE: bkshBook().text is read by the engine here; what is sent is each confirmed entry (kind, date, amount, narration, one client_ref), as before.
 * ⭐ THE PAGE COMPUTES NO MONEY and defaults no unasked fact: the entry, its tax and its totals are the engine's; a registered shop is asked what tax a charge is (bank-preview.js heldHere_), an unknown registration asks nothing and claims nothing.
 * IDS       BKS014-U03 (the sheet) · BKS014-B16 (Add) · BKS014-B17 (Close) · BKS014-B18 (the Add button in the band, drawn by cap-bank.js bankPrimaryHtml). CARD 16-finance/bank-reconciliation-and-bank-rail
 */
'use strict';
const bkshBook = () => BANK_PAGE; /** the Bank view's own state (cap-bank.js declares BANK_PAGE; this file reads it through one door) */
/** the shop's own login (the page's isOwner: a co-assist is not the owner); false where the page has none */
const bkshIsOwner = () => typeof isOwner === 'function' && isOwner() && !(typeof bkReadOnlySeat === 'function' && bkReadOnlySeat()); /* W15-71: an auditor's seat never reads as the owner */
const BKSH = { regSaid: '', answersSaid: '', ctl: null, ui: null, row: null, key: '', taxRegistered: null, inputCredit: null, gstBasis: null, posting: false, said: null, refs: null }; /** the one way another file reads it */ function bkshNow() { return BKSH; }
/** the statement the answers belong to: the account and the file's hash; the controller (and every answer on it) is kept for this key, so closing the sheet never loses them */
const bkshKey = () => String(bkshBook().stmtAcct || bkshBook().acct) + ':' + ((bkshBook().file && bkshBook().file.hash) || '');
/** the engine parts the sheet needs, or null when the page did not load them */
function bkshEngine() {
  const parts = { recon: window.CBBankRecon && Object.assign({}, window.CBBankRecon, { parse: (text, options) => CBBankPreviewCheck.parse(window.CBBankRecon, text, options) }), project: window.CBBankProject, entry: window.CBBankEntry, statementCheck: window.CBBankStatementCheck };
  return parts.recon && parts.project && parts.entry ? parts : null;
}
/** the shop's bank ledger as the preview reads it: every line carries its currency; read again after a post through bankLedger */
function bkshLedger() {
  const cur = String(bkCur() || '').toUpperCase(),
    lines = (bkshBook().ledger || []).map((item) => Object.assign({}, item, { currency: cur }));
  return { lines, opening_minor: Number((bkshBook().ledgerRaw || {}).opening_minor) || 0, posted_refs: lines.map((item) => item.ref).filter(Boolean).concat(bkshLateRefs()) };
}
/** W15-85: the lines posted in a LATER month because their own was locked: the books' ledger for the statement's dates cannot show them, the bank log does (found by their own ref, never by date) */
const bkshLateRows = () => (bankStoreState.posted || []).filter((row) => row.ref && CBBankLock.lateWords(row));
const bkshLateRefs = () => bkshLateRows().map((row) => row.ref);
const bkshLateOf = (ref) => CBBankLock.lateWords(bkshLateRows().filter((row) => row.ref === ref)[0]);
/** the card sales the books still hold on the card clearing account (the rail's books answer, when it sends them): a settlement that arrives net of a fee is read against them (BB-04) */
const bkshCardSales = () => ((bkshBook().rail && bkshBook().rail.books && bkshBook().rail.books.card_sales) || []).slice();
/** the parties the books know, in the shape the engine compares names against: every customer and supplier of the shop (GET /bank/rail books), else the rail's own list */
function bkshParties() {
  const all = (bkshBook().rail && bkshBook().rail.books && bkshBook().rail.books.parties) || [];
  if (all.length) return all.filter((item) => item.id && item.name);
  const known = (bkshBook().rail && bkshBook().rail.parties) || [];
  return known.map((item) => ({ id: item.party_id, name: item.name || '', kind: item.kind || item.role || undefined })).filter((item) => item.id && item.name);
}
/** the ledger account that already has this name — the same name twice would be refused: the one that is there is the one meant; undefined when none */
function bkshAccountNamed(known, name) {
  return ((known && known.accounts) || []).filter((item) => !item.is_group && String(item.name).toLowerCase() === name.toLowerCase())[0];
}
/**
 * the owner's own savings (or other bank) account, added where the transfer asks for it: the one door the chart uses (POST /accounts under the shop's bank group), then the accounts are read again,
 * so the "moved between my own accounts" answer can name it. Answers { ok, code } or { ok: false, why }.
 */
async function bkshAddOwnAccount(name) {
  const main = (bkshBook().accts || []).filter((item) => item.role === 'bank')[0];
  try {
    const known = await api('booksAccounts', { fresh: true }), same = bkshAccountNamed(known, name);
    const made = same ? { account: same } : await api('booksAccountAdd', { body: { name, parent_code: main ? main.parent_code : undefined } });
    const again = await api('booksAccounts', { fresh: true });
    bkshBook().accts = (again && again.accounts) || bkshBook().accts; BANK_PAGE.accts = bkshBook().accts; /* P1-5: Bank home and Add a statement read the page's list: one reader, refreshed here */
    return { ok: true, code: String((made && made.account && made.account.code) || '') };
  } catch (failure) {
    return { ok: false, line: true, why: bkWhy(failure, tx('Could not add the account')) };
  }
}
/** true / false as the shop said, null when it did not say (SET-49: unknown is not false, nothing is claimed on it); 'unread' when the read failed: the sheet then ASKS the tax kind and says so, so a registered shop's charge is never posted untaxed by a failed read */
async function bkshRegistered() {
  try {
    const answer = (await Promise.all([api('countrySetup'), CBBankPlace.warm(api)]))[0] || {} /* the shop's own state, read at every open: the engine splits India's money-in tax by it */; BKSH.gstBasis = (answer.asked || {}).basis; BKSH.inputCredit = CBTaxReg.creditOf(answer); BKSH.registeredOn = (answer.tax || {}).registered_on || undefined; /* FIN-116b: the server's own word (tax.input_credit), read by the one CBTaxReg helper */ /* W-11: the SAME read carries the shop's stored cash-or-accrual answer */
    return answer.tax && typeof answer.tax.registered === 'boolean' ? answer.tax.registered : null;
  } catch (failure) {
    bkQuiet('bank-sheet-registration', failure); BKSH.inputCredit = null;
    BKSH.regSaid = cbRefusalSaid(failure, txf('Could not check whether the shop is registered for {tax}, so each charge asks what {tax} it carries.', { tax: packWord('taxName') })); /* the sheet's first words, with the api's code */
    return 'unread';
  }
}
function bkshGstBasisOpt() { return ['cash', 'accrual'].includes(BKSH.gstBasis) ? { gst_basis: BKSH.gstBasis } : {}; } /* W-11: only exactly cash or accrual from Country setup (asked.basis); unset stays asked, never defaulted; the sheet only reads it */
/** the shop's own bank ledger stands in for "bank" on the entry: the statement's own account, never a fixed Bank */
function bkshModeOf(body) {
  const own = bkshBook().stmtAcct || bkshBook().acct,
    mode = bkbModeOf(bkshBook().accts, own) || (bkbModeOf(bkshBook().accts, own, 'payment') || {}).account || null, /* FW4-02: a bank ledger the owner added (no role) stands in by its CODE; the engine's one resolver (end_) checks it is a cash or bank ledger */
    swap = (key) => (body[key] === 'bank' ? mode : body[key]);
  if (!mode) return body;
  return Object.assign({}, body, { paid_from: swap('paid_from'), into: swap('into'), from: swap('from'), to: swap('to') });
}
/** FIN-116: a shop that SAID it is not registered claims no tax credit on a charge (the engine reads input_credit:false); registered, unknown or unread passes nothing, so the engine's own default stands */
function bkshInputCredit() {
  return BKSH.inputCredit === true ? (BKSH.registeredOn ? { registered_on: BKSH.registeredOn } : {}) : { input_credit: false }; /* only the server's true claims; false, absent, unread: no credit, and the sheet's first words say so */
}
/** the answers this seat may not give (a sale with no invoice, the owner's money): the one firm rule of cap-bank-post.js, handed to the engine's list */
const bkshRefusedOpt = () => ({ refused: CBBankPost.firmRefusal(bkshSignedIn(), 'walkin_day') ? ['sale', 'owner_capital'] : [] });
/** the registration answer the preview takes: an unread answer asks each charge its tax kind (true), a said answer stands, unknown stays unknown */
function bkshTaxRegisteredFor(answer) {
  return answer === true || answer === 'unread' ? true : answer;
}
/** who is signed in, as the post adapter reads it: the shop's own login is the owner */
function bkshSignedIn() {
  if (typeof CBBooksActing !== 'undefined' && CBBooksActing.isAdviser()) return { role: 'adviser', posts: CBBooksActing.posts(), proposes: typeof CBBooksActing.proposes === 'function' && CBBooksActing.proposes() }; /* the grant's posting, known up front; the server decides */
  if (bkshIsOwner()) return { role: 'owner' };
  return { role: typeof bkIsBookkeeper === 'function' && bkIsBookkeeper() && BK_SEAT.post ? 'bookkeeper' : 'other' }; /* W26: may record entries (the server's may.post), not lock or reopen */
}
/** the books account the statement is for */
function bkshStatementAccount() {
  const code = String(bkshBook().stmtAcct || bkshBook().acct);
  return (bkshBook().accts || []).filter((item) => String(item.code) === code)[0] || {};
}
/** the entries already posted from bank lines, by ref: { ref → { at, by, entry_no } } (the check names who and when per line) */
function bkshPostedFeed() {
  const feed = {};
  (bankStoreState.posted || []).forEach((row) => {
    if (!(typeof bankEntryReversed === 'function' && bankEntryReversed(row.entry_no))) feed[row.ref] = { at: row.made_at, by: bankStoreMadeBy(row), entry_no: row.entry_no, for_client: !!row.for_client };
  });
  return feed;
}
/** a line stored before the bank's own ref became the key is still paired with the entry it made: posted[new ref] takes posted[old ref] */
function bkshPairOldRefs(engine, posted, refs, lines) {
  const olds = typeof engine.project.oldRefsOf === 'function' ? engine.project.oldRefsOf(lines, bkshRefAccount(), lines) : []; /* engines #153/#154: guard until the engines adopt carries it */
  olds.forEach((old, at) => {
    if (old && posted[old] && !posted[refs[at]]) posted[refs[at]] = posted[old];
  });
}
/**
 * B5: the pairing of a statement line with the entry it made, ONE TO ONE BY OCCURRENCE: the line's own client_ref (the engine's refsOf: bank:<fingerprint>-<n>) and the posted record (ref → entry_no).
 * Two equal lines on one day carry two refs, so after posting each is paired with its own entry (never by amount and date alone). Nothing is worked out here: the engine's match() reads both.
 */
function bkshPairing(lines, more) {
  const engine = bkshEngine(),
    posted = {};
  if (!engine || !engine.project.refsOf || !lines || !lines.length) return { line_refs: undefined, posted: undefined };
  (bankStoreState.posted || []).concat(more || []).forEach((row) => { /* more: the posted lines of the account's other statements' days (cap-bank-others-open.js); the page's own read holds its statement's days only */
    if (row.ref && row.entry_no && !(typeof bankEntryReversed === 'function' && bankEntryReversed(row.entry_no))) posted[row.ref] = row.entry_no; /* FINDINGS row 23: an entry the ledger shows reversed no longer makes its line "in the books" */
  });
  Object.keys(bkshBook().postedLocal || {}).forEach((ref) => {
    if (!(typeof bankEntryReversed === 'function' && bankEntryReversed(bkshBook().postedLocal[ref]))) posted[ref] = bkshBook().postedLocal[ref]; /* what this very session posted: its reply named the entry, so the pairing never waits for the log */
  });
  const made = BKSH.ctl?.pairsMade?.() || {};
  Object.keys(made).forEach((ref) => {
    if (!(typeof bankEntryReversed === 'function' && bankEntryReversed(String(made[ref]).split('#')[0]))) posted[ref] = String(made[ref]).split('#')[0]; /* "Same payment": the owner said which entry this line is; the page counts it too (the id is entry_no#line) */
  });
  const refs = engine.project.refsOf(lines, bkshRefAccount(), lines);
  bkshPairOldRefs(engine, posted, refs, lines);
  return typeof bankAnsweredPairing === 'function' ? bankAnsweredPairing(lines, refs, posted) : { line_refs: refs, posted };
}
/** the ONE account key every statement-line ref is fingerprinted with: the ledger CODE, the same the statement check hands back (fingerprint_account) and the controller posts with. A name here made the page pair by other refs than the entries were posted under (B5, reload showed twins as "Not on the statement") */
function bkshRefAccount() {
  return String(bkshStatementAccount().code || bkshBook().acct);
}
/** walk A06: true when this statement row is the very file the page is showing, signed now */
function bkshIsOwnSignedFile(row, viewedHash) {
  return !!(viewedHash && row.file_hash === viewedHash && typeof bankStoreSignedNow === 'function' && bankStoreSignedNow());
}
/** the carried figures the statement check compares: this account, the books' balance before the statement (the ledger read, never summed here), the reconciled statements and the posted feed */
function bkshCheckInput() {
  const acct = bkshStatementAccount();
  const asAtOpening = () => ((bkshBook().ledgerRaw || {}).asat || {}).opening_minor;
  return {
    today: bkToday(),
    accounts: [{ id: String(acct.code || bkshBook().acct), name: acct.name || null, number: bkshHeldNumber() }],
    saved_account_id: String(acct.code || bkshBook().acct) /* the owner already picked this account for the statement in the Bank view */,
    books: { opening_minor: asAtOpening() }, opening_explained: typeof bankSoExplainsOpening === 'function' && typeof bankStatedOpening === 'function' && bankSoExplainsOpening(Number(bankStatedOpening().minor) - Number(asAtOpening())), /* R7-02: the statement's own day before, never the window's · FIN-261: carried items explain it */ /* sum-ok: the statement file's opening, read on this device, less the books' opening: handed to the carried-items check, shown nowhere; the server does not hold the file's figure */
    log: { statements: bkshLoggedStatements() }, gap_lines: bkshBook().gapLines || undefined, /* the books' line dates in the gap the engine named (bhdSheetGapRead); absent = the engine keeps its warning */
    posted: bkshPostedFeed()
  };
}
/** the account number the bank file carries, or null */
function bkshHeldNumber() {
  return typeof bkbHeldNumber === 'function' && bkbHeldNumber() ? bkbHeldNumber() : null;
}
/** the hash of the stored file the page is showing, if any */
function bkshViewedHash() {
  return bankStoreState.view && bankStoreState.view.file && bankStoreState.view.file.hash;
}
/** the reconciled statements the check compares against */
function bkshLoggedStatements() {
  const viewedHash = bkshViewedHash();
  /* walk A06: the page that SHOWS a signed month from its own stored file is not loading that file again: its own sign-off is not "already reconciled" against itself (another file for the same days still is) */
  return bkhWithKept(bkshStatementAccount().code, (bankStoreState.statements || []).filter((row) => !bkshIsOwnSignedFile(row, viewedHash)).map((row) => Object.assign({ made_by: bankStoreSignerFull(row) || null, made_at: row.at }, row)), (bkshBook().parsed || {}).from); /* FW3-02: the log, plus the previous statement of THIS account that is only kept */
}
/** the controller for this statement: the books it reads, the adapter that posts, the pack's country and the rules this device learned */
function bkshController() {
  const country = bkbCountry(),
    signedIn = bkshSignedIn(),
    acct = bkshStatementAccount();
  return CBBankPreview.create({
    engine: bkshEngine(),
    currency: String(bkCur() || '').toUpperCase(),
    account: bkshRefAccount(),
    ledger: bkshLedger,
    post: bkshGuardPost(CBBankPost.adapter({ api: typeof bktDoor === 'function' ? bktDoor(api, () => bkshStatementAccount().code) : api, who: signedIn, modeOf: bkshModeOf, settleOf: () => bkbModeOf(bkshBook().accts, bkshBook().stmtAcct || bkshBook().acct, 'payment'), statementCode: () => bkshStatementAccount().code, stampBody: (body) => (bkshBook().fileId ? Object.assign({}, body, { statement_file_id: bkshBook().fileId }) : body), /* a statement read from a KEPT file names it on every entry it posts (api b942, Undo this statement) */ sendChit: (v) => CBChitSend.send(v) /* the ONE construct that mints a chit (app.html): a bank sale is sent through it, quiet */ })),
    afterParse: (parsed) => (typeof bankOpeningAfterParse === 'function' ? bankOpeningAfterParse(parsed) : parsed), lockedMonth: (date) => CBBankLock.lockedOf(bkshMonthRows(), date) /* the months the server says are locked (GET /periods): said before any work, on the band and on each line */,
    lateOf: bkshLateOf,
    statementCurrency: () => bkshBook().stmtCur || null,
    amountText: bkshAmountText,
    needsYou: () => (BKSH.key === bkshKey() ? bankLineCounts().toAnswer : null) /* FIN-154: the popup's "still need you" is the page's own count */,
    checkInput: bkshCheckInput, place: CBBankPlace.placeOf /* the place of supply each line is handed: the person's pick, else the shop's own state tagged assumed */,
    postable: CBBankPost.POSTABLE,
    holds: (partyId) => CBPaySpread.readBills(api, partyId, String(bkCur() || '').toUpperCase()),
    typeOf: CBBankPost.typeOf,
    taxRegistered: bkshTaxRegisteredFor(BKSH.taxRegistered),
    pairing: bkshPairing,
    loans: () => bkshBook().loans || [] /* GET /books/loans: the picker of a loan instalment line */,
    loanNeed: CBBankPost.loanNeed /* the ONE test of what a loan line still lacks (cap-bank-post.js): the sheet and the press read the same */,
    suggestOpts: Object.defineProperty(Object.defineProperty(Object.defineProperty(Object.defineProperty({ country, bank_sales: true /* B2: a credit from an existing customer with no open invoice is proposed as a sale */, ...bkshInputCredit(), ...bkshGstBasisOpt(), ...bkshRefusedOpt(), ...CBBankPlace.shopOpt(), lodged_bas: bkshBook().lodged || [] /* GET /books/gst/lodged: a tax payment that equals a lodged net is proposed as GST (engine reads net_minor) */, learned: bkaRulesBeside(bkbRules()), bank_account: bkwAccount(), parties: bkshParties(), receipts: bkshBook().receipts || [] /* the cleared receipts a returned cheque can reverse (cap-bank.js bankReceipts) */, }, 'open_items', { enumerable: true, get: bkbOpenItems } /* FW3-01c: read per answer, so an Add that moved the books (bankRun reads the rail again) never leaves a paid invoice on offer */), 'own_accounts', { enumerable: true, get: bkshOwnAccounts }), 'statement_account', { enumerable: true, get: bkshStatementOwn }), 'card_sales', { enumerable: true, get: bkshCardSales }) /* read per answer: an account added in this sheet is on the list at once */,
    parseOpts: { country, currency: bkshBook().stmtCur || undefined, preset: bkshBook().preset || undefined }
  });
}
/** a carried amount as the page writes it: plain, the currency is said once on the page (bkbFig, cap-bank.js) */
const bkshAmountText = (value) => bkbFig(CBBankPreview.minorOf(value), (value && value.currency) || undefined);
/** the name the shop's own chart gives an account key ("gst_collected" → "GST collected"); '' when the chart has none */
const bkshAccountName = (role) => ((bkshBook().accts || []).filter((item) => item.role === role)[0] || {}).name || '';
const bkshEl = (id) => document.getElementById(id);
/** the sheet's own words under the title: the band's ONE truth (bankFigures, cap-bank.js), so the page and the sheet never say two things; nothing here is worked out */
/** the counts every place reads: the lines still to add, how many of them are ready, how many wait for an answer (the controller's own items, counted once) */
function bkshToAddItems(model) {
  const standing = bkbStandingByKey();
  return (model.items || []).filter((item) => ['need', 'lock', 'ready'].includes(standing[item.key])); /* ACC-510 / ACC-447b: a line before the books start or held for the owner is never "to add" */
}
function bkshStrip() {
  const fig = typeof bankFigures === 'function' ? bankFigures() : null; /* P2-10: currency on every figure of the month page */
  if (!fig || BKSH.ctl.only()) return '';
  const count = bankLineCounts();
  return txf('{total} to add · {ready} ready · {needs} need an answer', { total: txn('{count} line', '{count} lines', count.toAnswer + count.ready), ready: count.ready, needs: count.toAnswer }) + ' · ' + bkshFigures(fig) + (BANK_PAGE.to ? ' · ' + txf('as at {date}', { date: bkDate(BANK_PAGE.to) }) : '');
}
function bkshFigures(fig) { /* one line answered: that line alone, the statement's figures stay on the page */
  return txf('Statement {s} · Books {b} · Difference {d} · Unexplained {u}', {
    s: fig.statement,
    b: fig.books,
    d: fig.gap,
    u: fig.unexplained
  });
}
/** the sheet's one say-line: red for what went wrong, green for what was added */
function bkshSay(words, good) {
  const node = bkshEl('bks_say');
  if (!node) return void (words && toast(words)); /* the one-line view has no sheet open: the press still says what it did, never nothing (ACC-447) */
  node.textContent = words || '';
  node.className = good ? 'pe-ok' : 'pe-bad';
}
/** what the pairs and moved months of the controller say now: the page repaints only when this changes (W3-10: a controller made without a baseline made the FIRST answer of any kind a full repaint, which folded the open row) */
function bkshPairSig() {
  return JSON.stringify((BKSH.ctl.pairsMade && BKSH.ctl.pairsMade()) || {}) + JSON.stringify((BKSH.ctl.movedMonths && BKSH.ctl.movedMonths()) || {});
}
/** paint the sheet again from the controller: the strip, the lines, and the Add button with its count */
/** a "Same payment" answer is the page's truth too: when the pairs changed, the page counts its lines again (no read: the engine's match with the pairs added) */
function bkshPageFollows() {
  const kept = typeof bankAnsweredKeep === 'function' && bankAnsweredKeep(BKSH.ctl, bkshEngine(), bkshRefAccount()); /* FIN-195: a Yes pressed now is written as a mark before the page counts again */
  const pairs = bkshPairSig();
  if (pairs === BKSH.pairSig && !kept) return;
  BKSH.pairSig = pairs;
  if (typeof bankExplain === 'function' && typeof bankPaint === 'function') {
    bankExplain();
    bankPaint();
  }
  if (kept) BKSH.ctl.answer('ledger_read', Date.now()); /* the sheet works the line again, now from the mark */
}
/** the auditor's holds on the suppliers of this statement, read once; the page follows when something new came in (the press asks again: cap-bank-post stopHeld) */
function bkshReadHolds() {
  BKSH.ctl.readHolds().then((more) => { if (more) { bkshPaint(); bkshPageFollows(); } }, (failure) => cbQuiet('cap-bank-sheet: the bills on hold could not be read', failure));
}
/** paint the sheet: the strip, the lines, and the Add button with the count it will add */
function bkshPaint() {
  if (!bkshEl('bks_strip')) return; /* the quick add on the Bank page: the sheet is not open, the page repaints from bankRun */
  const model = BKSH.ctl.view(),
    addButton = bkshEl('bks_add'),
    ready = BKSH.ctl.readyCount();
  bkshEl('bks_strip').textContent = bkshStrip();
  if (model.parsed) BKSH.ui.paint(model);
  if (model.refusal) bkshSay(model.refusal, false);
  if (addButton) {
    addButton.disabled = !ready || BKSH.posting;
    addButton.textContent = ready ? (BKSH.ctl.only() || ready === 1 ? tx('Add this line to your books') : txf('Add these {n} ready lines', { n: ready })) : tx('Nothing ready to add');
  }
}
/** the question the Add press asks first: how many entries, how much, which dates, how many new parties, how many still need you (the engine's own carried totals) */
function bkshAsk() {
  const said = BKSH.ctl.confirmText();
  if (!said) return null;
  return { title: tx(said.title), body: said.lines.map((words) => '<p>' + bkbE(words) + '</p>').join(''), yes: tx('Add to your books'), danger: false };
}
/** R7-03: a press that sent nothing says why (the controller's reason, else plain words), never "0 added"; true when it said so */
function bkshNothingSent(done) {
  if (!done.blocked && (done.added || done.failed || done.held)) return false;
  BKSH.posting = false;
  bkshSay(tx(done.blocked || CBBankWords.say('nothingReady')), false);
  bkshPaint();
  return true;
}
/** what the Add press says it did: the lines added, the ones refused, and (BB-P1-2, owner_approves) the ones sent to the owner to approve; a press that only sent lines to the owner says only that, never "0 added" */
function bkshAddedWords(done) {
  if (done.tried === 1 && done.repeated === 1) return tx('Already in your books'); /* one line pressed and the server had it: it added nothing now (another window, or the first press) */
  const added = done.failed ? txf('{a} added, {f} not added: each says why on its line.', { a: done.added, f: done.failed }) : done.added || !(done.held || done.asking) ? txf('{a} added to your books.', { a: done.added }) : '';
  return [added, done.asking ? txf('{n} may already be recorded: choose Same money or A second payment on each.', { n: done.asking }) : '', done.held ? bankHeldWords(done.held) : ''].filter(Boolean).join(' ');
}
/** the one write: confirm, post the ready lines one at a time, read the books again, paint what happened on each line */
async function bkshAdd(btn) {
  const question = bkshAsk();
  if (!question) return void bkshSay(CBBankWords.say('noFigures'), false);
  if (BKSH.posting) return; /* W-54: ONE confirm: the line's "Yes, this is right" and this press are the owner's word; the extra "Add n entries?" popup is gone (its totals are the sheet's strip) */
  BKSH.posting = true;
  bkshPaint();
  try {
    const done = await bkshPostReady();
    if (bkshNothingSent(done)) return;
    await bkshAfterPost();
    const said = bkshAddedWords(done);
    const figures = typeof bankFigures === 'function' ? bankFigures() : null;
    if (!done.failed && figures && figures.nil) {
      /* nothing is left: the books agree with the statement, so the sheet closes itself and the Bank view offers the sign-off */
      BKSH.posting = false;
      closeModal();
      toast(said);
      return;
    }
    bkshSay(said, !done.failed);
  } catch (failure) {
    bkQuiet('bank-sheet-add', failure);
    bkshSayAddFailed();
  }
  BKSH.posting = false;
  bkshPaint();
}
/** the entry the ＋ Entry opens for a line: the page's bankEntryPreset when it has one, else the statement's own words and figure on the statement's own side */
function bkshEntryPreset(item, key) {
  if (typeof bankEntryPreset === 'function') return bankEntryPreset(item, bkshBook());
  const line = item.line || {},
    minor = line.debit_minor || line.credit_minor || 0;
  return { v: Object.assign({ date: line.date, amount: bkMinorText(minor, bkCur()), narration: 'Bank statement ' + bkDate(line.date) + ': ' + String(line.narration || '').slice(0, 120) }, bkshBankEnd(line)), ref: item.ref || 'bank:' + ((bkshBook().file && bkshBook().file.hash) || '') + ':' + key };
}
/** W-26: a line's new party is added through the CRM add sheet (CBPartyAdd, the ONE party form), prefilled with the line's name and kind; done() matches the line to the saved party. From the sheet it comes back kept (as after the entry step); opened a tick later so the press that asked is answered first. */
function bkshAddParty(prefill, done) {
  const inSheet = !!bkshEl('bks_lines'), row = BKSH.row, back = () => (inSheet ? bankSheetOpen(row) : undefined);
  Promise.resolve().then(() => CBPartyAdd.open({ q: prefill.name, role: prefill.kind, roles: ['supplier', 'customer'], found: false, onCancel: () => { closeModal(); return back(); }, onAdded: async (added) => { await back(); done(added); }, onPick: async (picked) => { await back(); done(Object.assign({ picked: true }, picked)); } /* BANK-PICK-PARTY-1: a party that already exists answers the line the same way a new one does (id and name) */ }));
}
/** the one step on a line the sheet cannot finish (a tax payment, a loan, a transfer): the ＋ Entry opens for that line, the sheet stays kept behind it. The entry is pre-filled by bankEntryPreset when the bank-match build provides it; else the date, amount and words of the line */
function bkshEntry(key) {
  const item = ((BKSH.ctl && BKSH.ctl.view().items) || []).filter((one) => one.key === key)[0];
  if (!item) return { ok: false, why: tx('That line is gone') };
  if (typeof enOpen !== 'function') return { ok: false, why: CBBankWords.say('afterUpdate') };
  const preset = bkshEntryPreset(item, key);
  closeModal();
  enOpen(preset);
  return { ok: true };
}
/** the statement's own account on the side of the entry it is on, so the entry never asks again: money out → paid_from / from, money in → into / to (its mode when the ledger has one, else its code) */
function bkshBankEnd(line) {
  const code = String(bkshBook().stmtAcct || bkshBook().acct),
    end = bkbModeOf(bkshBook().accts, code) || code;
  return (+line.debit_minor || 0) > 0 ? { paid_from: end, from: end } : { into: end, to: end }; /* sum-ok: a zero test: which side of the line the other account is on */
}
/** a line that posted keeps the answer it was taught as a rule, and records which rule decided it */
function bkshKeepTaught(items, results) {
  BKSH.ruleOf = BKSH.ruleOf || {};
  const taught = Object.assign({}, BKSH.taughtBefore || {}, (BKSH.ctl && BKSH.ctl.view().taught) || {}); /* the copy made before the post: the controller forgets it on the next projection */
  const okKeys = Object.keys(results).filter((key) => results[key] && results[key].ok && !results[key].held); /* BB-P1-2: a line held for the owner is not posted: nothing is remembered or accepted for it yet */
  BKSH.kept = BKSH.kept || {}; /* each line is remembered once, by the key it posted under: the lines read back after a post no longer hold the one just added */
  okKeys.filter((key) => !BKSH.kept[key] && taught[key]).forEach((key) => { BKSH.kept[key] = true; bkbKeepRule(taught[key]); });
  items.filter((item) => okKeys.indexOf(item.key) >= 0 && item.rule === 'learned' && item.learned_id && !taught[item.key]).forEach((item) => { BKSH.ruleOf[item.key] = item.learned_id; if (typeof bkrRaise === 'function') bkrRaise(item); }); /* the audit: a line a rule decided, never the line a person answered (it taught the rule); the rule's largest amount rises when this line was larger */
}
/** the accept mark's `how` says rule:<id> when a taught rule decided the line (the auditor's log names the rule); otherwise the row's own */
function bkshHowRule(row, ref) {
  const id = (BKSH.ruleOf || {})[ref];
  return id ? Object.assign({}, row, { how: ('rule:' + id).slice(0, 40) }) : row;
}
/** accept each added line that now reads as matched, by its own client_ref (one to one by occurrence) */
function bkshAcceptAdded() {
  const added = BKSH.added || {},
    parsed = bkshBook().parsed;
  if (!parsed || !Object.keys(added).length) return;
  const refs = bkshPairing(parsed.lines).line_refs || [];
  bankStoreBatch(() => (bkshBook().rows || []).forEach((row) => {
    if (added[refs[row.i]] && (row.status === 'matched' || row.status === 'settled')) bankAccept(bkshHowRule(row, refs[row.i]), true, true);
    else if (added[refs[row.i]] && BKSH.movedAdded && BKSH.movedAdded[refs[row.i]]) bankAccept(bkshHowRule(Object.assign({}, row, { chits: [], books: [{ entry_no: BKSH.movedAdded[refs[row.i]] }] }), refs[row.i]), true, true); /* W15-85: the same mark as a normal add (line key to the entry), though the entry sits in the next month */
  }));
  bankExplain();
  bankPaint(); /* SPEED (1129): ONE request for every accept mark, ONE explain and repaint — not one of each per line */
  BKSH.added = {};
  BKSH.movedAdded = {};
  BKSH.ruleOf = {};
}
/** the sheet closed: the Bank view reads the books again so the lines that were added show as matched, and the owner's own adds are accepted */
function bkshClose() {
  closeModal();
  if (BKSH.ctl) BKSH.ctl.only(''); /* W-12: the one line a dialog answered alone is let go; the page reads the whole statement again */
  if (typeof bankRun === 'function' && bkshBook().parsed) bankRun().then(bkshAcceptAdded).catch((failure) => bkQuiet('bank-sheet-close', failure));
}
/** the statement, the engine and the three scripts the sheet needs are all there */
function bkshReady() {
  const scripts = [typeof CBBankPreview, typeof CBBankPreviewUI, typeof CBBankPost];
  return !!bkshBook().text && !!bkshEngine() && scripts.every((kind) => kind !== 'undefined');
}
/** the sheet's first words under the title: the engine's refusal, or that registration could not be read, or (FIN-116) that the shop never said whether it is registered: each charge is then added whole, no tax credit, until Country setup answers it */
function bkshFirstWords(said, registration) {
  if (!said.ok) return said.why;
  if (registration === null) return txf('The shop has not said whether it is registered for {tax}, so each charge is added whole with no {tax} credit. Answer it in Country setup to claim the {tax} on a charge.', { tax: packWord('taxName') });
  const unread = registration === 'unread'; if (!unread && BKSH.inputCredit !== true) return BKSH.inputCredit === false ? txf('The shop may not claim {tax} credit (the server says so), so each charge is added whole.', { tax: packWord('taxName') }) : txf('Whether the shop may claim {tax} credit is not known, so each charge is added whole with no credit.', { tax: packWord('taxName') });
  const first = unread ? BKSH.regSaid || txf('Could not check whether the shop is registered for {tax}, so each charge asks what {tax} it carries.', { tax: packWord('taxName') }) : ''; return first || BKSH.answersSaid || ''; /* a failed read of the books' answers: a quiet line */
}
/** the controller's key of one bank row (its client_ref, one to one by occurrence), '' when the row is not on this statement */
function bkshKeyOfRow(row) {
  const parsed = bkshBook().parsed;
  return row && parsed ? String((bkshPairing(parsed.lines).line_refs || [])[row.i] || '') : '';
}
/**
 * ONE split per bank line (l16-bank-10): the page's rows read the same controller the sheet runs, so "Ready to add" and "Needs you" are one answer for one file.
 * The controller is made quietly as soon as the statement is read (no sheet), and kept for the sheet; the page repaints when it is there.
 */
/** the sheet made ready: the shop's tax registration, the books' answers, the controller for this statement, the gap read, the baseline the page follows from */
async function bkshPrime() {
  if (!bkbBound() || !bkshReady()) return;
  const taxRead = BKSH.taxRegistered === null || BKSH.taxRegistered === 'unread' ? bkshRegistered().then((said) => { BKSH.taxRegistered = said; }) : null;
  BKSH.answersSaid = (await Promise.all([bkshReadMonths(), bkaLoad(), taxRead]))[1]; bkshFollowRegistration(); /* the first words say when the books' answers could not be read */
  if (!BKSH.ctl || BKSH.key !== bkshKey()) {
    BKSH.ctl = bkshController(); BKSH.key = bkshKey();
    BKSH.said = bkshLoadStatement();
  } else BKSH.ctl.answer('ledger_read', Date.now());
  await bhdSheetGapRead(BANK_PAGE, bkshKey(), bkshStatementAccount().code, typeof bkbCheck === 'function' ? bkbCheck() : null, () => BKSH.ctl.answer('ledger_read', Date.now()));
  BKSH.pairSig = bkshPairSig(); BKSH.refs = null; /* the baseline the page follows from */
  bkshTodo();
  if (typeof bnoAgain === 'function') bnoAgain(); /* the one-screen page (bank-one.js) draws once the lines and the registration are read */
}
/** is every line of the statement answered: in the books, or before the books start. A line with no standing yet, or held for the owner, is not */
function bkshAllAnswered(count) {
  const lines = BANK_PAGE.rows.map(bkbLineRow).filter((row) => row.status !== 'books').length; /* sum-ok: a count of the statement's lines */
  return lines > 0 && count.inBooks + count.opening === lines; /* sum-ok: two counts of lines */
}
/** the count kept on the server, which To do, Home and the Bank card read: the lines still to add, from the same controller */
function bkshTodo() {
  if (!BKSH.ctl) return;
  const count = bankLineCounts();
  if (!count.toAdd && !bkshAllAnswered(count)) return; /* a count nobody has made is never 0 */
  if (typeof bkstKeepCount === 'function' && !(typeof bankStoreSignedNow === 'function' && bankStoreSignedNow())) bkstKeepCount(bkshStatementAccount().code, bkshBook().to, count.toAdd); /* FW4-04: the server keeps the count too, never of a signed statement (its lines do not count, so a re-opening would show the leftover as the figure); a guessed line with no entry is still open (FIN-217), Home says the same figure; the hub reads it */
}
/** the controller's own item for a page row, or null when the sheet's controller is not there for this statement */
function bkshItemOf(row) {
  const parsed = bkshBook().parsed;
  if (!BKSH.ctl || BKSH.key !== bkshKey() || !parsed || row.i === undefined) return null;
  if (!BKSH.refs || BKSH.refsOf !== parsed) { BKSH.refsOf = parsed; BKSH.refs = bkshPairing(parsed.lines).line_refs || []; } /* a row's number is its place in THIS reading: a statement read again without the opening's lines is another list */
  const ref = BKSH.refs[row.i];
  return bkshItemByKey(BKSH.ctl.view().items || []).get(ref) || null;
}
/**
 * the answers under a line on the Bank page's own list (W15-14): the SAME painter the sheet uses, on the same controller, mounted on the list's host (a press on a button of an open row is heard there).
 * `changed(key, 'answered'|'asked')` repaints what reads the lines. Null until the controller has read this statement.
 */
function bkshPageUi(host, changed, only, stacked) {
  if (!BKSH.ctl || BKSH.key !== bkshKey()) return null;
  return CBBankPreviewUI.mount({
    host, controller: () => BKSH.ctl, accountName: bkshAccountName, statementName: () => bkshStatementAccount().name || '', sides: (item, choice) => (typeof bktSides === 'function' ? bktSides(item, choice, bkshStatementAccount().name) : null), stacked: !!stacked, only: () => only || '', currency: String(bkCur() || '').toUpperCase(), country: bkbCountry(), entry: bkshEntry, lineActions: bkbLineActions, lineAct: bkbLineAct, addParty: bkshAddParty, ownAccounts: bkshOwnAccounts, statementOwn: bkshStatementOwn, addOwn: bkshAddOwnAccount, amountText: bkshAmountText, addedWords: tx('Added to your books'),
    say: (words) => { if (words) toast(words); }, changed, addBlocker: typeof bankRowBlocker === 'function' ? bankRowBlocker : undefined, addBelow: bankAddBelow,
    guessAdd: bkbSeatNoPost() ? undefined : (key) => bkshGuessAdd(key) /* ACC-483: a Ready line's sure match is added from its open row on this page (the sheet draws only the lines that need an answer) */
  });
}
/** BB-P1-1: the books' cleared customer receipts a returned-cheque line can reverse, read from the bank ledger from 90 days before the statement; a failure is quiet and leaves none (the line then asks, nothing is guessed) */
async function bkshReceipts() {
  const days = bkbReadOnly() ? null : CBBankPost.receiptWindow(BANK_PAGE.from, (BANK_PAGE.keptPeriod && BANK_PAGE.keptPeriod.to) || BANK_PAGE.to);
  const read = (account) => CBPageMore.readAllPages((after, limit) => api('booksLedger', { params: { account: account }, query: Object.assign({}, days, { limit }, after ? { after } : {}) })).catch((failure) => bkQuiet('bank-receipts', failure)); /* REQ-1133: every line of the 90 days, an explicit whole-range read (a returned cheque can reverse any of them) */
  const [bank, debtors] = days ? await Promise.all([read(BANK_PAGE.acct), read('debtors')]) : [null, null]; /* the bank line carries no party: the debtors ledger's line of the same entry does */
  return CBBankPost.receiptsOf(bank && bank.lines, debtors && debtors.lines);
}
/** open the sheet for the statement on screen, or for ONE line of it (Add missing on a line: that line alone): read the books it needs, keep the answers of the same statement, mount the lines */
async function bankSheetOpen(row) {
  if (!bkbBound()) return;
  if (!bkshReady()) return toast(tx('Load the statement file again to add its lines.'));
  BKSH.row = row;
  BKSH.taxRegistered = await bkshRegistered(); bkshFollowRegistration();
  await Promise.all([bkshReadMonths(), bkaLoad()]);
  BANK_PAGE.receipts = await bkshReceipts();
  BKSH.refs = null;
  const kept = !!BKSH.ctl && BKSH.key === bkshKey();
  if (!kept) {
    BKSH.ctl = bkshController();
    BKSH.key = bkshKey();
    BKSH.said = null;
  }
  BKSH.ctl.only(bkshKeyOfRow(row));
  ui.dialog({
    mount: 'BKS014-U03', pop: 'POP092', titleTestid: 'bank-sheet-title',
    titleText: tx('Add to your books'), wide: true,
    bodyStyle: 'display:flex;flex-direction:column;gap:8px',
    body: '<div class="pe-note" id="bks_strip" data-testid="bank-sheet-strip" aria-live="polite"></div><div class="pe-bad" id="bks_say" data-testid="bank-sheet-say" role="status"></div><div id="bks_lines" class="bks-lines" data-testid="bank-sheet-lines"></div>',
    footerHtml: '<span class="bks-keep" data-testid="bank-sheet-kept">' + bkbE(tx('Your answers are kept if you close this. A line you add is remembered as a rule, so the next one like it is proposed. Answers not added clear when you load another statement.')) + '</span><button data-cbsid="BKS014-B17" type="button" data-testid="bank-sheet-close" onclick="bkshClose()">' + bkbE(tx('Close')) + '</button>' +
      '<button data-cbsid="BKS014-B16" id="bks_add" type="button" class="pri" data-testid="bank-sheet-add" disabled onclick="bkshAdd(this)">' + bkbE(tx('Nothing ready to add')) + '</button>'
  });
  BKSH.ui = CBBankPreviewUI.mount({
    host: bkshEl('bks_lines'), controller: () => BKSH.ctl, accountName: bkshAccountName, statementName: () => bkshStatementAccount().name || '', sides: (item, choice) => (typeof bktSides === 'function' ? bktSides(item, choice, bkshStatementAccount().name) : null), only: () => (BKSH.ctl ? BKSH.ctl.only() : ''), standingByKey: bkbStandingByKey, currency: String(bkCur() || '').toUpperCase(), country: bkbCountry(), entry: bkshEntry, addParty: bkshAddParty, ownAccounts: bkshOwnAccounts, statementOwn: bkshStatementOwn, addOwn: bkshAddOwnAccount, amountText: bkshAmountText, addedWords: tx('Added to your books'), guessAdd: (key) => bkshGuessAdd(key),
    say: (words) => { bkshSay(words, false); }, changed: () => { bkshPaint(); bkshPageFollows(); }
  });
  if (kept) BKSH.ctl.answer('ledger_read', Date.now()); /* the books may have moved since: project again, keep every answer */
  else BKSH.said = bkshLoadStatement();
  BKSH.pairSig = bkshPairSig();
  bkshSay(bkshFirstWords(BKSH.said || { ok: true }, BKSH.taxRegistered), false);
  bkshPaint();
}
