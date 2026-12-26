'use strict';
// @type: unit
/**
 * bank-line-undo-row48.test.cjs - walk row 48 (14 Dec, fw1214-cafe): the per-line "↶ Undo" on an accepted bank line TAKES THE ENTRY BACK.
 *
 * OWNS      the proof that public/app/cap-bank-line-undo.js bankUndo (1) finds the live books entry an accepted line stands for in the loaded ledger, (2) asks first through the Day book's own Reverse
 *           question (enReverse: reason required, the one reversal the api also does for Undo this statement) and does nothing before the person answers, (3) after the reversal reads the books
 *           again and only then takes the accept back, saying what it did, (4) on the row's own figures ends with the shop's books at 0.00 and the day book holding the reversal, (5) a second
 *           press on the same line (entry already reversed) reverses nothing, (6) a line with no entry in the books only loses its accept.
 * HAND FIGURES  the walk's shop: line OPENING DEPOSIT OWNER A$5,000.00 (500000 minor), entry MJ/2026-27/000001; books 0.00 -> 5,000.00 on Add; Undo must give 0.00 and a reversal entry.
 *           FAILS WHEN bankUndo only clears the answer on the screen (the old code): enReverse is never called, the books stay 5,000.00.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-line-undo-row48.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let ran = 0;
const same = (actual, expected, why) => assert.strictEqual(JSON.stringify(actual), JSON.stringify(expected), why); /* the values come from another vm realm: compared as JSON */
const ok = (name) => console.log('ok  ' + name) || ran++;
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-line-undo.js'), 'utf8') + '\n;({ undo: bankUndo, entries: bankLineEntries, freed: bankEntryFreed })';

/** the shop's books as the api keeps them: one deposit, reversible once; the day book lists every entry */
/* FIN-239: what the ledger's row says about where the entry came from */
const says = (via) => ({ doc: null, files: [], bank_line: via && { via } });
const shop = { entries: [{ entry_id: 'u-1', ref: 'MJ/2026-27/000001', dr_minor: 500000, cr_minor: 0, evidence: says('posted') }] };
const booksMinor = () => shop.entries.filter((row) => !row.reversed_by && !row.reverses_entry_id).reduce((sum, row) => sum + row.dr_minor - row.cr_minor, 0);
const log = { order: [], asked: [], marks: [], reread: 0, toasts: [] };
let answer = null; /* what the person does at the question: a function that calls done, or null for "not yet" */
const BANK_PAGE = { rows: [], held: null, get ledgerRaw() { return this.held || (this.held = { lines: shop.entries.map((row) => Object.assign({}, row)) }); } }; /* the page holds the ledger it last read, until it reads again (as the real page does) */
const sandbox = {
  bankStoreState: { posted: [] }, /* FIN-239: the shared record does not name it (cut at 500, or not readable): the row does */
  BANK_PAGE, console, tx: (text) => text, txf: (text, bits) => text.replace(/\{(\w+)\}/g, (_, key) => bits[key]), bkSymbol: () => '', bkCur: () => 'AUD',
  toast: (text) => log.toasts.push(text),
  bkbStep: (action) => { log.marks.push(action); return true; }, bankExplain: () => log.order.push('explain'), bankBrs: () => log.order.push('brs'), bankPaint: () => log.order.push('paint'),
  bankLedger: async () => { log.reread++; BANK_PAGE.held = null; return []; }, peBad: () => undefined,
  enReverse: (id, no, fromSheet, done) => { log.asked.push([id, no]); answer = async () => { /* the api's reversal: a mirror entry, the original marked reversed */ const original = shop.entries.find((row) => row.entry_id === id); original.reversed_by = 'MJ/2026-27/000002'; shop.entries.push({ entry_id: 'u-2', ref: 'MJ/2026-27/000002', dr_minor: 0, cr_minor: 500000, reverses_entry_id: id }); await out.freed(id, { entry_no: 'MJ/2026-27/000002' }); }; } /* bankfix2-1224: the one reverse (cap-entry.js enReversed) tells the Bank page after EVERY reversal; the Undo hands it no callback of its own */
};
const out = vm.runInNewContext(src, sandbox);
const line = { key: 'k-open-deposit', status: 'accepted', books: [{ entry_no: 'MJ/2026-27/000001' }] };
BANK_PAGE.rows.push(line); /* the page's own row of that line: the freed function finds it by its entry */

(async () => {
  assert.strictEqual(booksMinor(), 500000, 'the walk: added, books 5,000.00');
  same(out.entries(line).map((row) => row.entry_id), ['u-1'], 'the entry the line stands for is found in the loaded ledger');
  ok('the accepted line is tied to its live entry (MJ/2026-27/000001)');

  out.undo(line);
  same(log.asked, [['u-1', 'MJ/2026-27/000001']], 'Undo asks the Day book question for that entry');
  assert.strictEqual(log.marks.length, 0, 'before the person answers nothing is taken back');
  assert.strictEqual(booksMinor(), 500000, 'and the books are unchanged');
  ok('Undo asks first (the reason question) and changes nothing until it is answered');

  await answer();
  assert.strictEqual(log.reread, 1, 'the books are read again after the reversal');
  same(log.order.slice(-3), ['explain', 'brs', 'paint'], 'row 23: the three figures (the engine\'s brs) are worked again from the new read BEFORE the page paints, never the old books figure');
  same(log.marks, [{ act: 'undo', key: 'k-open-deposit' }], 'then the accept is taken back');
  assert.ok(log.toasts.some((text) => /Undone: MJ\/2026-27\/000001 reversed by MJ\/2026-27\/000002/.test(text)), 'and it says what it did: ' + log.toasts.join(' | '));
  ok('after the reversal: books read again, the accept taken back, what was done said');

  assert.strictEqual(booksMinor(), 0, 'books 0.00 after Undo and a reload (hand figure: 5,000.00 - 5,000.00)');
  assert.ok(shop.entries.some((row) => row.reverses_entry_id === 'u-1' && row.cr_minor === 500000), 'the day book shows the reversal of 5,000.00');
  ok('row 48 figures: books 5,000.00 -> 0.00, the day book holds the reversal');

  log.asked.length = 0; log.marks.length = 0;
  out.undo(line);
  assert.strictEqual(log.asked.length, 0, 'a second press finds no live entry: nothing is reversed again');
  assert.strictEqual(booksMinor(), 0);
  ok('a second Undo on the same line reverses nothing (no double reversal)');

  log.asked.length = 0; log.marks.length = 0;
  out.undo({ key: 'k-answer-only', status: 'accepted', books: [] });
  assert.strictEqual(log.asked.length, 0);
  same(log.marks, [{ act: 'undo', key: 'k-answer-only' }], 'an accept with no entry in the books only loses the accept');
  ok('a line with no entry in the books only loses its accept');
  /* FIN-239: an entry the line did not make stays: only the match is taken back */
  shop.entries.push({ entry_id: 'u-9', ref: 'MJ/2026-27/000009', dr_minor: 0, cr_minor: 4200, evidence: says('accepted') }); /* 42.00 typed by a person, then matched */
  BANK_PAGE.held = null; log.asked.length = 0; log.marks.length = 0; log.toasts.length = 0;
  out.undo({ key: 'k-typed', status: 'accepted', books: [{ entry_no: 'MJ/2026-27/000009' }] });
  assert.strictEqual(log.asked.length, 0, 'no reversal is asked for an entry a person typed');
  same(log.marks, [{ act: 'undo', key: 'k-typed' }], 'only the accept is taken back');
  same(log.toasts, ['The entry stays. Only the match is taken back.'], 'and the words say so');
  assert.ok(!shop.entries.some((row) => row.reverses_entry_id === 'u-9'), 'the typed 42.00 stands');
  ok('a typed entry matched and accepted: Undo takes the match back, the entry stands');
  /* FIN-239: what each row says decides; where it says nothing the question is asked as before */
  const asks = (entry_id, ref, evidence, what) => {
    shop.entries.push({ entry_id, ref, dr_minor: 0, cr_minor: 100, evidence });
    BANK_PAGE.held = null; log.asked.length = 0; log.marks.length = 0;
    out.undo({ key: 'k-' + entry_id, status: 'accepted', books: [{ entry_no: ref }] });
    same([log.asked, log.marks], [[[entry_id, ref]], []], what);
  };
  sandbox.bankStoreState.posted = Array.from({ length: 500 }, (_, at) => ({ entry_no: 'BP/' + at }));
  asks('u-501', 'MJ/2026-27/000501', says('posted'), 'the 501st post is not in the record that was cut at 500: its row says posted, so it is asked about');
  ok('501 posted entries, the last not in the shared record: asks and reverses');
  asks('u-10', 'MJ/2026-27/000010', undefined, 'a row without evidence says nothing: the question, never "The entry stays"');
  ok('a row without evidence: asks, claims nothing');
  shop.entries.push({ entry_id: 'u-11', ref: 'MJ/2026-27/000011', dr_minor: 0, cr_minor: 100, evidence: says(null) });
  BANK_PAGE.held = null; log.asked.length = 0; log.marks.length = 0;
  out.undo({ key: 'k-nolink', status: 'accepted', books: [{ entry_no: 'MJ/2026-27/000011' }] });
  same([log.asked.length, log.marks.length], [0, 1], 'evidence with no bank line: a person\'s entry, it stays');
  ok('an entry with no bank link stays');
  console.log(ran + ' checks passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
