/* app/cap-bank-brs.js — CB ACCOUNTS · BANK: the reconciliation statement's CSV, print and download, its lists of unmatched lines, and what a sign-off carries (BNK-new-4, P1: the server never has to trust a figure from the browser alone, and the queue of marks it must wait for). The first part was split out of cap-bank.js, code moved verbatim.
 * OWNS      bankBrsCsv · bankBrsPrint · bankBrsDownload · bkbBrsList · bankStoreListedItems (what the sign-off carries of the listed lines, MSC-030) · bankStoreMissingWords · the sign-off's own: bankSoListed (the BRS's own book-side lists: the figure and the sign-off's list are one list) · bankSoTimingItems · bankSoMakeSha · bankStoreSignNote · bankSoKinds · bankSoNotInBooks · bankSoMissingIds · bankSoBodyPart · bankSoWhyShut · bankSoNotReadyWords · bankSoStuckWords · bankSoGate · bankSoSending/Sent/Lost (the BANKSO queue)
 * CALLED BY public/accounts.html (script tag right after cap-bank.js); cap-bank-store.js (the body, the gate, the button, the send queue); cap-bank.js (bankBrsPaint) and the BRS tab's buttons call it at run time; its functions are global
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
function bankStoreListedItems(worked) {
  if (worked.exceptions_minor !== undefined) return { minor: worked.exceptions_minor, missing: worked.exceptions_missing };
  const net = Number(worked.computed_bank_minor) - Number(worked.book_balance_minor); /* sum-ok: an engine older than v1.149.0 gives no exceptions_minor; its own two balances are read the old way until the pin lands */
  return { minor: Number.isFinite(net) ? net : undefined, missing: undefined };
}
/** MSC-030: the words why the sign-off is closed while listed lines have no amount (brs().exceptions_missing), '' when none; the lines are named, the figure is never worked as if they were 0 */
const bankStoreMissingWords = (missing = ((bankStoreState.view && bankStoreState.view.brs) || {}).exceptions_missing || []) => (missing.length ? txf('{n} listed lines have no amount ({names}): give the amount first, then sign off', { n: missing.length, names: missing.map((item) => item.name || item.id || item.date).join(', ') }) : '');
var BANKSO = { pending: 0, lost: [], sha: '' };
/** the outstanding book lines: the BRS's OWN two book-side lists (cheques not yet presented · deposits not yet credited), already cut to the statement's last day with their net — so the figure the page shows and the list the sign-off names are one list */
function bankSoListed() {
  const worked = bankStoreState.view && bankStoreState.view.brs;
  return worked && worked.ok ? (worked.issued_not_presented || []).concat(worked.deposited_not_credited || []) : [];
}
/** the entry id of a listed line: the ledger read's own live line at the position its id carries ("J3#0" → line 0), checked against the entry number the BRS names; '' when it cannot be told */
function bankSoEntryId(listed) {
  const lines = bksLiveLines(((typeof BANK_PAGE !== 'undefined' && BANK_PAGE.ledgerRaw) || {}).lines), line = lines[Number(String(listed.id).split('#')[1])];
  return line && line.entry_id && String(line.ref) === String(listed.entry_no) ? String(line.entry_id) : '';
}
/** the entries those lines belong to, once each (an entry can hold two lines on the bank account): [{ entry_id }], no amounts; the server reads each entry's own figures */
function bankSoTimingItems() {
  const seen = {};
  return bankSoListed().map(bankSoEntryId).filter((id) => id && !seen[id] && (seen[id] = true)).map((id) => ({ entry_id: id }));
}
/** lines on the page that are not in the books yet: Needs you + told (seen at the bank, no entry yet) + asked (waiting for an answer): the three the "Not in your books" filter lists, and the count the sign-off carries; counts.needs_you itself is untouched */
function bankSoNotInBooks() {
  const counts = (typeof BANK_PAGE !== 'undefined' && BANK_PAGE && BANK_PAGE.counts) || {};
  return (Number(counts.needs_you) || 0) + (Number(counts.told) || 0) + (Number(counts.asked) || 0);
}
/** the lines not in the books, by KIND, each counted once: needs you · told · asked · waiting (ACC-447b: a line whose Add an adviser proposed and the owner has not accepted; the row says waiting, and it leaves the kind the engine counted it in, so the total is bankSoNotInBooks) */
function bankSoKinds() {
  const counts = (typeof BANK_PAGE !== 'undefined' && BANK_PAGE && BANK_PAGE.counts) || {}, kinds = { needs: Number(counts.needs_you) || 0, told: Number(counts.told) || 0, asked: Number(counts.asked) || 0, waiting: 0 };
  const own = { 'bank-only': 'needs', check: 'needs', suggested: 'needs', told: 'told', asked: 'asked' };
  ((typeof BANK_PAGE !== 'undefined' && BANK_PAGE && BANK_PAGE.rows) || []).filter((row) => row.waiting === true && own[row.status] && kinds[own[row.status]] > 0).forEach((row) => { kinds[own[row.status]] -= 1; kinds.waiting += 1; });
  return kinds;
}
/** the kinds in words, each with its count: "2 need you, 1 told, 1 waits for the owner to accept"; '' when none */
function bankSoKindWords(kinds) {
  const part = (n, one, many) => (n ? txf(n === 1 ? one : many, { n }) : '');
  return [part(kinds.needs, '{n} needs you', '{n} need you'), part(kinds.told, '{n} told (seen at the bank, no entry yet)', '{n} told (seen at the bank, no entry yet)'), part(kinds.asked, '{n} asked (waiting for an answer)', '{n} asked (waiting for an answer)'), part(kinds.waiting, '{n} waits for the owner to accept', '{n} wait for the owner to accept')].filter(Boolean).join(', ');
}
/** the sentence for those lines: how many, the next step, and where they are listed; lines that only wait for the owner say that; a mix names each kind with its count */
function bankSoNotInBooksWords(count) {
  const kinds = bankSoKinds(), many = count !== 1, mixed = Object.keys(kinds).filter((key) => kinds[key] > 0).length > 1; /* sum-ok: counts the KINDS present (a shape of the sentence), not a figure */
  if (count && kinds.waiting === count) return txf(many ? '{n} lines wait for the owner to accept. Sign off once they are in your books. The "Not in your books" filter lists them.' : '{n} line waits for the owner to accept. Sign off once it is in your books. The "Not in your books" filter lists it.', { n: count });
  const base = txf(many ? '{n} lines are not in your books yet. Record them, or wait for the answer, before you sign off. The "Not in your books" filter lists them.' : '{n} line is not in your books yet. Record it, or wait for the answer, before you sign off. The "Not in your books" filter lists it.', { n: count });
  return mixed ? base + ' ' + bankSoKindWords(kinds) + '.' : base;
}
/** how many listed lines cannot be named to the server (an older api sent no entry id): the sign-off is not sent on a guess */
function bankSoMissingIds() {
  return bankSoListed().filter((listed) => !bankSoEntryId(listed)).length; /* sum-ok: the listed lines the server cannot be told by name, a count of the page's own list */
}
/** the file's full sha256 (hex), made from the text the page holds; '' when this device cannot make one (no crypto) or holds no text */
async function bankSoMakeSha() {
  const text = typeof BANK_PAGE !== 'undefined' && BANK_PAGE.text;
  try {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text))));
    return text ? Array.from(bytes).map((byte) => byte.toString(16).padStart(2, '0')).join('') : '';
  } catch (failure) {
    bkQuiet('bank-sha256', failure); /* the person sees the sentence at Sign off: this device could not fingerprint the file */
    return '';
  }
}
/** the two fields a sign-off adds: the list, and the file's full sha256 (left out, never made up) */
function bankSoBodyPart() {
  return { timing_items: bankSoTimingItems(), file_sha256: BANKSO.sha || undefined };
}
/** a mark queue that did not save: the marks held for Retry */
const bankSoLost = () => BANKSO.lost.length > 0;
/** why Sign off cannot go yet, in words, for a cause that is not a lost mark (the entry ids the list needs): '' when nothing is in the way. The file's fingerprint is made at the press (bankSoGate) */
function bankSoWhyShut() {
  if (typeof bankStoreLinesUnread === 'function' && bankStoreLinesUnread()) return bankStoreUnreadWords(); /* lines never read: not known, never 0 (BNK-new-8, MSC-030) */
  const notIn = bankSoNotInBooks();
  if (notIn) return bankSoNotInBooksWords(notIn);
  const noAmount = typeof bankStoreMissingWords === 'function' ? bankStoreMissingWords() : ''; /* a listed line with no amount is not agreed, whatever the figures say (MSC-030) */
  if (noAmount) return noAmount;
  const missing = bankSoMissingIds();
  return missing ? txf('{n} outstanding lines carry no entry reference, so the sign-off cannot name them. Reload the page and read the statement again.', { n: missing }) : '';
}
/** the press before the page is ready: no worked statement, or the page is not in server mode (a failed send turns the mode to error: say the marks did not save, not that sign-off is not ready); '' when ready */
function bankSoNotReadyWords() {
  const view = bankStoreState.view;
  return !view.brs || !view.brs.ok || bankStoreState.mode !== 'server' ? (bankSoLost() ? bankSoStuckWords() : tx('Signing off starts after the next update')) : '';
}
/** the sentence for whatever stands in the way (a mark that did not save first), '' when nothing does */
function bankSoStuckWords() {
  return bankSoLost() ? tx('Some of your marks did not save, so this month cannot be signed off yet. Retry saving them.') : bankSoWhyShut();
}
/** the Sign off's gate: waits for the mark queue to empty (said once), then the sentence that keeps it shut, '' when it may go */
async function bankSoGate() {
  if (BANKSO.pending) {
    toast(tx('Saving your marks first…'));
    await bankStoreState.chain;
  }
  BANKSO.sha = await bankSoMakeSha(); /* the file's full fingerprint, made now from the text held; the short hash the marks use is its first 16 */
  const noFingerprint = typeof BANK_PAGE !== 'undefined' && BANK_PAGE.file && !BANKSO.sha ? tx('This statement file could not be fingerprinted on this device, so it cannot be signed off from here. Load the file again.') : '';
  return bankSoStuckWords() || noFingerprint;
}
/** the send queue's three moments (cap-bank-store.js bankStoreSend calls them): sending, sent, did not save */
function bankSoSending() {
  BANKSO.pending += 1;
}
/** a send that failed: a record not set up (503) keeps the marks on the device and blocks nothing; any other failure holds them for Retry */
function bankSoSettle(failure, actions) {
  if (bksNotSetUp(failure)) bankSoSent(actions);
  else bankSoFailed(actions);
}
function bankSoSent(actions) {
  BANKSO.pending = Math.max(0, BANKSO.pending - 1);
  const sent = (actions || []).map((action) => action.key + '|' + action.act);
  BANKSO.lost = BANKSO.lost.filter((action) => sent.indexOf(action.key + '|' + action.act) < 0);
}
function bankSoFailed(actions) {
  BANKSO.pending = Math.max(0, BANKSO.pending - 1);
  BANKSO.lost = BANKSO.lost.concat(actions || []);
}
/** Retry: the marks that did not save go again, in the order made (a mark the server already holds is a repeat of the same key, which the replay reads newest-wins) */
function bankSoRetry() {
  const again = BANKSO.lost.slice();
  BANKSO.lost = [];
  if (again.length) bankStoreSend(again);
  return bankStoreState.chain;
}
/** the line beside the button that counts the lines not in the books yet (none while a lost mark is the first thing to put right) */
function bankSoNotInNote() {
  const count = bankSoLost() ? 0 : bankSoNotInBooks();
  return count ? '<span class="pe-note" data-testid="bank-notin-why">' + bksE(bankSoNotInBooksWords(count)) + '</span>' : '';
}
/** the sentences beside the button: a mark that did not save, the lines not in the books yet, and the difference that keeps Sign off shut */
function bankStoreSignNote(notReady) {
  const lost = bankSoLost() ? '<span class="pe-note" data-testid="bank-marks-why">' + bksE(bankSoStuckWords()) + '</span>' : '',
    gap = bankStoreDifferenceWords() && !notReady && !(typeof bankOpeningFacts === 'function' && bankOpeningFacts()); /* W-50: the opening question above says the mismatch; not again here */
  return lost + bankSoNotInNote() + (gap ? '<span class="pe-note" data-testid="bank-signoff-why">' + bksE(bankStoreDifferenceWords()) + '</span>' : '');
}
/** the sign-off sheet's open lines, by the gate's own count; null = not known (lines not read on this page): not known is never zero */
const bankSoSheetOpen = () => (!(typeof bankStoreLinesUnread === 'function' && bankStoreLinesUnread()) ? bankSoNotInBooks() : null);
/** the sheet's sentence for `open` lines: told, asked and waiting lines are named with their count, never all called "need you" */
function bankSoSheetWords(open) {
  const kinds = bankSoKinds();
  return kinds.needs !== open ? txf('{n} statement lines are not explained or not in your books yet: {kinds}.', { n: open, kinds: bankSoKindWords(kinds) }) : txf('{n} statement lines still need you: they are not explained.', { n: open });
}
