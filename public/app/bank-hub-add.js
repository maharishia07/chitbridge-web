/* app/bank-hub-add.js — the ONE "Add a statement" box of the Bank hub: drop a file, we find the account (bank flow slice 1, item C)
 * OWNS      bankHubAddHtml (the box) · bankHubAddGo (the press) · bankHubAddPick (the one question when the account is not found) · bhdFind (the evidence: number, then the books' balance, then ask)
 * CALLED BY cap-bank-statements-add.js bkstAddHtml (one line: the box replaces the account-first form); tests e2e/bank-hub-next.test.cjs (bhnWhere), e2e/bank-hub-wiring.test.cjs
 * FLOW      file ──▶ the ONE reader (CBBankRecon.parse) ──▶ bhnWhere: the file's number against the last four the device holds per account (the ENGINE's CBBankStatementCheck.check), else the file's opening against each account's books the day before (the chart's own reader bkcRead/bkcBalanceAt), else one question ──▶ the existing keep (bkstChecked + bkstKeep: period, currency, fingerprint, POST /bank/statement-files)
 * LAYOUT   the file is read with the page's preset, else the layout an account remembers (bank-layout.js); the keep then re-reads it with the CHOSEN account's own layout (bkstChecked).
 * ⭐ NEVER A GUESS: one match decides and is SAID ("found from the account number"); none or several ask, listing only bank accounts. The account numbers are the device's (cap-bank-details.js keeps the last four); a device with none says "not compared" and goes on to the books.
 * ⭐ NOTHING POSTS: this keeps a file and reads the books. A 409 ALREADY_IN_BOX is "Already in your books" (cap-bank-statements-add.js).
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (reads and a file record; no entry is made)
 */
'use strict';
const BANK_HUB_ADD = { pending: null };
/** the box: a file field, one sentence on how the account is found, and the slots for what was found and for the one question */
function bankHubAddHtml() {
  return (
    '<div class="bhd-box" data-testid="bank-hub-add"><b>' + bkstE(tx('Add a statement')) + '</b>' +
    '<p class="pe-note">' + bkstE(tx('Any account. We match the file to the right account. If we cannot, we ask.')) + '</p>' +
    peField('bhd_file', CBBankWords.say('fileLabel'), '<input data-cbsid="BKS014-I30" class="inp" type="file" id="bhd_file" data-testid="bank-hub-file" accept=".csv,.json,.txt,.ofx,.qfx,.qif,text/csv,application/json">') +
    peBtn('bank-hub-add-go', 'Add a statement', 'bankHubAddGo()') +
    '<div id="bhd_found" class="pe-slot" data-testid="bank-hub-found"></div><div id="bhd_ask" class="pe-slot" data-testid="bank-hub-ask"></div></div>'
  );
}
/** the last four digits the device holds for a bank account ('' when none was given) */
const bhdHeld = (code) => String((bkbLoad('acctdetails:' + code, {}) || {}).last4 || '');
/** the day before an ISO day */
const bhdDayBefore = (day) => new Date(Date.parse(day.slice(0, 10) + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
/** the bank accounts a file can be for: the page's bank ledgers, without a clearing ledger (card or UPI settlements) nobody has asked a statement for (bkhNotAsked, the Bank home's own rule) */
const bhdBanks = () => bkstBanks().filter((one) => { const row = bkhAccountByCode(one.code); return !(row && bkhNotAsked(row)); });
/** the books' balance of one account the day before the file starts: the api's own opening of a ledger read that begins on the file's first day (so it never depends on the day the books start), or null when it cannot be read */
async function bhdBooksAt(code, from) {
  try {
    return bkcBalanceAt(await bkcRead({ code }, from, from), from, bhdDayBefore(from));
  } catch (failure) {
    bkQuiet('bank-hub-books', failure);
    return null;
  }
}
/** the ENGINE's check of a file number against the accounts that hold one → its account answer { id, how } or null */
function bhdCheckAccount(number, accounts) {
  const got = CBBankStatementCheck.check({ currency: '', statement: { account: number }, lines: [], accounts: accounts.map((one) => ({ id: one.code, name: one.name, number: '****' + one.held })) });
  return got && got.ok ? got.account : null;
}
/** which account a parsed file is for: bhnWhere with this page's evidence → { how, code, options } */
function bhdFind(parsed) {
  const accounts = bhdBanks().map((one) => ({ code: one.code, name: one.name, held: bhdHeld(one.code) })), from = (bkstPeriod(parsed) || {}).from;
  return bhnWhere({ number: parsed.account || '', opening: Number.isSafeInteger(parsed.opening_minor) ? parsed.opening_minor : null, accounts, checkAccount: bhdCheckAccount, booksAt: from ? (code) => bhdBooksAt(code, from) : null });
}
/** the words that say HOW the account was found */
const bhdHowWords = (found, name) => txf(found.how === 'number' ? 'For {a}: the account number matches.' : found.how === 'books' ? 'For {a}: the opening balance matches.' : 'For {a}: your only bank account.', { a: name });
/** the one question: a list of bank accounts only, nothing chosen for the person */
function bhdAskHtml(options) {
  return '<div class="pe-warn" role="status"><p>' + bkstE(tx('Which account is this?')) + '</p>' + peSel('bhd_pick', [['', tx('Choose an account')]].concat(options.map((one) => [one.code, one.name])), '', ' data-cbsid="BKS014-I31" data-testid="bank-hub-pick"') + ' ' + peBtn('bank-hub-pick-go', 'Use this account', 'bankHubAddPick()') + '</div>';
}
/** keep the file for an account: say how it was found, then the existing checks and the keep */
async function bhdKeep(file, text, code, how) {
  const bank = bkstBanks().filter((one) => one.code === String(code))[0] || { name: code }, found = bkstEl('bhd_found'), questionSlot = bkstEl('bhd_ask');
  if (questionSlot) questionSlot.innerHTML = '';
  if (found) found.innerHTML = how ? '<div class="pe-note" data-testid="bank-hub-found-say">' + bkstE(how(bank.name)) + '</div>' : '';
  const checked = await bkstChecked(text, code);
  if (!checked.ok) return peBad('bks_out', checked.why);
  return bkstKeep('bks_out', code, file, text, checked);
}
/** the layouts the box remembers for the accounts, each once: [{ preset?, mapping? }]; the file's account is not known yet, so each is tried after the page's own choice (bank flow v2: read with the account's layout, not only the preset) */
function bhdRemembered() {
  const seen = {}, data = bhtBankState().data;
  return ((data && data.accounts) || []).map((one) => blStoredFor(data, one.code)).filter((layout) => layout && !seen[JSON.stringify(layout)] && (seen[JSON.stringify(layout)] = true)).map((layout) => ({ preset: layout.preset, mapping: layout.columns }));
}
/** the file read by the ONE reader: with the page's own preset first, then each remembered layout until one reads it */
function bhdParse(text) {
  const tries = [{ preset: BANK_PAGE.preset || undefined, mapping: undefined }].concat(bhdRemembered());
  let parsed = null;
  for (const one of tries) {
    parsed = CBBankRecon.parse(text, { format: 'auto', preset: one.preset, mapping: one.mapping, country: bkbCountry() });
    if (parsed && parsed.ok) return parsed;
  }
  return parsed;
}
/** the chosen file read by the ONE reader → { file, text, parsed }, or a sentence (string) saying why not */
async function bhdRead() {
  const file = ((bkstEl('bhd_file') || {}).files || [])[0], refusal = bkstAddRefusal('x', file);
  if (refusal) return refusal;
  const text = await bkstFileText(file);
  if (text === null) return CBBankWords.say('unreadable');
  const parsed = bhdParse(text);
  return parsed && parsed.ok ? { file, text, parsed } : (parsed && parsed.why) || CBBankWords.say('unreadableAsStatement');
}
/** Add a statement pressed: read it, find the account, keep it (or ask once) */
async function bankHubAddGo() {
  if (BKST.busy) return;
  const read = await bhdRead();
  if (typeof read === 'string') return peBad('bks_out', read);
  const { file, text, parsed } = read;
  const found = await bhdFind(parsed);
  if (found.code) return bhdKeep(file, text, found.code, (name) => bhdHowWords(found, name));
  BANK_HUB_ADD.pending = { file, text };
  const questionSlot = bkstEl('bhd_ask');
  if (questionSlot) questionSlot.innerHTML = bhdAskHtml(found.options);
}
/** the answer to the one question: keep the waiting file for the account chosen */
async function bankHubAddPick() {
  const code = String((bkstEl('bhd_pick') || {}).value || ''), wait = BANK_HUB_ADD.pending;
  if (!code) return peBad('bks_out', tx('Choose the account.'));
  if (!wait) return peBad('bks_out', tx('Choose the file first.'));
  BANK_HUB_ADD.pending = null;
  return bhdKeep(wait.file, wait.text, code, (name) => txf('For {a}: the one you chose.', { a: name }));
}
