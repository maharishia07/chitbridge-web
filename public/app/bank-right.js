/* app/bank-right.js — "Is it the right bank account?" is asked ONCE per statement and the answer is kept (bank flow v2, walk rows 28, 32, 42)
 * OWNS      brKey (the device key of one statement's answer) · brOpeningCodes (which pending checks are this same question) · bankRightAnswer (the press "It is right, go on") · bankRightRestore (a statement read again starts answered) · bankRightApply (the check's twin question is ticked with it)
 * CALLED BY cap-bank.js (bankKeepRead, the red bar's button) and cap-bank-opening.js (bkshLoadStatement); tests e2e/bank-finish-1217.test.cjs
 * FLOW      the red bar asks once ──▶ "It is right, go on" ──▶ kept on this device by account and file ──▶ the next visit starts answered; the statement check's own "opens at a different balance … say why" (the SAME question) is ticked with it, so Add this line never asks it again on another screen.
 * ⭐ NO SECOND QUESTION: the engine's check codes opening_not_books / opening_not_last_closing are the red bar's question in other words; any other check (a line dated in the future) still asks.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      reads (an answer kept on this device; nothing posts)
 */
'use strict';
const brPage = () => BANK_PAGE;
const brSheet = () => (typeof BKSH === 'undefined' ? null : BKSH);
const BR_SAME_QUESTION = ['opening_not_books', 'opening_not_last_closing'];
/** the device key of one statement's answer: the account and the file's own fingerprint */
const brKey = (account, hash) => 'right:' + account + ':' + hash;
/** the pending check codes that are this same question (a pending entry is a code or { code }) */
const brOpeningCodes = (pending) => (pending || []).map((one) => (one && one.code) || one).filter((code) => BR_SAME_QUESTION.indexOf(code) >= 0);
/** walk row 28: how far apart the statement's opening and the books' balance are, in minor units (a compare of two carried figures, said in the red bar; nothing is posted) */
const brApart = (statementMinor, booksMinor) => Math.abs(Number(statementMinor) - Number(booksMinor)); /* sum-ok: the distance between two carried figures, never added into a total */
/** true when the statement opens exactly where the latest EARLIER kept statement of the account closed (the same day counts): there is no doubt about the account then. A compare of two carried figures */
function brFollowsFiles(files, { accountId, from, to, opening, closing, ownId }) {
  if (opening == null || !from) return false;
  const own = (file) => file.id === ownId || (String(file.period_from) === from && String(file.period_to) === to && file.closing_minor === closing); /* sum-ok: finds the statement itself by its own figures */
  const earlier = (files || []).filter((file) => file.account_id === accountId && file.closing_minor != null && String(file.period_to) <= from && !own(file));
  const latest = earlier.reduce((day, file) => (String(file.period_to) > day ? String(file.period_to) : day), ''); /* sum-ok: a latest day, not money */
  return earlier.some((file) => String(file.period_to) === latest && Number(file.closing_minor) === Number(opening)); /* sum-ok: a compare of two carried figures */
}
/** that answer for an account by its ledger code, from the kept files the page holds */
function brFollows(code, parsed, opening, ownId) {
  const account = typeof bkhAccountByCode === 'function' ? bkhAccountByCode(code) : null, data = typeof BKST !== 'undefined' && BKST ? BKST.data : null;
  if (!account || !data || !parsed) return false;
  const period = bkstPeriod(parsed) || {};
  return brFollowsFiles(bkhKept(data), { accountId: account.account_id, from: period.from, to: period.to, opening, closing: parsed.closing_minor, ownId: ownId || '' });
}
/** the statement on the page */
const brFollowsPage = () => !!brPage().parsed && typeof bankStatedOpening === 'function' && brFollows(brPage().acct, brPage().parsed, bankStatedOpening().minor, typeof BANK_HUB !== 'undefined' ? BANK_HUB.readId : '');
/** the press: the page is answered, the answer is kept, the twin check question is ticked, the page paints */
function bankRightAnswer() {
  brPage().openingOk = true;
  if (brPage().file) bkbSave(brKey(brPage().acct, brPage().file.hash), true);
  bankRightApply();
  bankPaint();
}
/** a statement just read: answered when this device kept the answer for this account and file */
function bankRightRestore() {
  brPage().openingOk = !!brPage().file && bkbLoad(brKey(brPage().acct, brPage().file.hash), false) === true;
}
/** tick the check's twin question once the page is answered (the controller reads the statement again; nothing left to tick = nothing done) */
function bankRightApply() {
  if (!brPage().openingOk && brFollowsPage()) brPage().openingOk = true;
  if (!brPage().openingOk || !brSheet() || !brSheet().ctl || !brSheet().ctl.confirmCheck) return;
  const check = typeof bkbCheck === 'function' ? bkbCheck() : null;
  brOpeningCodes(check && check.pending).forEach((code) => brSheet().ctl.confirmCheck(code));
}
if (typeof module !== 'undefined') module.exports = { brKey, brOpeningCodes, brApart, brFollowsFiles };
