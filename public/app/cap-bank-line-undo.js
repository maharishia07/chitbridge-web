/* app/cap-bank-line-undo.js — the "↶ Undo" of one accepted Bank line: it TAKES THE ENTRY BACK (walk row 48, 14 Dec 2026)
 * OWNS      bankLineEntries (the live books entry an accepted line stands for) · bankUndo (the press) · bankUndoMark (the accept taken back on this device, what was done said)
 * CALLED BY cap-bank-rows.js (the row action Undo); test e2e/bank-line-undo-row48.test.cjs
 * FLOW      press ──▶ the entry found in the loaded ledger ──▶ the Day book's own Reverse question (reason required; POST /entries/:id/reverse, the reversal Undo this statement also uses) ──▶ books read again ──▶ the accept taken back + the words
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
}
/** the live books entries an accepted line stands for, found by the entry numbers the line carries in the loaded ledger: [{ entry_id, entry_no }] (never a reversed or a reversal entry) */
function bankLineEntries(line) {
  const numbers = new Set((line.books || []).map((item) => String(item.entry_no)));
  const seen = new Set();
  return (((BANK_PAGE.ledgerRaw || {}).lines) || [])
    .filter((row) => numbers.has(String(row.ref)) && row.entry_id && !row.reversed_by && !row.reverses_entry_id && !seen.has(row.entry_id) && seen.add(row.entry_id))
    .map((row) => ({ entry_id: row.entry_id, entry_no: row.ref }));
}
/** the Undo of an accepted line TAKES THE ENTRY BACK: the Day book's own Reverse question (reason required, the one reversal the api does for Undo this statement too), then the accept is taken back and the books are read again; a line with no entry in the books only loses its accept */
function bankUndo(line) {
  const entries = bankLineEntries(line);
  if (!entries.length) return bankUndoMark(line, tx('Accept taken back. Your notes stay.'));
  if (entries.length > 1 || typeof enReverse !== 'function') return void toast(tx('This line is in your books as more than one entry. Reverse each in the Day book.'));
  enReverse(entries[0].entry_id, entries[0].entry_no, false, async (reply) => {
    /* the accept is taken back FIRST (the notes stay: they live with the marks), then only the ledger is read again so the line sees its entry reversed; the notes and rules are not reloaded */
    bankUndoMark(line, txf('Undone: {no} reversed by {rev}. Your notes stay.', { no: entries[0].entry_no, rev: (reply && (reply.entry_no || reply.no)) || '' }));
    try {
      BANK_PAGE.ledger = await bankLedger();
      bankForgetUndone();
      if (typeof BKSH !== 'undefined' && BKSH.ctl) BKSH.ctl.answer('ledger_read', Date.now()); /* the Add controller reads the books again too: ONE owner of "is this line in the books" (row 23) */
      bankExplain();
      bankBrs(); /* row 23: the three figures are the books' read again (the engine's own brs), never the figure the page held before the undo */
      bankPaint();
    } catch (failure) {
      peBad('bk_out', failure, tx('Could not read the books again after the undo'));
    }
  });
}
/** the accept taken back on this device (the mark), the lines painted again, and what was done said */
function bankUndoMark(line, words) {
  if (!bkbStep({ act: 'undo', key: line.key })) return;
  bankExplain();
  bankPaint();
  toast(words);
}
