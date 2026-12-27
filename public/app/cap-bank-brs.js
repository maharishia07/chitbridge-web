/* app/cap-bank-brs.js — CB ACCOUNTS · BANK: the reconciliation statement's CSV, print and download, and its lists of unmatched lines. Split out of cap-bank.js, code moved verbatim.
 * OWNS      bankBrsCsv · bankBrsPrint · bankBrsDownload · bkbBrsList · bankStoreListedItems (what the sign-off carries of the listed lines, MSC-030)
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
/** BNK-new-4: the sign-off names the books entries its net rests on, from the statement's OWN two book-side lists (cheques not presented, deposits not credited); no amounts and no second sum: the server reads each entry's figures and
 * refuses a list that does not come to exceptions_minor. `ledger` is the read those lists were matched against (entry_no -> entry_id). Nothing listed: the key is left out */
function bankStoreTimingPart(worked, ledger) {
  const ids = new Map(((ledger && ledger.lines) || []).map((line) => [String(line.ref), line.entry_id]));
  const listed = (worked.issued_not_presented || []).concat(worked.deposited_not_credited || []).map((line) => ids.get(String(line.entry_no))).filter(Boolean);
  return listed.length ? { timing_items: [...new Set(listed)].map((id) => ({ entry_id: id })) } : {};
}
/** MSC-030: the listed items' net and the lines with no amount, exactly as the engine's brs() returned them ({ minor, missing }); an older engine (no exceptions_minor) gives the net the page always worked out, only when both its figures are numbers; otherwise minor is undefined = not known */
function bankStoreListedItems(worked) {
  if (worked.exceptions_minor !== undefined) return { minor: worked.exceptions_minor, missing: worked.exceptions_missing };
  const net = Number(worked.computed_bank_minor) - Number(worked.book_balance_minor); /* sum-ok: an engine older than v1.149.0 gives no exceptions_minor; its own two balances are read the old way until the pin lands */
  return { minor: Number.isFinite(net) ? net : undefined, missing: undefined };
}
