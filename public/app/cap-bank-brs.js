/* app/cap-bank-brs.js — CB ACCOUNTS · BANK: the reconciliation statement's CSV, print and download, and its lists of unmatched lines. Split out of cap-bank.js, code moved verbatim.
 * OWNS      bankBrsCsv · bankBrsPrint · bankBrsDownload · bkbBrsList · bankSoListed/EntryId/TimingItems/UnnamedWords/Carried/Ledger (what a sign-off names, BNK-new-4) · bankStoreListedItems (what the sign-off carries of the listed lines, MSC-030)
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
/** BNK-new-4: what a sign-off names. The statement's OWN two book-side lists (cheques not presented, deposits not credited) are the list: no amounts and no second sum, the server reads each entry's figures and refuses a list that does not come to exceptions_minor */
const bankSoListed = () => {
  const worked = (bankStoreState.view && bankStoreState.view.brs) || {};
  return (worked.issued_not_presented || []).concat(worked.deposited_not_credited || []);
};
/** the books entry behind a listed line: the ledger line the match read, by the line's own id; '' when it cannot be told */
const bankSoEntryId = (listed) => String((((bankStoreState.view && bankStoreState.view.ledger) || []).find((line) => line.id === listed.id) || {}).entry_id || '');
/** always sent, empty too: an entry holding two lines on the bank account is named once */
const bankSoTimingItems = () => [...new Set(bankSoListed().map(bankSoEntryId).filter(Boolean))].map((id) => ({ entry_id: id }));
/** why Sign off cannot go: a listed line the server cannot be told by name, '' when none */
const bankSoUnnamedWords = (count = bankSoListed().filter((listed) => !bankSoEntryId(listed)).length) => (count ? txf('{n} listed lines cannot be named to the server: open the Bank page again, then sign off', { n: count }) : ''); /* sum-ok: a count of listed items with no entry */
/** the open items of the last LIVE sign-off before this period (a sign-off taken back is not in `statements`): [{ entry_id, posting_date }]. None when the server has not kept a list */
async function bankSoCarried(acct, to) {
  let log;
  try {
    log = await api('booksBankLog', { query: { account: acct, marks_limit: 0 }, fresh: true });
  } catch (failure) {
    if (failure && failure.code === 'BOOKS_NOT_MIGRATED') return [];
    throw failure;
  }
  const last = ((log && log.statements) || []).filter((item) => String(item.period_to) < String(to)).sort((x, y) => String(y.period_to).localeCompare(String(x.period_to)) || Number(y.seq) - Number(x.seq))[0];
  return (last && last.timing_items) || [];
}
/** FIN-261: what was still on the way when this statement began, in minor units (payments out less deposits, the engine's own two book-side lists, dated before it); null when nothing is carried or a figure is missing */
function bankSoCarriedNet() {
  const worked = BANK_PAGE.brs, from = String(BANK_PAGE.from || '').slice(0, 10);
  if (!worked || !worked.ok || !from) return null;
  const before = (list) => (list || []).filter((item) => item.date && String(item.date).slice(0, 10) < from);
  const paid = before(worked.issued_not_presented), banked = before(worked.deposited_not_credited);
  if (!(paid.length || banked.length) || !paid.concat(banked).every((item) => Number.isSafeInteger(item.amount_minor))) return null;
  const total = (list) => list.reduce((sum, item) => sum + item.amount_minor, 0); /* sum-ok: carried amounts of one account, compared with the carried opening gap */
  return total(paid) - total(banked);
}
/** THE one test both askers use (the red bar and the statement check): the opening is apart from the books by exactly what is carried, to the minor unit */
const bankSoExplainsOpening = (apart) => bankSoCarriedNet() === apart;
/** what is left to explain when something is carried but not all of the difference, said by both askers; '' otherwise */
function bankSoRemainderWords() {
  const net = bankSoCarriedNet(), opening = bankStatedOpening().minor, books = bankBooksOpening();
  if (net === null || opening == null || books == null || Number(opening) - Number(books) === net) return '';
  return txf('Items carried from before come to {c}; {r} is not explained.', { c: bkbFig(net, undefined), r: bkbFig(Math.abs(Number(opening) - Number(books) - net), undefined) }); /* sum-ok: what two carried figures are apart */
}
/** the summary's own line for what is not at the bank yet, the engine's totals; a press shows the items */
function bankSoOnTheWayHtml() {
  const worked = BANK_PAGE.brs;
  if (!worked || !worked.ok || !worked.totals) return '';
  const from = String(BANK_PAGE.from || '').slice(0, 10);
  const line = (list, minor, testid, one, many) => {
    if (!list || !list.length) return '';
    const carried = list.filter((item) => item.date && String(item.date).slice(0, 10) < from).length; /* sum-ok: a count of items dated before the window */
    return '<details class="bkt-onway" data-testid="' + testid + '"><summary>' + bkbE(txn(one, many, list.length, {}) + ' · ' + bkbFig(minor, undefined) + (carried ? ' · ' + txf('{n} from before this statement', { n: carried }) : '')) + '</summary>' +
      list.map((item) => '<div class="pe-row"><span>' + bkbE([item.date ? bkDate(item.date) : '', item.name || '', item.ref || ''].filter(Boolean).join(' · ')) + '</span><span class="mono">' + bkbE(bkbFig(item.amount_minor, undefined)) + '</span></div>').join('') + '</details>';
  };
  return line(worked.issued_not_presented, worked.totals.issued_not_presented_minor, 'bank-onway-out', '{count} payment not yet at the bank', '{count} payments not yet at the bank') +
    line(worked.deposited_not_credited, worked.totals.deposited_not_credited_minor, 'bank-onway-in', '{count} deposit not yet at the bank', '{count} deposits not yet at the bank');
}
/** the books lines the statement is matched against: the window's, plus those carried entries (older than the window) until a bank line answers them. The as-at figures are worked from the whole read, before the older lines are left out */
async function bankSoLedger(acct, window, from, to) {
  const carried = await bankSoCarried(acct, to);
  const start = carried.reduce((day, item) => (String(item.posting_date) < day ? String(item.posting_date) : day), window.from); /* sum-ok: the earliest of some dates, no amount */
  const full = await CBPageMore.readAllPages((after, limit) => api('booksLedger', { params: { account: acct }, query: Object.assign({ from: start, to: window.to, limit }, after ? { after } : {}) })); /* REQ-1133: the match needs every line of the period, read page after page through `next` */
  const asat = bkbAsAt(full, from, to),
    ids = new Set(carried.map((item) => String(item.entry_id))),
    lines = (full && full.lines) || [],
    before = lines.filter((item) => String(item.date).slice(0, 10) < window.from);
  return Object.assign({}, full, { asat, lines: lines.filter((item) => !before.includes(item) || ids.has(String(item.entry_id))), opening_minor: before.length ? before[before.length - 1].running_minor : (full || {}).opening_minor });
}
/** one ledger reply as the engine's ledger lines */
function bankLedgerLines(reply) {
  return bksLiveLines(reply && reply.lines).map((item, index) => ({
    id: String(item.ref) + '#' + index,
    date: item.date,
    dr_minor: Number(item.dr_minor) || 0,
    cr_minor: Number(item.cr_minor) || 0,
    ref: (item.source && item.source.how_ref) || null,
    narration: item.what || '',
    entry_no: item.ref,
    chit_id: item.source_chit_id || null, entry_id: item.entry_id
  }));
}
/** MSC-030: the listed items' net and the lines with no amount, exactly as the engine's brs() returned them ({ minor, missing }); an older engine (no exceptions_minor) gives the net the page always worked out, only when both its figures are numbers; otherwise minor is undefined = not known */
function bankStoreListedItems(worked) {
  if (worked.exceptions_minor !== undefined) return { minor: worked.exceptions_minor, missing: worked.exceptions_missing };
  const net = Number(worked.computed_bank_minor) - Number(worked.book_balance_minor); /* sum-ok: an engine older than v1.149.0 gives no exceptions_minor; its own two balances are read the old way until the pin lands */
  return { minor: Number.isFinite(net) ? net : undefined, missing: undefined };
}
