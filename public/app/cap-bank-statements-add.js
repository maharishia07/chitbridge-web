/* cap-bank-statements-add.js — the STATEMENTS BOX of the Bank view: Add statement (the form, the checks, the keep).
 * OWNS      the reader's checks before a file is kept (bkstChecked: period, currency, fingerprint), the keep (bkstKeep) and its words (bkstKeptSay); the form moved to its own page (bank-add-page.js, #bank/add: bank-redesign-1218 step 3)
 * CALLED BY bank-add-page.js (Keep it → bkstChecked → bkstKeep). Loaded AFTER app/cap-bank-statements.js; shares its page globals BKST and bkst*.
 * FLOW      a chosen file → bkstChecked (parse by the ONE reader, period, currency, sha256) → bkstKeep (POST booksStmtAdd) → the box is read again
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * Split out of cap-bank-statements.js (shrink W2, 2026-11-17): behaviour unchanged; the statement is never uploaded as a file to anything but the box's own record route.
 */
'use strict';
/** the statement's period as the reader found it (CBBankRecon.parse's from and to, else the dates of its own lines, as bankTake takes them); null when there is none */
function bkstPeriod(parsed) {
  const dates = (parsed.lines || []).map((item) => item.date).filter(Boolean).sort();
  const from = parsed.from || dates[0],
    to = parsed.to || dates[dates.length - 1];
  return from && to ? { from: String(from).slice(0, 10), to: String(to).slice(0, 10) } : null;
}
/** the currency of the ledger picked: what the file says, else what the ledger or the shop has on record; '' asks the person, nothing is assumed */
function bkstCurrency(parsed, code) {
  const ledger = (BANK_PAGE.accts || []).filter((item) => String(item.code) === String(code))[0] || {};
  return String(parsed.currency || ledger.currency || bkCur() || '').toUpperCase();
}
/** the file's text, or null when the browser could not read it */
async function bkstFileText(file) {
  try {
    return await file.text();
  } catch (failure) {
    bkQuiet('bank-stmts-text', failure);
    return null;
  }
}
/** the checks before a statement is kept: the reader's parse, the period and currency it names, the file's fingerprint → { ok: true, period, currency, hash } or { ok: false, why } */
async function bkstChecked(text, code) {
  const parsed = CBBankPreviewCheck.parse(CBBankRecon, text, { format: 'auto', preset: blPresetFor(BANK_PAGE, BKST.data, code), mapping: blMappingFor(BANK_PAGE, BKST.data, code), country: bkbCountry() }); /* the ONE reader: its period and currency, nothing parsed here */
  if (!parsed || !parsed.ok) return { ok: false, why: (parsed && parsed.why) || CBBankWords.say('unreadableAsStatement') };
  const period = bkstPeriod(parsed);
  if (!period) return { ok: false, why: tx('We could not tell which dates this statement covers, so it cannot be kept. Check it is a bank statement.') };
  const currency = bkstCurrency(parsed, code);
  if (!currency) return { ok: false, why: CBBankWords.say('whichCurrency') };
  const hash = await bkbHash(text);
  if (!/^[0-9a-f]{64}$/.test(hash)) return { ok: false, why: tx('This page cannot fingerprint the file here. Open ChitBridge over its secure address to keep statements.') };
  return { ok: true, period, currency, hash, closing: bankStoreFileClosing(parsed), account: bkstMaskedAccount(parsed.account) };
}
/** the file's own account number as its last four ('****1234'), or undefined when the file names none: the server compares it with the account number in the book's vault (REQ-FIRM-SEAT-WRONG-DOCUMENT) and refuses another account for every seat */
function bkstMaskedAccount(number) {
  const mask = typeof CBBankStatementCheck !== 'undefined' && number ? CBBankStatementCheck.maskAccount(number) : '';
  return mask || undefined;
}
/** what the server said about the statement it kept: the words it sent (or "Kept."), amber when it overlaps another kept statement */
function bkstKeptSay(kept) {
  return '<div class="pe-' + (kept && kept.overlaps && kept.overlaps.length ? 'warn' : 'ok') + '" data-testid="bank-stmts-kept-say" role="status">' + bkstE((kept && kept.words) || tx('Kept.')) + '</div>';
}
/** the api said this exact file is already kept for the account (409 ALREADY_IN_BOX) */
const bkstAlready = (failure) => !!failure && Number(failure.status) === 409 && String((failure.data || {}).code || failure.code || '') === 'ALREADY_IN_BOX';
/** the server's own sentence for a file kept before (it names the days), else ours */
const bkstAlreadyWords = (failure) => (typeof bodyWords === 'function' ? bodyWords(failure.data, tx('Already in your books')) : tx('Already in your books'));
/** keep the checked statement on our server, read the box again and say what the server said */
async function bkstKeep(out, code, file, text, checked) {
  const period = checked.period,
    currency = checked.currency,
    hash = checked.hash;
  BKST.busy = true;
  try {
    const kept = await api('booksStmtAdd', { body: { account: code, label: String((bkstEl('bks_label') || {}).value || '').trim() || undefined, period_from: period.from, period_to: period.to, currency, sha256: hash, name: file.name, text, layout: blLayoutOf(blPresetFor(BANK_PAGE, BKST.data, code), blMappingFor(BANK_PAGE, BKST.data, code)) || undefined, closing_minor: Number.isSafeInteger(checked.closing) ? checked.closing : undefined, statement_account: checked.account } }); /* REQ-STATEMENT-CLOSING: the file's own closing, so a later sign-off can be compared to it (a typed figure is never sent here) */
    BKST.pickAcct = code;
    await bankStmtLoad();
    const slot = bkstEl(out);
    if (slot) slot.innerHTML = bkstKeptSay(kept);
    return kept || { words: tx('Kept.') };
  } catch (failure) {
    if (bkstAlready(failure)) { peOk(out, bkstE(tx('Already in your books'))); return { words: cbRefusalSaid(failure, bkstAlreadyWords(failure)), already: true }; } /* the api's 409 ALREADY_IN_BOX: the same file is kept for this account */
    peBad(out, failure, tx('The statement could not be kept'));
    return null;
  } finally {
    BKST.busy = false;
  }
}
/** why Add statement cannot start yet: no account picked, no file picked, or no country words; '' when it can */
function bkstAddRefusal(code, file) {
  if (!code) return tx('Pick which bank account this statement is for.');
  if (!file) return tx('Pick the statement file first.');
  return bkbNoCountryWords() || '';
}
/* ── the grid: account × month → bank-home (bankHomeGridHtml) ── */
/** the statement box of these ledgers, read: for a page that needs to know which accounts a statement is asked of (batch upload) */
async function bkstReadFor(accounts) {
  BANK_PAGE.accts = accounts;
  BKST.banks = bkbBanks(accounts);
  if (BKST.fy === null) bkstStartYear();
  await bkstReadYear();
}
/** the box as last read (its remembered column layouts) */
const bkstKeptData = () => BKST.data;
