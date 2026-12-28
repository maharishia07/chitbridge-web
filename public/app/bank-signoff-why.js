/* app/bank-signoff-why.js — why a month was not signed off, kept for the Months row (bank flow v2 control g, 17 Dec 2026)
 * OWNS      bswRemember (a refused sign-off: its words, when the api's code is BANK_SIGNOFF_SUSPENSE) · bswForget (the month signed) · bswWhy (the words for one account's month) · bswHtml (the small line under the Months row)
 * CALLED BY cap-bank-store.js (the sign-off press: onFail and outcome) and bank-hub-tabs.js bhtMonthRow; tests e2e/bank-finish-1217.test.cjs
 * FLOW      press Sign off ──▶ api 409 BANK_SIGNOFF_SUSPENSE (its own sentence: how many lines, how much, oldest day) ──▶ kept here by account and month ──▶ the Months row says it, in the api's words, until the month is signed.
 * ⭐ NOTHING IS COUNTED HERE: the sentence is the api's, word for word; the decision stays with the server.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      reads (words only)
 */
'use strict';
const BSW_WHY = {};
/** the key of one account's month */
const bswKey = (account, month) => String(account) + '|' + String(month).slice(0, 7);
/** keep the api's words when the refusal is the Suspense one; any other refusal is left to the press's own message */
function bswRemember(account, periodTo, failure) {
  if (!failure || failure.code !== 'BANK_SIGNOFF_SUSPENSE' || !periodTo) return false;
  BSW_WHY[bswKey(account, periodTo)] = String(failure.message || '');
  return true;
}
/** the month was signed: its refusal is gone */
function bswForget(account, periodTo) {
  delete BSW_WHY[bswKey(account, periodTo)];
}
/** the api's words for this account's month, '' when it was not refused for Suspense */
const bswWhy = (account, month) => BSW_WHY[bswKey(account, month)] || '';
/** the small line under a Months row, '' when there is nothing to say */
function bswHtml(account, month, esc) {
  const words = bswWhy(account, month);
  return words ? '<br><small class="bht-why" data-testid="bank-hub-month-why-' + esc(month) + '">' + esc(words) + '</small>' : '';
}
/** the Suspense refusal: remembered for the Months row, and painted where the press was made (any tab) as a persistent alert with the register code (FW6-09 b). True only when it has said it; every other failure, or a page without the place, is for the press to say */
function bswFailed(account, periodTo, failure) {
  if (!bswRemember(account, periodTo, failure)) return false;
  if (typeof bsuStale === 'function') bsuStale();
  const slot = typeof document !== 'undefined' && document.getElementById('bks_out');
  if (!slot) return false;
  slot.innerHTML = '<div class="bsw-err" role="alert" data-testid="bank-signoff-refused" data-cb-error-code="' + esc(failure.code) + '"><b>' + esc(tx('This month was not signed off.')) + '</b> ' + esc(String(failure.message || '')) + ' <button type="button" data-cbsid="BKS014-C01" class="bks-btn" data-testid="bank-signoff-see-parked" onclick="bsuOpen()">' + esc(tx('See what is parked')) + '</button></div>';
  return true;
}
if (typeof module !== 'undefined') module.exports = { bswRemember, bswForget, bswWhy, bswHtml, bswFailed };
