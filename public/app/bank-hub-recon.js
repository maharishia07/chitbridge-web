/* app/bank-hub-recon.js — "Download the reconciliation": the signed months of one bank account as a CSV, for the owner and the auditor (bank flow slice 2, 16 Dec 2026)
 * OWNS      bhrCsv (pure: sign-off rows → CSV text) · bankHubDownloadRecon (the press: the account's sign-offs the page already holds → the file)
 * CALLED BY bank-hub-tabs.js (the Months tab's button); test e2e/bank-hub-recon.test.cjs
 * FLOW      BANK_HOME.signed (GET /bank/log: the sign-off rows, already read for the hub) ──▶ one CSV row per sign-off, newest first ──▶ bkSaveCsv. Every figure is the api's own minor-unit value written through the ONE amount-to-text reader (bkMinorText); nothing is summed or compared.
 * LEFT OUT  the re-open reasons live in the log's marks, which the hub does not read (marks_limit 0); a later round adds them (one more column) from the same route
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (reads; the figures are carried as the api stored them)
 */
'use strict';
const BHR_HEADS = ['Period from', 'Period to', 'Statement closing', 'Books closing', 'Listed items', 'Difference', 'Currency', 'Signed by', 'Signed on'];
/** one sign-off row as its cells; an amount the row does not carry is an empty cell, never 0 */
function bhrCells(row, amountText) {
  const amount = (minor) => (minor === null || minor === undefined ? '' : amountText(minor, row.currency));
  return [String(row.period_from || '').slice(0, 10), String(row.period_to || '').slice(0, 10), amount(row.closing_bank_minor), amount(row.closing_books_minor), amount(row.exceptions_minor), amount(row.difference_minor), row.currency || '', row.by_name || '', row.at ? bankStoreDayOf(row.at) : ''];
}
/** the CSV text of sign-off rows, newest period first: a header line (words through `say`), then a line per sign-off; cells through the page's one CSV cell writer */
function bhrCsv(rows, amountText, say, cell) {
  const word = say || ((text) => text), quote = cell || String;
  const newest = (rows || []).slice().sort((a, b) => String(b.period_to).localeCompare(String(a.period_to)) || Number(b.seq) - Number(a.seq));
  return [BHR_HEADS.map((head) => quote(word(head))).join(',')].concat(newest.map((row) => bhrCells(row, amountText).map(quote).join(','))).join('\r\n');
}
/** the press: the open account's signed months as a file; nothing signed says so */
function bankHubDownloadRecon() {
  const account = bhtAccount(), rows = account ? BANK_HOME.signed[account.account_id] || [] : [];
  if (!rows.length) return peBad('bks_out', tx('Nothing is signed off for this account yet.'));
  bkSaveCsv(String(account.name || 'bank').replace(/[^A-Za-z0-9]+/g, '-') + '-reconciliation.csv', bhrCsv(rows, bkMinorText, tx, bkCsvCell));
}
if (typeof module !== 'undefined') module.exports = { bhrCsv, bhrCells, BHR_HEADS };
