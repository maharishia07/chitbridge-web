/* app/cap-bank-line-undo.js — the "↶ Undo" of one accepted Bank line: it takes back the entry the line MADE (walk row 48, 14 Dec 2026); an entry only matched to the line stays (FIN-239)
 * OWNS      bankLineEntries (the live books entry a line stands for) · bankEntryMadeHere (was the entry made from a bank line) · bankMayUndo (is Undo offered) · bankUndo (the press) · bankEntryFreed (what follows EVERY reversal, wherever it was pressed) · bankUndoMark (the accept taken back on this device, what was done said)
 * CALLED BY cap-bank-rows.js (the row action Undo) · bank-guess-tabs.js (All lines: the same Undo) · cap-entry.js enReversed (the one reverse tells the Bank page); tests e2e/bank-line-undo-row48.test.cjs, e2e/bank-reverse-frees-line.test.cjs
 * FLOW      press (the row's Undo, or Reverse on the Day book) ──▶ the Day book's own Reverse question (reason required; POST /entries/:id/reverse, the reversal Undo this statement also uses) ──▶ enReversed ──▶ bankEntryFreed: the accept taken back + the words ──▶ books read again
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS015
 * OWNER     cb-finance
 * RISK      money (reverses an entry; the reversal and its words are the api's)
 */
'use strict';
/** FINDINGS row 23: true ONLY when the loaded ledger positively shows this entry reversed. Never "absent from the ledger": an entry posted into the next open month lies outside the statement window and must still count as posted (else it could be added twice) */
function bankEntryReversed(entryNo) {
  return !!entryNo && (((BANK_PAGE.ledgerRaw || {}).lines) || []).some((row) => String(row.ref) === String(entryNo) && !!row.reversed_by);
}
/** after an Undo: the Add flow forgets the refs whose entry the ledger now shows reversed (this session's own posts), so the line is no longer "added" there either */
function bankForgetUndone() {
  const local = (typeof bkshBook === 'function' && bkshBook().postedLocal) || {};
  Object.keys(local).filter((ref) => bankEntryReversed(local[ref])).forEach((ref) => {
    delete local[ref];
    if (typeof BKSH !== 'undefined' && BKSH.added) delete BKSH.added[ref];
  });
  if (typeof BKSH !== 'undefined' && BKSH.ctl && BKSH.ctl.unpost) BKSH.ctl.unpost(bankEntryReversed); /* the controller's own word that it posted the line goes too */
}
/** the live books entries an accepted line stands for, found by the entry numbers the line carries in the loaded ledger: [{ entry_id, entry_no }] (never a reversed or a reversal entry) */
function bankLineEntries(line) {
  const numbers = new Set((line.books || []).map((item) => String(item.entry_no)));
  const seen = new Set();
  return (((BANK_PAGE.ledgerRaw || {}).lines) || [])
    .filter((row) => numbers.has(String(row.ref)) && row.entry_id && !row.reversed_by && !row.reverses_entry_id && !seen.has(row.entry_id) && seen.add(row.entry_id))
    .map((row) => ({ entry_id: row.entry_id, entry_no: row.ref }));
}
/** the page's ledger row of one entry (as the books sent it), or null: the Bank page holds only the entries of the account and period on screen */
function bankLedgerRowOf(entryId) {
  return (((typeof BANK_PAGE !== 'undefined' && BANK_PAGE.ledgerRaw) || {}).lines || []).filter((row) => String(row.entry_id) === String(entryId))[0] || null;
}
/** an entry a line's Undo leaves to its own page, as "Undo this statement" leaves it (api lib/bank-statement-undo.js: a receipt or payment is undone in Collections / Payables, a bill raised from a line from the bill) */
function bankEntryHasOwnPage(entryId) {
  const row = bankLedgerRowOf(entryId) || {};
  return !!row.source_chit_id || /^payment_/.test(String(row.event_type || ''));
}
/** the one live entry a line stands for that Undo may take back, or null: a plain bank entry the Bank page added (or one it cannot tell about). A line matched to an entry made elsewhere (a receipt typed in Dues), a receipt or payment, and a bill raised from the line are not this Undo's */
function bankLineUndoEntry(line) {
  const entries = bankLineEntries(line);
  if (entries.length !== 1 || bankEntryHasOwnPage(entries[0].entry_id)) return null;
  return bankEntryMadeHere(entries[0].entry_no) === false ? null : entries[0];
}
/**
 * FIN-239: the ONE answer to "was this entry made from a bank line?": true · false · null (NOT KNOWN). The entry's own ledger row says it (evidence.bank_line.via: 'posted' or 'accepted'), and this session's own post counts before
 * the books are read again. The shared record of posts is NOT asked: it is cut at 500 and empty when it cannot be read. No row, or a row without evidence, says nothing either way.
 */
function bankEntryMadeHere(entryNo) {
  const own = Object.values((typeof bkshBook === 'function' && bkshBook().postedLocal) || {}).map(String);
  if (own.includes(String(entryNo))) return true;
  const row = (((typeof BANK_PAGE !== 'undefined' && BANK_PAGE.ledgerRaw) || {}).lines || []).filter((item) => String(item.ref) === String(entryNo))[0];
  if (!row || !row.evidence) return null;
  return !!row.evidence.bank_line && row.evidence.bank_line.via === 'posted';
}
/** A15: is Undo offered on this line? An accepted line (as before), and a line in the books by an entry the Bank page added, accepted or not (posted by an adviser, on another device, or before the accept mark was kept) */
const bankStatementLineOf = (row) => (row && row.raw) || row; /* a row of the shared list carries its statement line on `raw`: its own status is the list's standing and it has no books numbers, so asked of the list row the answer was always no */
function bankMayUndo(row) {
  const line = bankStatementLineOf(row);
  return line.status === 'accepted' || ((line.status === 'matched' || line.status === 'settled') && !!bankLineUndoEntry(line));
}
/** the Undo of a line TAKES THE ENTRY BACK: the Day book's own Reverse question (reason required, the one reversal the api does for Undo this statement too). What follows the reversal is bankEntryFreed, the same for a reversal pressed anywhere. A line with no entry in the books only loses its accept */
function bankUndo(row) {
  const line = bankStatementLineOf(row), entries = bankLineEntries(line);
  if (!entries.length) return bankUndoMatch(line, tx('Accept taken back. Your notes stay.'));
  if (entries.every((entry) => bankEntryMadeHere(entry.entry_no) === false)) return bankUndoMatch(line, tx('The entry stays. Only the match is taken back.')); /* FIN-239: nothing the line did not make is reversed */
  if (entries.length > 1 || typeof enReverse !== 'function') return void toast(tx('This line is in your books as more than one entry. Reverse each in the Day book.'));
  enReverse(entries[0].entry_id, entries[0].entry_no, false);
}
/** an Undo that reverses nothing: the mark is taken back, and the Add flow works the line again without the answer (FIN-195) */
function bankUndoMatch(line, words) {
  bankUndoMark(line, words);
  if (typeof BKSH !== 'undefined' && BKSH.ctl) BKSH.ctl.answer('ledger_read', Date.now());
}
/** every statement line on the page that stands for the live entry `entryId` (read BEFORE the ledger is read again: after it the entry shows reversed). Two lines can stand for one entry: each is freed */
function bankLinesOfEntry(entryId) {
  return (BANK_PAGE.rows || []).filter((row) => row.key && bankLineEntries(row).some((entry) => String(entry.entry_id) === String(entryId)));
}
/**
 * ⭐ THE ONE "AN ENTRY WAS REVERSED" OF THE BANK PAGE (P1 reverse-vs-bank-line, 24 Dec 2026). The one reverse (cap-entry.js enReversed) calls it after EVERY reversal, wherever it was pressed: the bank row's Undo,
 * the Day book, a ledger, a party statement. So a reversal frees its bank line by this function and no other: the accept is taken back (the notes stay), the ledger is read again, the Add flow forgets the line,
 * the three figures and Still to explain are the books' read again. An entry the page's ledger does not hold changes nothing here (no read); a Bank page never opened reads the books when it opens.
 */
async function bankEntryFreed(entryId, reply) {
  const held = bankLedgerRowOf(entryId);
  if (!held) return (BANK_PAGE.near || []).some((item) => String(item.entry_id) === String(entryId)) ? bankBooksReadAgain() : undefined; /* FIN-195: an entry just outside the period was reversed: read again, its line asks again */
  const words = txf('Undone: {no} reversed by {rev}. Your notes stay.', { no: held.ref || '', rev: bankReplyNo(reply) });
  /* the accept is taken back FIRST (the notes stay: they live with the marks), then only the ledger is read again so the line sees its entry reversed; the notes and rules are not reloaded */
  bankLinesOfEntry(entryId).filter((line) => line.status === 'accepted').forEach((line) => bankUndoMark(line, words));
  await bankBooksReadAgain();
}
/** the number of the reversal entry the api's reply names, '' when it names none */
const bankReplyNo = (reply) => (reply && (reply.entry_no || reply.no)) || '';
/** after a reversal: the ledger read again, and everything on the Bank page that reads it worked again from that read */
async function bankBooksReadAgain() {
  try {
    BANK_PAGE.ledger = await bankLedger();
    bankForgetUndone();
    if (typeof BKSH !== 'undefined' && BKSH.ctl) BKSH.ctl.answer('ledger_read', Date.now()); /* the Add controller reads the books again too: ONE owner of "is this line in the books" (row 23) */
    bankExplain();
    bankBrs(); /* row 23: the three figures are the books' read again (the engine's own brs), never the figure the page held before the undo */
    bankPaint();
    if (typeof bankStmtPaint === 'function') bankStmtPaint(); /* the account's own page (Needs you, All lines) reads the same controller: it follows too */
  } catch (failure) {
    peBad('bk_out', failure, tx('Could not read the books again after the undo'));
  }
}
/** the accept taken back on this device (the mark), the lines painted again, and what was done said */
function bankUndoMark(line, words) {
  if (!bkbStep({ act: 'undo', key: line.key })) return;
  bankExplain();
  bankPaint();
  toast(words);
}
