/* app/cap-bank-settle.js — the ledger a bank line settles in: an account with no cash or bank role posts nothing but a transfer (BANK-SECOND-ACCOUNT-1 slice 1, 20 Dec 2026)
 * OWNS      bkshFollowRegistration · bkshTaxUnread · bkshUnreadRefusal (FIN-208: card takings wait when the registration was not read) · bkbRoleless (the ONE yes/no, read from bkbModeOf: the statement's ledger is in the chart and has no cash, bank, upi or card role) · bkshGuardPost (the post adapter wrapped so a line of such an account is refused before any door is called) · bkbNoRoleRefusal / bkbNoRoleToast (the refusal in words, with its code) · bkshStatementOwn (the roleless statement's own ledger as the engine's statement_account, so a savings statement may name the main bank in a transfer)
 * CALLED BY cap-bank-sheet.js (the answer sheet's post) · cap-bank-rows.js bankRecord (a chit's pay sheet); loaded before both by accounts.html
 * FLOW      the statement's account -> bkbModeOf (cap-bank.js) says its mode or null -> null on a ledger in the chart = refused with BANK_ACCOUNT_NO_ROLE; a transfer and a returned-cheque reversal pass (they name their own ledgers); an account the chart does not list is left as before
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS018
 * OWNER     cb-finance
 * RISK      money
 */
'use strict';
const BKB_NO_ROLE = 'BANK_ACCOUNT_NO_ROLE'; /* the error-code register's code for this refusal (cb-api registers it) */
const BKB_NO_ROLE_PASSES = ['contra', 'cheque_dishonoured']; /* the passes */
const BKB_LEDGER_KINDS = ['expense', 'other_income', 'walkin_day']; /* FW4-02: a cost, other income and card takings (sales) name the statement's own ledger BY CODE (bkshModeOf), the api's one door (endOf) and the engine's one resolver (end_) check it; loans, credit given, tax payments, drawings and bills still stay refused */
const BKB_PAYMENT_KINDS = ['payment_received', 'payment_made']; /* money in from / out to a customer or supplier: POST /payments names the statement's own ledger (bkbModeOf as 'payment'), so these post to a bank ledger the owner added; every other kind stays refused for it */ /* a transfer names both its ledgers; a returned cheque mirrors the receipt it names: neither goes by the statement's mode */
/** true when the account is in the chart and has no cash, bank, upi or card role: a line of it would be booked to the main bank by the fixed "bank" mode */
function bkbRoleless(accts, code) {
  return (accts || []).some((item) => String(item.code) === String(code)) && bkbModeOf(accts, code) === null;
}
/** the statement's own ledger when it has no cash or bank role (a savings account the owner added), as the engine reads it (statement_account): then the main bank may be named as the other end of a transfer; undefined for the main bank's own statement */
function bkshStatementOwn() {
  const code = String(bkshBook().stmtAcct || bkshBook().acct);
  return bkbRoleless(bkshBook().accts, code) ? { code, name: bkshStatementAccount().name || code } : undefined;
}
/** the refusal of a line, as a post reply carries it: the words and their code */
function bkbNoRoleRefusal() { return { ok: false, code: BKB_NO_ROLE, why: CBBankWords.say('noRole') }; }
/** the same refusal as a toast that carries its code (data-cb-error-code), for a press that has no line to mark */
function bkbNoRoleToast() {
  const words = CBBankWords.say('noRole');
  refusalFacts(new Error(words), { code: BKB_NO_ROLE }); /* the one place a refusal's code is kept for the toast (core.js) */
  toast(words);
}
/** FIN-208: card takings carry tax or not by the shop's registration. Not read = the read failed, or it said "registered" without saying whether tax is collected: never taken as "no tax" */
function bkshTaxUnread() { return BKSH.taxRegistered === 'unread' || (BKSH.taxRegistered === true && typeof BKSH.inputCredit !== 'boolean'); }
/** the line waits, in the shop's own tax word; the other lines of the press go through */
function bkshUnreadRefusal() { return { ok: false, why: txf('We could not read whether this shop is registered for {tax}. Try again.', { tax: packWord('taxName') }) }; }
/** FIN-208: a line's entry is proposed with the registration as it was read then. Read again and different (a read that failed, then worked) → the proposals are made again, here only; the person's own answers go back on their lines (ACC-518) */
function bkshFollowRegistration() {
  const now = JSON.stringify([BKSH.taxRegistered, BKSH.inputCredit]);
  if (BKSH.ctl && BKSH.key === bkshKey() && BKSH.madeWith !== now) { BKSH.carried = BKSH.ctl.carry(); BKSH.ctl = bkshController(); BKSH.said = bkshLoadStatement(); }
  BKSH.madeWith = now;
}
/** a cost paid to a supplier (the event is an expense, or the api's bank_expense_supplier kind); a party who is a customer is not one */
function bkbCostToSupplier(item, kind) {
  return ['expense', 'bank_expense_supplier'].includes(kind) && (item.party || {}).kind !== 'customer';
}
/** the post adapter, refusing every kind but a transfer for an account with no cash or bank role before any door is called; its batch door skips such a line so it comes here one by one */
function bkshGuardPost(post) {
  const own = () => bkshBook().stmtAcct || bkshBook().acct, kind = (item) => CBBankPost.typeOf(item.event);
  const named = (item) => !!(item.party || (item.event || {}).party), onLedger = (item) => bkbModeOf(bkshBook().accts, own(), 'payment') && (BKB_PAYMENT_KINDS.includes(kind(item)) || bkbCostToSupplier(item, kind(item)) || (BKB_LEDGER_KINDS.includes(kind(item)) && !named(item))); /* a cost to a named supplier names its ledger by code like any cost (api books-bank-tax bankExpenseSupplier, ruling 30 Nov) */
  const refused = (item) => bkbRoleless(bkshBook().accts, own()) && !BKB_NO_ROLE_PASSES.includes(kind(item)) && !onLedger(item);
  const unread = (item) => kind(item) === 'walkin_day' && bkshTaxUnread();
  const guarded = async (item) => (refused(item) ? bkbNoRoleRefusal() : unread(item) ? bkshUnreadRefusal() : post(item));
  return Object.assign(guarded, post, { batchable: (item) => !refused(item) && !unread(item) && post.batchable(item) });
}
