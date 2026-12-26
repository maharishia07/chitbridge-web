'use strict';
// @type: unit
/**
 * bank-reverse-frees-line.test.cjs - ONE LOGIC (lane bankfix2-1224, 24 Dec 2026): a reversal frees its bank line through ONE function, wherever it was pressed, and Undo is offered where it should be (A15).
 *
 * OWNS      the proof that (1) the one reverse (public/app/cap-entry.js enReversed) tells the Bank page after EVERY reversal and the bank row's Undo hands it no second path (source-read: these are the two wires),
 *           (2) public/app/cap-bank-line-undo.js bankEntryFreed, called as the Day book calls it, takes the line's accept back, reads the ledger again, makes the Add flow forget the line and works the figures again,
 *           exactly as after the row's own Undo, (3) a reversal of an entry the Bank page does not hold reads nothing and changes nothing, (4) A15: Undo is offered on an accepted line AND on a line in the books
 *           nobody accepted when the Bank page added its entry (the demo5 case: 2 lines posted from bank refs, never accepted), never on a line matched to an entry made elsewhere, never on a receipt, payment or bill raised from a line (those keep their own page), never on a line with two entries; two lines on one entry are both freed.
 * HAND FIGURES  the demo5 statement: CARD PURCHASE TOOLS ALPHA A$33.00 = MJ/2026-27/000007, CARD PURCHASE TOOLS BRAVO A$55.00 = MJ/2026-27/000008, both posted from their bank lines; ALPHA was accepted, BRAVO never.
 *           Books before 88.00 out; ALPHA reversed from the Day book: 55.00 out, ALPHA's accept gone, BRAVO's row untouched and still offering Undo.
 *           FAILS WHEN the Day book reversal does not reach the Bank page (before this lane: the accept stayed, 1 where 0 is expected) or when Undo asks for an accept (before: BRAVO offered none).
 * CALLED BY ci.yml (the unit checks): node e2e/bank-reverse-frees-line.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let ran = 0;
const same = (actual, expected, why) => assert.strictEqual(JSON.stringify(actual), JSON.stringify(expected), why); /* the values come from another vm realm: compared as JSON */
const ok = (name) => console.log('ok  ' + name) || ran++;
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const src = app('cap-bank-line-undo.js') + '\n;({ undo: bankUndo, freed: bankEntryFreed, may: bankMayUndo })';

/** the shop's books as the api keeps them */
const shop = { entries: [
  { entry_id: 'u-7', ref: 'MJ/2026-27/000007', dr_minor: 0, cr_minor: 3300, evidence: { bank_line: { via: 'posted' } } },
  { entry_id: 'u-8', ref: 'MJ/2026-27/000008', dr_minor: 0, cr_minor: 5500, evidence: { bank_line: { via: 'posted' } } },
  { entry_id: 'u-3', ref: 'PY/2026-27/000003', dr_minor: 0, cr_minor: 44000, evidence: { doc: null } }, /* a supplier payment typed in Dues, matched to a statement line */
  { entry_id: 'u-4', evidence: { bank_line: { via: 'posted' } }, ref: 'RC/2026-27/000004', dr_minor: 22000, cr_minor: 0, event_type: 'payment_received' }, /* a receipt the Bank page posted from its line (POST /payments): posted from a line, undone in Collections */
  { entry_id: 'u-5', evidence: { bank_line: { via: 'posted' } }, ref: 'SJ/2026-27/000005', dr_minor: 9900, cr_minor: 0, event_type: 'sale', source_chit_id: 'c-5' }, /* a bill raised from a bank line: reversed from the bill */
  { entry_id: 'u-6', ref: 'MJ/2026-27/000006', dr_minor: 0, cr_minor: 7000 } /* ONE entry two statement lines stand for (a card settlement in two parts) */
] };
const outMinor = () => shop.entries.filter((row) => !row.reversed_by && !row.reverses_entry_id && /^u-[378]$/.test(row.entry_id)).reduce((sum, row) => sum + row.cr_minor - row.dr_minor, 0); /* the three money-out entries of the hand figures */
const reverseOnServer = (id, by) => { shop.entries.find((row) => row.entry_id === id).reversed_by = by; shop.entries.push({ entry_id: 'r-' + id, ref: by, dr_minor: shop.entries.find((row) => row.entry_id === id).cr_minor, cr_minor: 0, reverses_entry_id: id }); };
const log = { order: [], asked: [], marks: [], reread: 0, toasts: [], ctl: [] };
const alpha = { key: '2026-12-21|out|3300|', status: 'accepted', books: [{ entry_no: 'MJ/2026-27/000007' }] };
const bravo = { key: '2026-12-22|out|5500|', status: 'matched', books: [{ entry_no: 'MJ/2026-27/000008' }] };
const typed = { key: '2026-12-10|out|44000|', status: 'matched', books: [{ entry_no: 'PY/2026-27/000003' }] };
const receipt = { key: '2026-12-11|in|22000|', status: 'matched', books: [{ entry_no: 'RC/2026-27/000004' }] };
const billed = { key: '2026-12-12|in|9900|', status: 'matched', books: [{ entry_no: 'SJ/2026-27/000005' }] };
const partOne = { key: '2026-12-13|out|3000|', status: 'accepted', books: [{ entry_no: 'MJ/2026-27/000006' }] }, partTwo = { key: '2026-12-13|out|4000|', status: 'accepted', books: [{ entry_no: 'MJ/2026-27/000006' }] };
const BANK_PAGE = { rows: [alpha, bravo, typed, receipt, billed, partOne, partTwo], held: null, get ledgerRaw() { return this.held || (this.held = { lines: shop.entries.map((row) => Object.assign({}, row)) }); } };
const book = { postedLocal: { 'bank:aaa-1': 'MJ/2026-27/000007' } };
const sandbox = {
  BANK_PAGE, console, tx: (text) => text, txf: (text, bits) => text.replace(/\{(\w+)\}/g, (_, key) => bits[key]),
  bankStoreState: { posted: [{ ref: 'bank:aaa-1', entry_no: 'MJ/2026-27/000007' }, { ref: 'bank:bbb-1', entry_no: 'MJ/2026-27/000008' }, { ref: 'bank:ccc-1', entry_no: 'RC/2026-27/000004' }, { ref: 'bank:ddd-1', entry_no: 'SJ/2026-27/000005' }] }, bkshBook: () => book,
  BKSH: { added: { 'bank:aaa-1': true }, ctl: { answer: (what) => log.ctl.push(what) } },
  toast: (text) => log.toasts.push(text),
  bkbStep: (action) => { log.marks.push(action); return true; }, bankExplain: () => log.order.push('explain'), bankBrs: () => log.order.push('brs'), bankPaint: () => log.order.push('paint'), bankStmtPaint: () => log.order.push('hub'),
  bankLedger: async () => { log.reread++; BANK_PAGE.held = null; return []; }, peBad: () => undefined,
  enReverse: (id, no, fromSheet, done) => log.asked.push([id, no, typeof done])
};
const out = vm.runInNewContext(src, sandbox);

(async () => {
  /* 1 the two wires, read from the source: one reverse, one function after it */
  const entry = app('cap-entry.js'), reversed = entry.slice(entry.indexOf('function enReversed('), entry.indexOf('function enReverseSend('));
  assert.ok(/typeof bankEntryFreed === 'function'\) bankEntryFreed\(id, reply\)/.test(reversed), 'the one reverse tells the Bank page after every reversal (cap-entry.js enReversed)');
  const undo = app('cap-bank-line-undo.js'), press = undo.slice(undo.indexOf('function bankUndo('), undo.indexOf('function bankLinesOfEntry('));
  assert.ok(/enReverse\(entries\[0\]\.entry_id, entries\[0\]\.entry_no, false\);/.test(press) && !/bankLedger|bankForgetUndone|bkbStep/.test(press), 'the row\'s Undo asks the one reverse and does nothing after it itself: no second path');
  assert.ok(/when: \(r\) => bankMayUndo\(r\)/.test(app('cap-bank-rows.js')), 'the reconciliation row offers Undo by the one rule (bankMayUndo)');
  ok('one logic: the Day book Reverse and the bank row Undo end in the same function (bankEntryFreed)');

  /* 2 ALPHA reversed from the DAY BOOK: the Bank page hears of it as the one reverse tells it */
  assert.strictEqual(outMinor(), 52800, 'before: 33.00 + 55.00 + 440.00 out');
  assert.strictEqual(BANK_PAGE.ledgerRaw.lines.length, 6, 'the Bank page read the books BEFORE the reversal: its ledger still shows the entry live, as on a page left open');
  reverseOnServer('u-7', 'MJ/2026-27/000009');
  await out.freed('u-7', { entry_no: 'MJ/2026-27/000009' });
  same(log.marks, [{ act: 'undo', key: alpha.key }], 'ALPHA loses its accept (the notes stay: only the mark is taken back)');
  assert.strictEqual(log.reread, 1, 'the ledger is read again, once');
  same(log.ctl, ['ledger_read'], 'the Add flow projects again over the books just read');
  assert.ok(!('bank:aaa-1' in book.postedLocal) && !('bank:aaa-1' in sandbox.BKSH.added), 'the Add flow forgets the line this session posted: it is no longer "Already in your books"');
  same(log.order.slice(-4), ['explain', 'brs', 'paint', 'hub'], 'the figures (Still to explain) are worked again from the new read, then the lines and the account page paint');
  assert.ok(log.toasts.some((text) => /Undone: MJ\/2026-27\/000007 reversed by MJ\/2026-27\/000009/.test(text)), 'and it says what it did: ' + log.toasts.join(' | '));
  assert.strictEqual(outMinor(), 49500, 'hand figure: 528.00 - 33.00 = 495.00 out');
  ok('a Day book reversal frees its bank line: accept taken back, books read again, Add flow forgets it, figures worked again');

  /* 3 an entry the Bank page does not hold: nothing is read, nothing changes */
  Object.assign(log, { marks: [], reread: 0, ctl: [], order: [] });
  await out.freed('not-on-this-page', { entry_no: 'MJ/2026-27/000099' });
  same([log.marks.length, log.reread, log.ctl.length, log.order.length], [0, 0, 0, 0], 'a reversal elsewhere in the books costs the Bank page nothing');
  ok('a reversal of an entry the Bank page does not hold reads nothing');

  /* 4 A15: where Undo is offered */
  assert.strictEqual(out.may(bravo), true, 'BRAVO is in the books by an entry the Bank page added, never accepted: Undo is offered (demo5: it was not)');
  assert.strictEqual(out.may({ key: 'k', status: 'accepted', books: [] }), true, 'an accepted line offers Undo as before');
  assert.strictEqual(out.may(typed), false, 'a line matched to a payment typed in Dues is not the Bank page\'s to undo: Accept stays its action');
  assert.strictEqual(out.may({ key: 'k2', status: 'matched', books: [{ entry_no: 'MJ/2026-27/000008' }, { entry_no: 'PY/2026-27/000003' }] }), false, 'a line that is two entries is reversed in the Day book, one at a time');
  assert.strictEqual(out.may({ key: 'k3', status: 'bank-only', books: [] }), false, 'a line that waits has nothing to undo');
  assert.strictEqual(out.may(receipt), false, 'MONEY: a receipt the Bank page posted from its line is in the posted record, yet it is undone in Collections, as "Undo this statement" leaves it: no Undo here');
  assert.strictEqual(out.may(billed), false, 'MONEY: a bill raised from a bank line is reversed from the bill: no Undo here');
  assert.ok(/statements: \[\], posted: \[\], exceptions: \[\]/.test(app('cap-bank-store.js')), 'another account never inherits the posted record of the one before it (the reset clears it before the read)');
  ok('A15: Undo is offered on an accepted line and on a line the Bank page added, and nowhere else');

  /* 5 BRAVO's own Undo: the same reverse question, no callback of its own; the reversal then frees it by the same function, with no accept to take back */
  out.undo(bravo);
  same(log.asked, [['u-8', 'MJ/2026-27/000008', 'undefined']], 'Undo asks the one reverse for BRAVO\'s entry and hands it no callback');
  Object.assign(log, { marks: [], reread: 0, order: [] });
  reverseOnServer('u-8', 'MJ/2026-27/000010');
  await out.freed('u-8', { entry_no: 'MJ/2026-27/000010' });
  same([log.marks.length, log.reread], [0, 1], 'no accept existed, so none is taken back; the books are read again');
  assert.strictEqual(outMinor(), 44000, 'hand figure: only the 440.00 payment is left');
  ok('the row Undo of a never-accepted line: one question, then the same freed function');
  /* 6 two statement lines on ONE entry: its reversal takes back BOTH accepts, whichever line was pressed */
  Object.assign(log, { marks: [], reread: 0, order: [] });
  assert.ok(BANK_PAGE.ledgerRaw.lines.some((row) => row.entry_id === 'u-6' && !row.reversed_by), 'the page read the books before this reversal');
  reverseOnServer('u-6', 'MJ/2026-27/000011');
  await out.freed('u-6', { entry_no: 'MJ/2026-27/000011' });
  same(log.marks, [{ act: 'undo', key: partOne.key }, { act: 'undo', key: partTwo.key }], 'both lines lose their accept');
  assert.strictEqual(log.reread, 1, 'the books are read again once');
  ok('two lines on one entry: both are freed');
  console.log(ran + ' checks passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
