/* app/cap-bank-brs.js — CB ACCOUNTS · BANK: the reconciliation statement's CSV, print and download, and its lists of unmatched lines. Split out of cap-bank.js, code moved verbatim.
 * OWNS      bankBrsCsv · bankBrsPrint · bankBrsDownload · bkbBrsList · bankStoreExceptions · bankStoreMissingWords (what the sign-off carries and says about the listed lines, MSC-030)
 * CALLED BY public/accounts.html (script tag right after cap-bank.js); cap-bank.js (bankBrsPaint) and the BRS tab's buttons call it at run time; its functions are global
 * FLOW      bankBrsPaint (cap-bank.js) → bkbBrsList per unmatched list · the tab's buttons → bankBrsDownload → bankBrsCsv · bankBrsPrint
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money
 */
'use strict';
/** the BRS as a CSV: its lines as the engine worked them, then each named reconciling item (amounts as plain decimals) */
function bankBrsCsv(worked) {
  const currencyCode = bkCur();
  const rows = [[tx('Bank reconciliation statement as at'), worked.asOf], [tx('Currency'), currencyCode || '']].concat(worked.rows.map((x) => [tx(bkbBrsWord(x.label)), bkMinorText(x.minor, currencyCode)]));
  BKB_BRS_ITEMS.forEach(([title, key]) =>
    (worked[key] || []).forEach((x) => rows.push([tx(title), x.date || '', x.name || '', x.ref || '', bkMinorText(x.amount_minor, currencyCode)]))
  );
  return rows.map((row) => row.map(bkCsvCell).join(',')).join('\r\n') + '\r\n';
}
/** Print: the browser's own print sheet, the statement card alone (a print stylesheet hides the rest); PDF is its "Save as PDF" */
function bankBrsPrint() {
  const body = document.body;
  body.classList.add('brs-printing');
  const done = () => {
    body.classList.remove('brs-printing');
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}
function bankBrsDownload() {
  if (BANK_PAGE.brs && BANK_PAGE.brs.ok) bkSaveCsv('bank-reconciliation-' + BANK_PAGE.acct + '-' + BANK_PAGE.brs.asOf + '.csv', bankBrsCsv(BANK_PAGE.brs));
}
/** one list of the reconciliation (cheques not presented, credits not in the books …): its title and a row per line; '' when the list is empty */
function bkbBrsList(title, list, testId) {
  if (!list.length) return '';
  const rows = list
    .map(
      (line) =>
        '<div class="pe-row"><span>' +
        bkbE(bkDate(line.date)) +
        ' · ' +
        bkbE(line.name || '') +
        (line.ref ? ' · ' + bkbE(line.ref) : '') +
        '</span><span class="mono">' +
        bkbE(bkbFig(line.amount_minor, undefined)) +
        '</span></div>'
    )
    .join('');
  return '<div class="pe-sub">' + bkbE(tx(title)) + '</div><div class="pe-rows" data-testid="' + testId + '">' + rows + '</div>';
}
/** MSC-030: the listed items' net and the lines with no amount, exactly as the engine's brs() returned them ({ minor, missing }); an older engine (no exceptions_minor) gives the net the page always worked out, only when both its figures are numbers; otherwise minor is undefined = not known */
function bankStoreExceptions(worked) {
  if (worked.exceptions_minor !== undefined) return { minor: worked.exceptions_minor, missing: worked.exceptions_missing };
  const net = Number(worked.computed_bank_minor) - Number(worked.book_balance_minor);
  return { minor: Number.isFinite(net) ? net : undefined, missing: undefined };
}
/** MSC-030: the words why the sign-off is closed while listed lines have no amount (brs().exceptions_missing), '' when none; the lines are named, the figure is never worked as if they were 0 */
function bankStoreMissingWords() {
  const worked = bankStoreState.view && bankStoreState.view.brs, missing = (worked && worked.exceptions_missing) || [];
  return missing.length ? txf('{n} listed lines have no amount ({names}): give the amount first, then sign off', { n: missing.length, names: missing.map((item) => item.name || item.id || item.date).join(', ') }) : '';
}
