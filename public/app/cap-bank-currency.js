/* app/cap-bank-currency.js — CB ACCOUNTS · BANK: the currency of a statement: what the file says, what the person confirmed, the question asked once when it says nothing, and the check against the bank account's own currency. Split out of cap-bank.js, code moved verbatim.
 * OWNS      bkbStatementCurrency · bkbAcctCur · bankCurrencyAsk · bankCurrencyUse · bankCurrencyRun
 * CALLED BY public/accounts.html (script tag right after cap-bank.js); cap-bank.js (bankTake) and the currency question's button call it at run time; its functions are global
 * FLOW      bankTake (cap-bank.js) → bkbStatementCurrency → bankCurrencyRun → (no currency) bankCurrencyAsk → bankCurrencyUse → bankCurrencyRun → bankRun (cap-bank.js)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money
 */
'use strict';
/** FIN-111 (B5-05): a statement's currency is what the FILE says, else what the person confirmed for this file; never the account's by default (a USD file would be read as AUD). '' = ask. */
function bkbStatementCurrency(fileCurrency, confirmed) {
  return String(fileCurrency || confirmed || '').toUpperCase();
}
/** the currency the statement's bank account has on record: the account's own, else the ledger's; '' when neither is known (then the person is asked) */
function bkbAcctCur() {
  const ledger = (BANK_PAGE.accts || []).filter((item) => String(item.code) === String(BANK_PAGE.stmtAcct || BANK_PAGE.acct))[0] || {};
  return String(ledger.currency || bkCur() || '').toUpperCase();
}
/** B5-05: the file does not say its currency (and this device has no confirmation for it), so ask once; the statement is not read against the books until the person answers */
function bankCurrencyAsk() {
  const shopCurrency = bkbAcctCur(); /* the one fact the shop already states, shown filled in: one press confirms it, the field changes it */
  bkbEl('bk_res').innerHTML = '';
  bkbEl('bk_out').innerHTML =
    '<div class="pe-note" data-testid="bank-currency-ask">' +
    bkbE(tx(shopCurrency ? 'This statement is in the currency below (your shop\'s). Change it if the file is in another.' : CBBankWords.W.whichCurrency)) +
    ' <input class="inp" id="bk_cur" type="text" maxlength="3" size="4" autocomplete="off" value="' + bkbE(shopCurrency) + '" data-testid="bank-currency" data-cbsid="BKS014-S01" aria-label="' + bkbE(tx('Statement currency, three capital letters')) + '"> <button data-cbsid="BKS014-B09" type="button" class="act" data-testid="bank-currency-go" onclick="bankCurrencyUse()">' +
    bkbE(tx('Read this statement')) +
    '</button></div>';
  if (window.CBUnsaved) CBUnsaved.watch(bkbEl('bk_out')); /* a currency the person changed asks before the menu, Back, reload or a shop switch drops it */
}
function bankCurrencyUse() {
  const chosen = String((bkbEl('bk_cur') || {}).value || '').trim().toUpperCase();
  if (!chosen) return toast(tx('Say which currency the statement is in first.'));
  if (typeof CBMoney !== 'undefined' && CBMoney.isIsoCurrency && !CBMoney.isIsoCurrency(chosen)) return toast(tx('That is not a currency code. Use three capital letters.'));
  BANK_PAGE.stmtCur = chosen;
  if (BANK_PAGE.curKey) bkbSave(BANK_PAGE.curKey, chosen); /* asked once per file on this device */
  bankCurrencyRun().catch((failure) => bkQuiet('bank-currency', failure));
}
/** the statement's currency, asked when the file did not say: it must be the bank account's (nothing is converted), then the books are read */
async function bankCurrencyRun() {
  if (!BANK_PAGE.stmtCur) return bankCurrencyAsk();
  const accountCurrency = bkbAcctCur();
  if (accountCurrency && BANK_PAGE.stmtCur.toUpperCase() !== accountCurrency) {
    BANK_PAGE.parsed = null;
    BANK_PAGE.rows = [];
    bkbEl('bk_res').innerHTML = '';
    return peBad('bk_out', txf('This statement is in {a} but the bank account is in {b}. Nothing is converted.', { a: BANK_PAGE.stmtCur, b: accountCurrency }));
  }
  bkbEl('bk_out').innerHTML = '';
  await bankRun();
  bankFileAccountNote();
}
