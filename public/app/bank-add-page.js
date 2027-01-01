/* app/bank-add-page.js — "Add a statement" as its OWN PAGE (#bank/add): File · Account · Checks · Done (bank-redesign-1218 step 3, DESIGN-REVIEW §4.2, mock 02)
 * OWNS      BANK_ADD (the step and what was read) · bankAddOpen / bankAddLeave / bankAddRoute (the address #bank/add, Back works) · bankAddDrawn (the page) · bankAddChoose (a file chosen or dropped) · bankAddPick (the one question) · bankAddKeep (Keep it) · bankAddCheck (the engine's checks as ticked lines) · bankAddDone (to the account's Guessed tab) · bkaRun / bkaSaidHtml / bkaSaidAgain (the last step says what the rules posted)
 * CALLED BY cap-bank-statements.js bankStmtPaint (a page open at #bank/add is drawn instead of the home) · bank-frame.js (the title-row button, Escape) · bank-hub-card.js bankHubOpen · cap-bank-home.js bankHomeDeepOnce (a reload on #bank/add)
 * FLOW      file ──▶ the ONE reader (bhdParse) ──▶ bhdFind: number, then the books' opening, else ONE question (step 2 only when not sure) ──▶ CBBankStatementCheck.check (the ENGINE's checks, words as it says them) ──▶ Keep it = the existing bkstKeep (period, currency, fingerprint, POST /bank/statement-files) ──▶ the account's Guessed tab (bankHubShow)
 * ⭐ NOTHING POSTS: this keeps a file and reads the books; the lines are answered on the account's tabs. NEVER A GUESS about the account: one match decides and is said; none or several ask (bank accounts only, nothing chosen for the person).
 * ⭐ NOTHING MOVES: each step's body is one card of the same minimum height (bank-hub.css .bka-card), the same button spot; the file is read under a skeleton of that card.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (reads and a file record; no entry is made)
 */
'use strict';
const BANK_ADD = { on: false, step: 1, busy: false, file: null, text: '', parsed: null, code: '', how: null, options: [], check: null, kept: null, why: '' };
const BKA_STEPS = ['File', 'Account', 'Checks', 'Done'];
/** the question's choice that is not one of the accounts */
const BKA_NEW = '*new';
/** back to the empty page: step 1 */
function bkaReset() {
  Object.assign(BANK_ADD, { step: 1, busy: false, file: null, text: '', parsed: null, code: '', how: null, options: [], check: null, kept: null, why: '' });
}
/** the person may add here at all (the same rule the title button follows) */
const bkaMay = () => typeof bankHomeMayAdd === 'function' && bankHomeMayAdd();
/** Add a statement pressed: the page opens at its own address (the browser's Back leaves it) */
function bankAddOpen() {
  if (!bkaMay()) return;
  bkaReset();
  BANK_ADD.on = true;
  BANK_HUB.acct = null;
  try {
    history.pushState({ bkadd: 1 }, '', '#bank/add');
  } catch (failure) {
    bkQuiet('bank-add-history', failure);
  }
  bankStmtPaint();
  bkaFocus('#bka_file');
}
/** "← Bank", Escape: leave the page (one step back when it was entered from the Bank page, else straight to it) */
function bankAddLeave() {
  if (history.state && history.state.bkadd) return history.back();
  BANK_ADD.on = false;
  try {
    if (bankAddress().add) history.replaceState(null, '', '#bank');
  } catch (failure) {
    bkQuiet('bank-add-history', failure);
  }
  bankStmtPaint();
  bkaFocus('[data-testid="bank-stmts-toggle"]');
}
/** the Bank menu entry pressed: the Bank's first page, whatever stood open (Add a statement, an account, statements by month); the caller has asked about unsaved work */
function bankMenuHome() {
  BANK_ADD.on = false;
  bkaReset();
  Object.assign(BANK_HUB, { acct: null, month: '' });
  if (typeof BFL_PAGE !== 'undefined') BFL_PAGE.year = false;
  try {
    if (bankAddress().inside) history.pushState(null, '', '#bank'); /* the client's query stays; only the place after # goes */
  } catch (failure) {
    bkQuiet('bank-menu-home', failure);
  }
}
/** a file picked and not yet kept is work in hand: the menu, Back and reload ask first (the one unsaved question) */
function bkaHeldFile() {
  if (typeof CBUnsaved === 'undefined') return;
  CBUnsaved.form({ key: 'bank-add-file', dirty: () => BANK_ADD.on && !!BANK_ADD.file && !BANK_ADD.kept, discard: bkaReset });
}
/** the browser's Back and Forward, and a reload: #bank/add is this page, any other address is not */
function bankAddRoute() {
  const here = bankAddress().add;
  if (here === BANK_ADD.on) return;
  if (here && !bkaMay()) return;
  if (here) bkaReset();
  BANK_ADD.on = here;
  bankStmtPaint();
  bkaFocus(here ? '#bka_file' : '[data-testid="bank-stmts-toggle"]');
}
/** the keyboard follows the page: onto the file field when the page opens, back onto the title-row button when it closes */
function bkaFocus(selector) {
  const node = document.querySelector(selector);
  if (node && !node.disabled) node.focus({ preventScroll: true });
}
window.addEventListener('popstate', bankAddRoute);
/** the stepper: four words, the step we are on marked (aria-current), the ones done ticked */
function bkaStepsHtml() {
  return '<ol class="bka-steps" data-testid="bank-add-steps">' + BKA_STEPS.map((word, index) => {
    const n = index + 1, now = n === BANK_ADD.step;
    return '<li class="' + (now ? 'on' : n < BANK_ADD.step ? 'done' : '') + '"' + (now ? ' aria-current="step"' : '') + ' data-testid="bank-add-step-' + n + '">' + bkstE(tx(word)) + '</li>';
  }).join('') + '</ol>';
}
/** the card the step lives in: always the same minimum height, so the page does not move between steps */
const bkaCard = (testid, inner) => '<div class="bka-card" data-testid="' + testid + '">' + inner + '</div>';
/** "Not this file": the page starts again at step 1; quiet, or the main press when the file wants a look (the ONE definition of the button) */
const bkaNot = (main) => '<button data-cbsid="BKS014-B83" type="button" class="' + (main ? 'bkp-pri' : 'bks-link') + '" data-testid="bank-add-not" onclick="bankAddNotThis()">' + bkstE(tx('Not this file')) + '</button>';
/** the one sentence on a statement drop area (also batch upload's) */
const bkaDropWords = () => tx('Drop your bank statement here');
/** step 1: the file field as a drop zone, and the quiet "just read a file" */
function bkaFileHtml() {
  return bkaCard('bank-add-file-step',
    '<label class="bka-drop" for="bka_file" data-testid="bank-add-drop" ondragover="event.preventDefault()" ondrop="bankAddDrop(event)"><b>' + bkstE(bkaDropWords()) + '</b>' +
    '<span class="pe-note">' + bkstE(tx('CSV, OFX or QIF from your bank. Any account: we find which one it is.')) + '</span></label>' +
    '<input data-cbsid="BKS014-I30" class="bka-input" type="file" id="bka_file" data-testid="bank-add-file" aria-label="' + bkstE(tx(CBBankWords.say('fileLabel'))) + '" accept=".csv,.json,.txt,.ofx,.qfx,.qif,text/csv,application/json" onchange="bankAddChoose((this.files||[])[0])">' +
    '<div class="bka-acts"><label for="bka_file" class="bkp-pri bka-choose">' + bkstE(tx('Choose a file')) + '</label>' +
    '<span class="pe-note">' + bkstE(tx('Only want to look? The file stays on this device and is not added to your books.')) + ' <button data-cbsid="BKS014-B45" type="button" class="bks-link" data-testid="bank-add-justread" onclick="bankAddJustRead()">' + bkstE(tx('Just read a file')) + '</button></span></div>' +
    '<span class="pe-note" data-testid="bank-add-kept">' + bkstE(typeof bkstKeptSentence === 'function' ? bkstKeptSentence() : '') + '</span>');
}
/** the skeleton of a card while the file is read: three lines of the card's own height */
const bkaWaitHtml = () => bkaCard('bank-add-wait', '<span class="bkh-sk" style="height:22px;width:60%" aria-hidden="true"></span><span class="bkh-sk" style="height:18px;width:90%" aria-hidden="true"></span><span class="bkh-sk" style="height:40px;width:40%" aria-hidden="true"></span>');
/** step 2, only when the account is not certain: bank accounts only, nothing chosen for the person */
function bkaAccountHtml() {
  const options = BANK_ADD.options;
  if (!options.length) return bkaCard('bank-add-account-step', '<p class="bka-q">' + bkstE(tx('There is no bank account to keep this for yet.')) + '</p>' + (typeof bankNewButton === 'function' ? bankNewButton('bank-add-account-new') : '') + bkaNot() + '');
  if (BANK_ADD.confirm) return bkaConfirmHtml(options.filter((one) => one.code === BANK_ADD.confirm)[0]);
  const fresh = bkaNewChoice();
  const digits = bkaFileDigits(), stranger = !!digits && !options.some((one) => bhdHeld(one.code) === digits);
  return bkaCard('bank-add-account-step',
    '<p class="bka-q">' + bkstE(tx('Which account is this?')) + '</p>' + (stranger ? bkaStrangerHtml(digits) : '') + '<p class="pe-note">' + bkstE(BANK_ADD.file.name + ' · ' + txn('{count} line', '{count} lines', BANK_ADD.parsed.lines.length)) + '</p>' +
    peSel('bka_pick', [['', tx('Choose an account')]].concat(options.map((one) => [one.code, one.name]), fresh), BANK_ADD.likely || '', '') +
    '<div class="bka-acts"><button data-cbsid="BKS014-B84" type="button" class="bkp-pri" data-testid="bank-add-pick-go" onclick="bankAddPick()">' + bkstE(tx('Check it')) + '</button>' + (stranger && fresh.length ? bkaNewNumberHtml(digits) : '') + bkaNot() + '</div>');
}
/** the file names an account number none of the accounts has */
const bkaStrangerHtml = (digits) => '<p class="bka-warn" data-testid="bank-add-stranger"><span aria-hidden="true">!</span> ' + bkstE(txf('The file is for account •• {digits}. None of your accounts has that number.', { digits })) + '</p>';
/** the press that adds an account under the file's number */
const bkaNewNumberHtml = (digits) => '<button data-cbsid="BKS014-B84" type="button" class="bks-btn" data-testid="bank-add-new-number" onclick="bankAddNewAccount()">' + bkstE(txf('Add account •• {digits}', { digits })) + '</button>';
/** "A new account" among the choices, where one may be added here */
const bkaNewChoice = () => (typeof bankNewShown === 'function' && bankNewShown() ? [[BKA_NEW, tx('A new account')]] : []);
/** the last four of the account number the file prints; '' when it prints none */
const bkaFileDigits = () => { const digits = String((BANK_ADD.parsed || {}).account || '').replace(/[^0-9]/g, ''); return digits.length < 4 ? '' : digits.slice(-4); };
/** the file has a number and the only account has none yet: asked once by name, never assumed */
function bkaConfirmHtml(account) {
  const fresh = typeof bankNewShown === 'function' && bankNewShown() ? '<button data-cbsid="BKS014-B84" type="button" class="bks-btn" data-testid="bank-add-new-account" onclick="bankAddNewAccount()">' + bkstE(tx('No, a new account')) + '</button>' : '';
  return bkaCard('bank-add-account-step', '<p class="bka-q">' + bkstE(txf('Is this {name}?', { name: account.name })) + '</p><p class="pe-note">' + bkstE(BANK_ADD.file.name) + '</p>' +
    '<div class="bka-acts"><button data-cbsid="BKS014-B84" type="button" class="bkp-pri" data-testid="bank-add-confirm" onclick="bkaTake(BANK_ADD.confirm)">' + bkstE(tx('Yes')) + '</button>' + fresh + bkaNot() + '</div>');
}
/** one ticked line (the check passed) or an amber one (it says why in the engine's own words) */
const bkaRow = (good, words) => '<p class="' + (good ? 'bka-ok' : 'bka-warn') + '" data-testid="bank-add-check-' + (good ? 'ok' : 'warn') + '"><span aria-hidden="true">' + (good ? '✓' : '!') + '</span> ' + bkstE(words) + '</p>';
/** step 3: the lines the engine's checks gave, then Keep it (not offered when a check refuses: its words stand instead) */
function bkaChecksHtml() {
  const check = BANK_ADD.check || { rows: [], refused: false }, bank = bkstBanks().filter((one) => one.code === BANK_ADD.code)[0] || { name: BANK_ADD.code };
  const doubt = bkaDoubt(check), fits = doubt && check.fits;
  const warned = check.refused ? [] : check.warned || [], look = warned.length > 0 && !doubt; /* sum-ok: is there a warning; with one, Keep it becomes the quiet choice */
  return bkaCard('bank-add-checks-step',
    '<p class="bka-q">' + bkstE(look ? tx('Please check this file.') : bkaChecksAsk(check, doubt, bank)) + '</p>' + bkaWarnRows(warned) +
    (BANK_ADD.how ? '<p class="pe-note" data-testid="bank-add-found-say">' + bkstE(BANK_ADD.how(bank.name)) + '</p>' : '') +
    check.rows.map((row) => bkaRow(row.good, row.words)).join('') +
    (fits ? bkaRow(true, txf('The opening balance fits {a}.', { a: fits.name })) : '') +
    '<div class="bka-acts">' + bkaPresses(check, bank, doubt, look) + '</div>');
}
/** the presses under the checks: another account while in doubt, Keep it unless refused, Not this file */
function bkaPresses(check, bank, doubt, look) {
  const shut = BANK_ADD.busy ? ' disabled' : '';
  return (doubt && check.others ? bkaOtherPress(check.fits, shut) : '') + (check.refused ? '' : bkaKeepPress(doubt, bank, shut, look)) + bkaNot(look);
}
/** Keep it: the second choice while the account is in doubt or the reader warned, else the first */
function bkaKeepPress(doubt, bank, shut, look) {
  return '<button data-cbsid="BKS014-B85" type="button" class="' + (doubt || look ? 'bks-btn' : 'bkp-pri') + '" data-testid="bank-add-keep" onclick="bankAddKeep()"' + shut + '>' + bkstE(doubt ? txf('Keep it for {a}', { a: bank.name }) : tx('Keep it')) + '</button>';
}
/** in doubt: the one other account the file fits, else back to the question */
function bkaOtherPress(fits, shut) {
  if (fits) return '<button data-cbsid="BKS014-B84" type="button" class="bkp-pri" data-testid="bank-add-fits" onclick="bkaTake(BANK_ADD.check.fits.code)"' + shut + '>' + bkstE(txf('No, it is {a}', { a: fits.name })) + '</button>';
  return '<button data-cbsid="BKS014-B84" type="button" class="bkp-pri" data-testid="bank-add-other" onclick="bankAddOther()"' + shut + '>' + bkstE(tx('Choose another account')) + '</button>';
}
/** the question the checks end in */
function bkaChecksAsk(check, doubt, bank) {
  if (check.refused) return tx('This file cannot be kept.');
  return doubt ? txf('Is this really {a}?', { a: bank.name }) : txf('The file looks right for {a}. Keep it?', { a: bank.name });
}
/** is the account itself in doubt: the file does not open where this account stands, and no number in the file says it is the one */
const bkaDoubt = (check) => !check.refused && !!check.apart && BANK_ADD.sure !== 'number' && BANK_ADD.named !== BANK_ADD.code && bkaFileDigits() !== String(bhdHeld(BANK_ADD.code) || '-');
/** back to the one question, every account offered */
function bankAddOther() {
  Object.assign(BANK_ADD, { step: 2, code: '', how: null, confirm: '', likely: '', options: bhdBanks().map((one) => ({ code: one.code, name: one.name })) });
  bkaPaint();
}
/** what was kept, by name: "Kept: March 2026 statement (before your books start)." The month is the statement's last day's, said by the page's one month name; plain "Kept." when the server named no period */
function bkaKeptWords(kept, booksStart) {
  if (kept && kept.already) return kept.words; /* the api's own words name the days it is already kept for */
  const to = String((kept && kept.file && kept.file.period_to) || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(to)) return tx('Kept.');
  return txf(booksStart && to < booksStart ? 'Kept: {month} statement (before your books start).' : 'Kept: {month} statement.', { month: bkhMonthLong(to.slice(0, 7)) });
}
/** the last step of "Add a statement": the kept statement is read, which runs the rules (their box stands over the step) */
async function bkaRun(kept) {
  const said = { busy: true };
  Object.assign(BANK_ADD, { said });
  Object.assign(said, { busy: false }, await bkrsReadFile(kept.file.id));
  if (BANK_ADD.said === said) bkaSaidAgain();
}
/** what the step says */
function bkaSaidHtml() {
  const said = BANK_ADD.said;
  if (!said) return '';
  if (said.busy) return '<p class="pe-note" role="status" data-testid="bank-add-posting">' + bkstE(tx('Your rules are posting…') + bkrsSentWords()) + '</p>';
  if (said.lost) return '<p class="pe-bad" role="alert" data-testid="bank-add-lost">' + bkstE(said.lost) + '</p>';
  return '<p role="status" data-testid="bank-add-counts"><b>' + bkstE(bkrsSentence(said.counts)) + '</b></p>';
}
/** the button at the foot of the step: to the new statement's lines; with none left, to the statement with all in */
function bkaOnHtml() {
  const said = BANK_ADD.said, all = !!said && !said.busy && !said.lost && !said.counts.left;
  return (all ? '<p data-testid="bank-add-all-in">' + bkstE(bkrsAllIn()) + '</p>' : '') +
    '<div class="bka-acts"><button data-cbsid="BKS014-B86" type="button" class="bkp-pri" data-testid="bank-add-guesses" onclick="bankAddDone()"' + (said && said.busy ? ' disabled' : '') + '>' + bkstE(all ? tx('Open the statement') : tx('Answer the lines')) + '</button></div>';
}
/** the step drawn again while the rules post, when it is on the page */
function bkaSaidAgain() {
  if (BANK_ADD.on && BANK_ADD.said) bkaPaint();
}
/** step 4: what the server said, and the one button on to the account's lines */
function bkaDoneHtml() {
  const kept = BANK_ADD.kept || {};
  return bkaCard('bank-add-done-step',
    '<p class="bka-q" data-testid="bank-add-kept-say">' + bkstE(bkaKeptWords(kept, (bhtBankState().data || {}).books_start)) + '</p>' + (kept.overlaps && kept.overlaps.length ? bkaRow(false, kept.words) : '') + bkaSaidHtml() + bkaOnHtml());
}
/** the page: ← Bank, the stepper, the step's card, and the slot every refusal is said in */
function bankAddPageHtml() {
  const body = BANK_ADD.busy && BANK_ADD.step !== 3 ? bkaWaitHtml() : [bkaFileHtml, bkaAccountHtml, bkaChecksHtml, bkaDoneHtml][BANK_ADD.step - 1]();
  return '<div class="bka" data-testid="bank-add-page">' +
    '<h3>' + bkstE(tx('Add a statement')) + '</h3>' + bkaStepsHtml() + body + '<div id="bks_out" class="pe-slot" data-testid="bank-stmts-out"></div></div>';
}
/** the host takes the page when #bank/add is open (and the person may add); false = the Bank page is drawn */
function bankAddDrawn(host) {
  if (!BANK_ADD.on) return false;
  if (BKST.mode !== 'server' || !bkaMay()) {
    BANK_ADD.on = false;
    return false;
  }
  host.style.display = '';
  host.innerHTML = bankAddPageHtml();
  return true;
}
/** a repaint that keeps the page where it is */
const bkaPaint = () => bankStmtPaint();
/** a file dropped on the zone */
function bankAddDrop(event) {
  event.preventDefault();
  bankAddChoose(((event.dataTransfer || {}).files || [])[0]);
}
/** the chosen file read by the ONE reader → { text, parsed }, or a sentence (string) saying why not */
async function bkaRead(file) {
  const refusal = bkstAddRefusal('x', file);
  if (refusal) return refusal;
  const text = await bkstFileText(file);
  if (text === null) return CBBankWords.say('unreadable');
  const parsed = bhdParse(text);
  return parsed && parsed.ok ? { text, parsed } : (parsed && parsed.why) || CBBankWords.say('unreadableAsStatement');
}
/** a file chosen or dropped: read it, find the account, then Account (when not sure) or Checks */
async function bankAddChoose(file) {
  if (BANK_ADD.busy) return;
  BANK_ADD.busy = true;
  BANK_ADD.file = file;
  bkaHeldFile();
  bkaPaint();
  try {
    const read = await bkaRead(file);
    if (typeof read === 'string') return bkaBack(read);
    Object.assign(BANK_ADD, read);
    const found = await bhdFind(read.parsed);
    BANK_ADD.sure = found.how;
    BANK_ADD.named = '';
    if (found.code && found.how !== 'confirm') return await bkaToChecks(found.code, (name) => bhdHowWords(found, name));
    Object.assign(BANK_ADD, { step: 2, options: found.options || [], how: null, confirm: found.how === 'confirm' ? found.code : '', likely: found.likely || '' });
  } catch (failure) {
    bkQuiet('bank-add-read', failure);
    return bkaBack(tx('This file could not be read.'));
  } finally {
    BANK_ADD.busy = false;
    bkaPaint();
  }
}
/** step 1 again with the reason said in the slot */
function bkaBack(why) {
  bkaReset();
  bkaPaint();
  peBad('bks_out', why);
}
/** "Not this file": the page starts again at step 1 */
function bankAddNotThis() {
  bkaReset();
  bkaPaint();
}
/** the answer to the one question: the account chosen, then the checks */
async function bankAddPick() {
  const code = String((bkstEl('bka_pick') || {}).value || '');
  if (!code) return peBad('bks_out', tx('Choose the account.'));
  if (code === BKA_NEW) return bankAddNewAccount();
  await bkaTake(code);
}
/** the person said which account the file is for: the checks */
async function bkaTake(code) {
  BANK_ADD.named = bhdHeld(code) || !bkaFileDigits() ? '' : code; /* the person named the account of a numbered file: not doubted again, though nothing is written yet */
  BANK_ADD.busy = true;
  bkaPaint();
  try {
    await bkaToChecks(code, null);
  } finally {
    BANK_ADD.busy = false;
    bkaPaint();
  }
}
/** the last four of the file's number, kept for an account that has none; called only once the server has kept the file, so a wrong file never teaches the account its number */
function bkaKeepDigits(code) {
  const digits = bkaFileDigits();
  if (!digits || bhdHeld(code)) return;
  bkbSave('acctdetails:' + code, Object.assign({}, bkbLoad('acctdetails:' + code, {}), { last4: digits }));
  bhdSend(code, digits, false);
}
/** the file is for an account the shop has not added yet: the one add-account form, then the checks on the account it made */
function bankAddNewAccount() {
  bankNewOpen((code) => bkaTake(code), bkaFileDigits());
}
/** the books' balance the day before the file, and the engine's checks of the file for this account → step 3 */
async function bkaToChecks(code, how) {
  Object.assign(BANK_ADD, { code, how, step: 3, check: await bankAddCheck(BANK_ADD.parsed, code) });
}
/** the engine's input for this file and account: the file's own figures, the account the person chose, the books' opening and the signed statements the log holds */
function bkaCheckInput(parsed, code, period, opening) {
  const account = bkhAccountByCode(code) || {}, held = bhdHeld(code), currency = bkstCurrency(parsed, code);
  return {
    currency, today: bkToday(),
    statement: { account: parsed.account, from: period.from, to: period.to, opening_minor: parsed.opening_minor, closing_minor: parsed.closing_minor, currency },
    lines: parsed.lines, accounts: [{ id: String(code), name: account.name || null, number: held ? '****' + held : null }], chosen_account_id: String(code),
    books: { opening_minor: opening }, log: { statements: bkhWithKept(code, (BANK_HOME.signed[account.account_id] || []).slice(), period.from) } /* FW3-02: the previous statement of THIS account, signed or only kept */
  };
}
/** the engine's check of a file; when it names a gap (period_gap), the books' lines in that gap are read and the ENGINE counts them in a second check (FW3-GAP-ENGINE-1); a gap that cannot be read keeps its warning */
async function bkaWithGapLines(input, code) {
  const result = CBBankStatementCheck.check(input),
    gapItem = ((result && result.items) || []).filter((item) => item.code === 'period_gap')[0],
    lines = gapItem ? await bhdGapLines(code, gapItem) : null;
  return lines ? CBBankStatementCheck.check(Object.assign({}, input, { gap_lines: lines })) : result;
}
/** FW5-05: "Read: 1 line, 18 Dec 2026." / "Read: 12 lines, 1 Dec 2026 to 18 Dec 2026." - the count through txn (never "1 lines"), a one-day file says its day once */
function bankReadWords(count, period) {
  if (period.from === period.to) return txn('Read: {count} line, {a}.', 'Read: {count} lines, {a}.', count, { a: bkDate(period.from) });
  return txn('Read: {count} line, {a} to {b}.', 'Read: {count} lines, {a} to {b}.', count, { a: bkDate(period.from), b: bkDate(period.to) });
}
/** the ENGINE's checks (account · opening against the books and the last statement · overlap and gap · dates) as the lines the page shows: { rows: [{ good, words }], refused } — its words, nothing recomputed here */
async function bankAddCheck(parsed, code) {
  const period = bkstPeriod(parsed) || { from: '', to: '' }, opening = period.from ? await bhdBooksAt(code, period.from) : null;
  const rows = [{ good: true, words: bankReadWords(parsed.lines.length, period) }];
  let result = null;
  try {
    result = await bkaWithGapLines(bkaCheckInput(parsed, code, period, opening), code);
  } catch (failure) {
    bkQuiet('bank-add-check', failure);
  }
  if (!result || result.ok === false) return bkaUncheckable(rows, result);
  return bkaChecked(parsed, code, { rows, result, opening, period });
}
/** true when the file opens where the statement before closed: then there is no question about the account, and nothing is missing between them */
const bkaFollows = (parsed, code) => typeof brFollows === 'function' && brFollows(code, parsed, parsed.opening_minor != null ? parsed.opening_minor : parsed.opening_worked_minor);
/** the engine's answer as the page shows it */
async function bkaChecked(parsed, code, { rows, result, opening, period }) {
  const follows = bkaFollows(parsed, code);
  if (follows) result.items = (result.items || []).filter((item) => BR_SAME_QUESTION.indexOf(item.code) < 0 && !(item.code === 'period_gap' && item.level !== 'info'));
  const apart = bkaStandsApart(result, opening), said = follows ? [{ good: true, words: tx('Opens where the last statement closed.') }] : [];
  const short = await bkaShortItems(result.items || [], parsed, code, period);
  const held = bkaItemRows(short.items, !short.repeat && !follows && opening !== null && parsed.opening_minor != null);
  return Object.assign({ rows: rows.concat(said, held), warned: bkaWarned(parsed, code), refused: result.verdict === 'refuse', apart }, apart && !short.repeat ? await bkaFits(parsed, code, period.from) : {});
}
/** the engine's items in the page's short words; a statement already reconciled leaves the opening unsaid (the refusal stands alone) → { items, repeat } */
async function bkaShortItems(all, parsed, code, period) {
  const repeat = all.some((item) => item.code === 'period_repeat'), items = repeat ? all.filter((item) => !/^opening_not_/.test(item.code)) : all;
  const fresh = items.some((item) => item.code === 'period_overlap') ? (await bankOverlapRun(parsed, BANK_ADD.file.name, { code, text: BANK_ADD.text })).parsed.lines.length : 0; /* sum-ok: a count of lines, from the reading that lists only the new ones once kept */
  return { repeat, items: items.map((item) => Object.assign({}, item, { why: bkaShortWhy(item, period, fresh) })) };
}
const bkaMoney = (value) => CBUiMoney.groupedText(value.amount_minor, value.currency);
/** an opening apart names both amounts; an overlap says its days once and how many lines are new; any other item keeps the engine's words */
function bkaShortWhy(item, period, fresh) {
  if (item.code === 'period_overlap' && item.reconciled) return bkaOverlapWords(item.reconciled, period, fresh);
  const other = item.books_balance || item.last_closing;
  if (!item.opening || !other) return item.why;
  const amounts = { a: bkaMoney(item.opening), b: bkaMoney(other) };
  if (item.code === 'opening_not_last_closing') return txf('Statement opens at {a}, the one before closed at {b}.', amounts);
  return item.opening_derived ? txf('Statement works out to open at {a}, your books say {b}.', amounts) : txf('Statement opens at {a}, your books say {b}.', amounts);
}
/** "Overlaps 01 Jan, already reconciled. 1 new line." */
function bkaOverlapWords(done, period, fresh) {
  const from = done.from > period.from ? done.from : period.from, to = done.to < period.to ? done.to : period.to; /* sum-ok: the days both periods share, two dates, no money */
  const days = from === to ? bnoDay(from) : txf('{a} to {b}', { a: bnoDay(from), b: bnoDay(to) });
  return txf('Overlaps {days}, already reconciled.', { days }) + ' ' + txn('{count} new line.', '{count} new lines.', fresh);
}
/** the reader's warnings about this file, each one short line naming its line; [] when it read cleanly (a line dated after today is the date check's to say) */
function bkaWarned(parsed, code) {
  if (!(parsed.warnings || []).length) return []; /* sum-ok: a count of warnings */
  return bankWarnings({ warnings: parsed.warnings, lines: [] }).map((words) => bkaShortWarn(words, parsed, code));
}
const BKA_LEFT = {
  'unreadable amount': (line) => txf('Row {line}: unreadable amount, not read.', { line }),
  'no date': (line) => txf('Row {line}: no date, not read.', { line }),
  'unreadable date': (line) => txf('Row {line}: unreadable date, not read.', { line }),
  'unreadable balance': (line) => txf('Row {line}: unreadable balance, not used.', { line })
};
/** a broken balance (the statement's line number) or a row left out (the file's row number) in one short line; any other warning as it stands */
function bkaShortWarn(words, parsed, code) {
  const left = /^row (\d+): (unreadable amount|no date|unreadable date|unreadable balance)/.exec(words);
  if (left) return BKA_LEFT[left[2]](left[1]);
  const broken = /^line (\d+)(?: \(row \d+\))? \S+: the balance .* does not follow from the line before/.exec(words);
  if (!broken) return words;
  const line = parsed.lines[broken[1] - 1]; /* sum-ok: a place in the list, no money */
  return txf('Line {line}, {date}, {amount}: the balance does not follow.', { line: broken[1], date: bnoDay(line.date), amount: bkaMoney({ amount_minor: line.credit_minor || line.debit_minor, currency: bkstCurrency(parsed, code) }) });
}
/** up to three warnings as amber lines, then how many more (also batch upload's) */
const bkaWarnRows = (warned) => warned.slice(0, 3).map((words) => bkaRow(false, words)).join('') + (warned.length > 3 ? bkaRow(false, txn('{count} more line to check.', '{count} more lines to check.', warned.length - 3)) : ''); /* sum-ok: a count of warnings, no money */
/** the file could not be checked, so it is not offered for keeping */
function bkaUncheckable(rows, result) {
  return { rows: rows.concat([{ good: false, words: (result && result.why) || tx('This file could not be checked.') }]), refused: true };
}
/** whether the file opens somewhere else than the account stands: the books' own balance decides; the statement before it may still have lines to post */
function bkaStandsApart(result, opening) {
  const said = (one) => (result.items || []).some((item) => item.level !== 'info' && item.code === one);
  return said('opening_not_books') || (opening === null && said('opening_not_last_closing'));
}
/** the file does not open where this account stands: the ONE other account it does fit (bhnByBooks: an equality with the books, none or several say nothing) → { fits, others } */
async function bkaFits(parsed, code, from) {
  const others = bhdBanks().filter((one) => String(one.code) !== String(code)).map((one) => ({ code: one.code, name: one.name, held: bhdHeld(one.code) }));
  const digits = bkaFileDigits(), able = others.filter((one) => !digits || !one.held || one.held === digits); /* an account with another number is never offered */
  const hit = await bhnByBooks({ opening: Number.isSafeInteger(parsed.opening_minor) ? parsed.opening_minor : null, booksAt: from ? (each) => bhdBooksAt(each, from) : null }, able);
  return { others: others.length, fits: hit ? others.filter((one) => String(one.code) === hit.code)[0] : null };
}
/** the engine's items as lines: each warning in its words, then the ticks for what held (opening, then gap and overlap) */
function bkaItemRows(items, openingKnown) {
  const shown = items.filter((item) => item.level !== 'info'), named = (codes) => shown.some((item) => codes.indexOf(item.code) >= 0), rows = shown.map((item) => ({ good: false, words: String(item.why).replace(/\s*Say why before going on\.$/, '') })), /* at Keep nothing can be answered: the question is asked with the lines */
   
    noLines = items.filter((item) => item.code === 'period_gap' && item.level === 'info')[0]; /* an info gap ("No bank lines between ...") is a good line in the engine's own words, never a stop */
  if (openingKnown && !named(['opening_not_books', 'opening_not_last_closing'])) rows.push({ good: true, words: tx('Opens where your books are.') });
  if (!named(['period_repeat', 'period_overlap', 'period_gap'])) rows.push({ good: true, words: noLines ? noLines.why : tx('No gap, no overlap with the files kept.') });
  return rows;
}
/** a file kept before, with no days named by the server: said with the month of the file */
function bankAddKeptWords(kept, checked) {
  if (kept.already && !/\d{4}/.test(kept.words)) kept.words = txf('This statement is already kept, for {month}.', { month: bkhMonthLong(checked.period.to.slice(0, 7)) });
  return kept;
}
/** the file checked once more for keeping; the press is taken before the first wait, so a second one does nothing → the check, or null when it was refused */
async function bkaTaken() {
  BANK_ADD.busy = true;
  const checked = await bkstChecked(BANK_ADD.text, BANK_ADD.code).catch((failure) => ({ ok: false, why: cbRefusalSaid(failure, tx('The file could not be checked. Try again.')) }));
  if (checked.ok) return checked;
  BANK_ADD.busy = false;
  peBad('bks_out', checked.why);
  return null;
}
/** Keep it pressed: the existing keep (period, currency, fingerprint, POST); done = step 4 */
async function bankAddKeep() {
  if (BKST.busy || BANK_ADD.busy || !BANK_ADD.parsed) return;
  const checked = await bkaTaken();
  if (!checked) return;
  bkaPaint();
  await bkaKeepFile(checked);
}
/** kept: step four, and the rules run over a new file */
function bkaKept(kept, checked) {
  bkaKeepDigits(BANK_ADD.code);
  Object.assign(BANK_ADD, { step: 4, kept: bankAddKeptWords(kept, checked), said: null });
  if (BANK_ADD.kept.file && !BANK_ADD.kept.already) bkaRun(BANK_ADD.kept);
}
/** the keep itself; a Keep that failed has its words put back after the card is drawn again, which wipes their place */
async function bkaKeepFile(checked) {
  let refusalShown = '';
  try {
    const kept = await bkstKeep('bks_out', BANK_ADD.code, BANK_ADD.file, BANK_ADD.text, checked);
    if (kept) {
      bkaKept(kept, checked);
    } else refusalShown = (bkstEl('bks_out') || {}).innerHTML || '';
  } finally {
    BANK_ADD.busy = false;
    bkaPaint();
    const slot = refusalShown && bkstEl('bks_out');
    if (slot) slot.innerHTML = refusalShown;
  }
}
/** the statement just kept is the one the page opens, not the month's first → its month, or '' */
function bkaNewStatement() {
  const file = (BANK_ADD.kept || {}).file, account = bkhAccountByCode(BANK_ADD.code);
  if (!file || !account) return '';
  const month = String(file.period_to).slice(0, 7);
  if (typeof BANK_ONE !== 'undefined') Object.assign(BANK_ONE, { chosen: { key: account.account_id + '/' + month, id: file.id }, tab: 'todo' });
  return month;
}
/** Answer the lines: the account's Guessed tab, or Needs you when the lines read hold no guess; the page is left behind */
function bankAddDone() {
  const code = BANK_ADD.code;
  BANK_ADD.on = false;
  const month = bkaNewStatement();
  if (typeof bnoOpenFromList === 'function' && bnoOpenFromList(code, month)) return; /* the one-screen page, where it is switched on */
  const read = bankHubShow(code, 'guessed', '');
  if (read) read.then(() => bankHubNoGuess(code));
}
/** the quiet choice: read a file for this visit and keep nothing (the plain picker, as before) */
function bankAddJustRead() {
  BANK_ADD.on = false;
  try {
    history.replaceState(null, '', '#bank');
  } catch (failure) {
    bkQuiet('bank-add-history', failure);
  }
  bankStmtPaint();
  bankStmtJustRead();
}
