/* app/cap-bank-details.js — the BANK DETAILS capability of a bank account: bank, branch code and the last four digits of the account number, asked once; the digits are kept by the server (bank-hub-add.js bhdSend), the bank and branch on this device. Split out of cap-bank.js, code moved verbatim; no money is touched.
 * OWNS      bkbBranchRule · bkbBranchWords · bkbDetails · bkbHeldNumber · bankDetailsOpen (the dialog) · bankDetailsSave
 * CALLED BY public/accounts.html (script tag, before cap-bank.js); cap-bank.js (the band's details button) and cap-bank-sheet.js (bkbHeldNumber) call it at run time; its functions are global
 * FLOW      the band's Bank details button → bankDetailsOpen → bankDetailsSave → bkbSave (cap-bank.js) → bkshPrime (the statement is checked again with the number)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      personal-data
 */
'use strict';
/**
 * W15-24 · the BANK DETAILS of a bank account: bank, branch code and the LAST FOUR of the account number. Asked once, optional ("not given" stays unknown, never defaulted), and matched against a file that carries a number.
 * Only the last four are kept, never the full number: that is all the match needs, and it is the form Australian banks themselves show (the Consumer Data Right banking standard's maskedNumber).
 * The digits go to the server (bank-hub-add.js bhdSend); until they are sent this device holds them.
 * The branch code is the country's own: AU a 6-digit BSB (allocated by AusPayNet), IN an IFSC, else a free branch code. Bank and branch are kept on THIS device for this shop and account (the books have no field for them yet: a server home needs
 * an api field and a migration, which is the owner's decision), so another device or the adviser's seat does not see them until then.
 * Figures cited from the walker's knowledge, not looked up in this round: cb-country to cite-check before a requirement is written.
 */
/** the country's branch-code rule: helpers.js bankBranchRule (the pack's own first, else the one table); null = a free, neutral 'Branch code' */
/** one home each, also for "Add a bank account" and the Bank page: the last-four box and the words for a shop with no bank ledger */
const bankLast4Field = (id, value) => peField(id, 'Last 4 digits of the account number', peInput(id, value, '', 'text', ' maxlength="4" inputmode="numeric" autocomplete="off"'));
const bkbNoBankWords = () => tx('There is no bank ledger yet. Add one under Shop ledgers.');
const bkbBranchRule = () => bankBranchRule(bkbCountry());
const bkbBranchWords = () => {
  const rule = bkbBranchRule();
  return rule ? [rule.word, rule.hint] : ['Branch code', 'the branch code, if your bank has one'];
};
const bkbDetails = () => bkbLoad('acctdetails:' + (BANK_PAGE.stmtAcct || BANK_PAGE.acct), {}) || {};
/** the account number the books hold for this bank account, masked ('****1234'), or '' when none is held */
function bkbHeldNumber() {
  const held = bkbDetails();
  return held.last4 ? '****' + held.last4 : '';
}
/** the dialog that holds this account's bank, branch and last four digits */
function bankDetailsOpen() {
  if (typeof bsetOwner === 'function' && bsetOwner()) return bsetOfLedger(BANK_PAGE.stmtAcct || BANK_PAGE.acct); /* Bank settings on: the one form */
  const held = bkbDetails(),
    words = bkbBranchWords();
  ui.dialog({
    mount: 'BKS014-U04', pop: 'POP092',
    titleText: tx('Bank details of this account'),
    bodyStyle: 'display:flex;flex-direction:column;gap:8px',
    body: peField('bk_dbank', 'Bank', peInput('bk_dbank', held.bank, '', 'text', ' maxlength="60" autocomplete="off"')) +
      peField('bk_dbranch', words[0], peInput('bk_dbranch', held.branch, tx('For example') + ' ' + ((bkbBranchRule() || {}).example || ''), 'text', ' maxlength="20" autocomplete="off"')) +
      bankLast4Field('bk_dlast4', held.last4) +
      '<div class="pe-note">' + bkbE(tx('Only the last four digits are kept, so a statement that carries the account number can be checked against this account. The bank and branch are kept on this device only.')) + '</div><div id="bk_dout" class="pe-slot"></div>',
    footerHtml: ui.action('cancel', { mount: 'BKS014-U04', key: 'cancel', code: 'BKS014-B29', surface: 'dialog', onPress: () => closeModal() }) +
      ui.action('save', { mount: 'BKS014-U04', key: 'save', code: 'BKS014-B28', surface: 'dialog', effect: 'preference', testid: 'bank-details-save', onPress: () => bankDetailsSave() })
  });
}
/** why the branch code or last four digits is refused, in words, or '' when both are fine */
function bankDetailsRefusal(branch, last4) {
  if (last4 && !/^[0-9]{4}$/.test(last4)) return 'The last four digits of the account number are four digits.';
  const rule = bkbBranchRule();
  if (branch && rule && rule.pattern && !new RegExp(rule.pattern).test(branch)) return rule.hint ? 'The ' + rule.word + ' is ' + rule.hint + '.' : 'That branch code is not in the right form.';
  return '';
}
/** the details dialog's Save: each field trimmed, a refusal in words, else stored for the account */
function bankDetailsSave() {
  const bank = String(peVal('bk_dbank') || '').trim(),
    branch = String(peVal('bk_dbranch') || '').trim(),
    last4 = String(peVal('bk_dlast4') || '').trim(),
    out = bkbEl('bk_dout');
  const refuse = (words) => out && (out.innerHTML = '<div class="pe-bad" role="alert" data-testid="bank-details-bad">' + bkbE(tx(words)) + '</div>');
  const refusal = bankDetailsRefusal(branch, last4);
  if (refusal) return refuse(refusal);
  bkbSave('acctdetails:' + (BANK_PAGE.stmtAcct || BANK_PAGE.acct), { bank, branch, last4 });
  if (typeof bhdSend === 'function') bhdSend(BANK_PAGE.stmtAcct || BANK_PAGE.acct, last4, true);
  if (typeof BKSH !== 'undefined') BKSH.ctl = null; /* the statement is checked again with the number */
  closeModal();
  if (typeof bkshPrime === 'function') bkshPrime().then(() => bankPaint()).catch((failure) => bkQuiet('bank-details', failure));
  bankPaint();
  toast(tx('Bank details kept.'));
}
