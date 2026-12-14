/* app/cap-bank-signoff.js — CB ACCOUNTS · BANK: what a sign-off carries so the server never has to trust a figure from the browser alone (BNK-new-4, P1), and the queue of marks it must wait for.
 * OWNS      bankSoListed (the BRS's own book-side lists: the figure and the sign-off's list are one list) · bankSoTimingItems · bankSoMakeSha · bankStoreSignNote (the sentences beside the button) · bankSoMissingIds · bankSoBodyPart · bankSoStuckWords · bankSoGate · bankSoSending/Sent/Settle (the mark queue) · bankSoRetry
 * CALLED BY cap-bank-store.js (the body, the gate, the button, the send queue); loaded by accounts.html after cap-bank-brs.js; its functions are global
 * FLOW      the engine explains the statement → its BRS lists the outstanding book lines → timing_items [{ entry_id }] (no amounts) · a mark → bankStoreSend → bankSoSending/Sent/Lost → Sign off waits for the queue, stays shut and offers Retry when a mark did not save
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money
 */
'use strict';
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
  const kinds = bankSoKinds(), many = count !== 1, mixed = Object.keys(kinds).filter((key) => kinds[key] > 0).length > 1;
  if (count && kinds.waiting === count) return txf(many ? '{n} lines wait for the owner to accept. Sign off once they are in your books. The "Not in your books" filter lists them.' : '{n} line waits for the owner to accept. Sign off once it is in your books. The "Not in your books" filter lists it.', { n: count });
  const base = txf(many ? '{n} lines are not in your books yet. Record them, or wait for the answer, before you sign off. The "Not in your books" filter lists them.' : '{n} line is not in your books yet. Record it, or wait for the answer, before you sign off. The "Not in your books" filter lists it.', { n: count });
  return mixed ? base + ' ' + bankSoKindWords(kinds) + '.' : base;
}
/** how many listed lines cannot be named to the server (an older api sent no entry id): the sign-off is not sent on a guess */
function bankSoMissingIds() {
  return bankSoListed().filter((listed) => !bankSoEntryId(listed)).length;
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
