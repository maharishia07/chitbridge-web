/* app/bank-hub-add.js — the ONE "Add a statement" box of the Bank hub: drop a file, we find the account (bank flow slice 1, item C)
 * OWNS      bhdFind (the evidence: number, then the books' balance, then ask) · bhdParse (the file read by the ONE reader, the page's layout first, then each remembered one) · bhdBooksAt · bhdGapLines · bhdSheetGapRead · bhdHowWords (the words that say how the account was found)
 * CALLED BY bank-add-page.js (the page #bank/add draws the box that lived here; bank-redesign-1218 step 3); tests e2e/bank-hub-next.test.cjs (bhnWhere), e2e/bank-hub-add-find.test.cjs, e2e/bank-hub-wiring.test.cjs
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
/** the account as the bank list carries it (its id and the digits the server keeps), or null before the list is read */
const bhdListed = (code) => ((typeof bkstNow === 'function' && bkstNow().data && bkstNow().data.accounts) || []).filter((one) => String(one.code) === String(code))[0] || null;
/** the digits this device still holds for an account, not yet sent */
const bhdOnDevice = (code) => String((bkbLoad('acctdetails:' + code, {}) || {}).last4 || '');
/** the last four digits of a bank account: the server's, else this device's until they are sent ('' when none was given) */
const bhdHeld = (code) => String((bhdListed(code) || {}).last4 || '') || bhdOnDevice(code);
/** the device forgets the digits of one account (the bank and branch names stay) */
function bhdForget(code) {
  const kept = Object.assign({}, bkbLoad('acctdetails:' + code, {}));
  delete kept.last4;
  bkbSave('acctdetails:' + code, kept);
}
/** send an account's digits to the server → the device forgets them; `replace` = typed by hand, else an empty one only. Not sent (an older server, offline): the device keeps them */
async function bhdSend(code, last4, replace) {
  const account = bhdListed(code);
  if (!account || !/^[0-9]{4}$/.test(last4) || typeof bkaMay !== 'function' || !bkaMay() || account.last4 === undefined) return;
  try {
    const kept = await api('booksBankLast4', { body: { account_id: account.account_id, last4, only_if_empty: !replace } });
    account.last4 = kept.last4;
    bhdForget(code);
    if (typeof bflDigitsSaid === 'function') bflDigitsSaid(account); /* the Bank list shows them at once */
    if (kept.last4 !== last4) toast(txf('{name} already has {digits} kept. That number is used.', { name: account.name, digits: kept.last4 }));
  } catch (failure) {
    if (replace) toast(cbRefusalSaid(failure, tx('The digits are kept on this device only, for now.'))); /* typed by hand: said; the quiet retry of held digits stays quiet */
    bkQuiet('bank-last4', failure);
  }
}
/** the digits typed on this device before the server kept them: sent once, at the next use */
function bhdSendHeld() {
  ((typeof bkstNow === 'function' && bkstNow().data && bkstNow().data.accounts) || []).forEach((account) => {
    const held = bhdOnDevice(account.code);
    if (held) bhdSend(account.code, held, false);
  });
}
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
/** the dates of the books' lines on this account in the gap the ENGINE names (its period_gap item: from = the day the last signed statement ended, to = the day this one starts), read by the chart's own reader; the engine counts them (those on the two edge days do not count); null when they cannot be read, so the engine keeps its warning (FW3-GAP-ENGINE-1) */
async function bhdGapLines(code, gap) {
  try {
    const reply = await bkcRead({ code }, gap.from, gap.to);
    return ((reply && reply.lines) || []).map((line) => String(line.date).slice(0, 10));
  } catch (failure) {
    bkQuiet('bank-gap-lines', failure);
    return null;
  }
}
/** the Add sheet's gap: the gap the engine names (period_gap) in the sheet's own check → the books' line dates in it (bhdGapLines), read once per statement and kept on the page record; `reask` then asks the check again and the ENGINE counts them (FW3-GAP-ENGINE-1) */
async function bhdSheetGapRead(page, key, code, check, reask) {
  const gapItem = ((check || {}).items || []).filter((item) => item.code === 'period_gap')[0];
  if (!gapItem || page.gapKey === key) return;
  Object.assign(page, { gapKey: key, gapLines: null });
  page.gapLines = await bhdGapLines(String(code || page.acct), gapItem);
  if (page.gapLines) reask();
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
/** the layouts the box remembers for the accounts, each once: [{ preset?, mapping? }]; the file's account is not known yet, so each is tried after the page's own choice (bank flow v2: read with the account's layout, not only the preset) */
function bhdRemembered() {
  const seen = {}, data = bhtBankState().data;
  return ((data && data.accounts) || []).map((one) => blStoredFor(data, one.code)).filter((layout) => layout && !seen[JSON.stringify(layout)] && (seen[JSON.stringify(layout)] = true)).map((layout) => ({ preset: layout.preset, mapping: layout.columns }));
}
/** the file read by the ONE reader: with the page's own preset first, then each remembered layout until one reads it */
function bhdParse(text) {
  const tries = [{ preset: bankPageNow().preset || undefined, mapping: undefined }].concat(bhdRemembered());
  let parsed = null;
  for (const one of tries) {
    parsed = CBBankPreviewCheck.parse(CBBankRecon, text, { format: 'auto', preset: one.preset, mapping: one.mapping, country: bkbCountry() });
    if (parsed && parsed.ok) return parsed;
  }
  return parsed;
}
