/* app/bank-line-beside.js — the statement beside the line you are answering (bank flow v2, walk rows 31 and 32)
 * OWNS      blbHtml (pure: the lines as rows, the open line marked, each with its status in WORDS and an entry of the books told apart in words) · bankLineBesideHtml (the page's own rows from the controller)
 * CALLED BY cap-bank-opening.js bankLineScreenHtml; tests e2e/bank-finish-1217.test.cjs
 * FLOW      the controller's view ──▶ CBBankLines.rowsOfModel (the ONE row of a line, its standing) ──▶ one small row each: day, the bank's words, the amount, the status word ──▶ the open line is marked (aria-current), a line in the books is ticked.
 * ⭐ NOTHING IS COUNTED OR SUMMED: the amount is the line's own, the standing the controller's. An entry of the books that is not on the statement is said so in words, never told apart by an icon only.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      reads
 */
'use strict';
const BLB_DONE = { in: true, done: true, signed: true };
/** a day as the owner says it (3 Nov), the full ISO form only when it is not one */
function blbDay(iso) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return parts && typeof monthNames === 'function' ? Number(parts[3]) + ' ' + monthNames('short')[Number(parts[2]) - 1] : String(iso || '');
}
/** the rows of the beside list: [{ id, date, narration, amount_minor, out, status }] and the key of the open line, the words of a status, a money writer, an escaper → html */
function blbHtml(rows, openKey, words, money, esc) {
  const body = (rows || []).map((row) => {
    const here = row.id === openKey, books = row.status === 'books';
    return '<li class="blb-row' + (here ? ' here' : '') + (BLB_DONE[row.status] ? ' done' : '') + '" data-testid="bank-beside-' + esc(row.id) + '"' + (here ? ' aria-current="true"' : '') + '><span class="blb-day">' + esc(blbDay(row.date)) + '</span><span class="blb-what">' + esc(row.narration) + (books ? ' <i>' + esc(words('an entry in your books, not on the statement')) + '</i>' : '') + '</span><span class="mono blb-amt">' + esc((row.out ? '-' : '') + money(row.amount_minor)) + '</span><span class="blb-state">' + (BLB_DONE[row.status] ? '✓ ' : '') + esc(words(row.status)) + '</span></li>';
  }).join('');
  return '<aside class="blb" data-testid="bank-line-beside" aria-label="' + esc(words('The statement')) + '"><ol class="blb-list">' + body + '</ol></aside>';
}
/** the page's own: the controller's rows, the one status words (CBBankLines.STATUS), the page's money writer */
function bankLineBesideHtml() {
  if (typeof BKSH === 'undefined' || !BKSH.ctl || typeof CBBankLines === 'undefined') return '';
  const rows = CBBankLines.rowsOfModel(BKSH.ctl.view()), standing = bkbStandingByKey();
  rows.forEach((row) => { row.status = standing[row.id] || row.status; }); /* FIN-154: the page's own standing, as the list says it */
  const words = (code) => (CBBankLines.STATUS[code] ? tx(CBBankLines.STATUS[code]) : tx(code));
  return blbHtml(rows, BANK_PAGE.lineKey, words, (minor) => bkMoney(minor, bkCur()), bkbE);
}
if (typeof module !== 'undefined') module.exports = { blbHtml };
