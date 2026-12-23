/* app/bank-summary-figures.js — the three LABELLED figures at the top of a statement's summary page: Statement opens (when the file states it) · Statement closes · Your books say · Still to explain (bank-redesign-1218 step 4, DESIGN-REVIEW §4.4, mock 04)
 * OWNS      bankSummaryFiguresHtml (the three figures, the third in amber until it is nil)
 * CALLED BY cap-bank-opening.js bankSummaryHtml (replaces the one "A$12,000.00 → A$10,853.25" line that named neither figure)
 * FLOW      bankFigures() (cap-bank.js: the engine's own statement, books and unexplained figures, already worded in the money unit) ──▶ three labelled cells. NOTHING is computed here: every figure is read from the object bankFigures() returns.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      layout only (no figure is made here)
 */
'use strict';
/** one labelled cell: the small label, then the figure */
const bsfCell = (testid, label, figure, warn, code) => '<div class="bsf-cell' + (warn ? ' bsf-warn' : '') + '"' + (code ? ' data-cbsid="' + code + '"' : '') + ' data-testid="' + testid + '"><small>' + bkbE(tx(label)) + '</small><b>' + bkbE(figure) + '</b></div>';
/** what is still to explain (FW-03 c, the Fable walk 18 Dec): while statement lines are not yet in the books the engine's own GAP (statement less books) is still to explain, however the lines are listed; once all are in, the engine's unexplained remainder */
const bsfLeft = (figures) => (figures.toAdd > 0 ? figures.gap : figures.unexplained);
/** the three figures of the summary: what the statement closes at, what the books say, what is still to explain (amber until it is nil) */
function bankSummaryFiguresHtml(figures) {
  return '<div class="bsf' + (figures.opening ? ' bsf-4' : '') + '" data-testid="bank-summary-figures-row">' + (figures.opening ? bsfCell('bank-summary-opens', 'Statement opens', figures.opening, false, 'BKS014-N31') : '') + bsfCell('bank-summary-closes', 'Statement closes', figures.statement) + bsfCell('bank-summary-books', 'Your books say', figures.books) +
    bsfCell('bank-summary-explain', 'Still to explain', bsfLeft(figures), /[1-9]/.test(bsfLeft(figures))) + '</div>';
}
if (typeof module !== 'undefined') module.exports = { bankSummaryFiguresHtml };
