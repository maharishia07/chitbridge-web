'use strict';
/* SRC-1: an entry posted from a bank statement line is sourced by that line: its chip names it ("Bank line 31 Oct"), never "No receipt" / "Attach receipt"; a manual entry with no bank line and no file stays No source.
   The server decides (evidence.bank_line, api lib/bank-source-ref); this only paints it. Run: node tests/ev-bank-line-chip.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const ev = fs.readFileSync(__dirname + '/../public/app/cap-evidence.js', 'utf8');
const win = { document: { addEventListener() {}, getElementById: () => null, head: { appendChild() {} }, createElement: () => ({ style: {}, setAttribute() {} }) }, tx: (s) => s, esc: (s) => String(s), CBLocale: { date: (d) => ({ '2026-10-31': '31 Oct' })[d] || d } };
vm.createContext(win);
vm.runInContext(ev, Object.assign(win, { window: win }));
const E = win.CBEvidence;
const bank = { entry_id: 'b', entry_no: 'MJ-1', doc_date: '2026-10-31', posting_date: '2026-10-31', evidence: { doc: null, count: 0, flag: null, bank_line: { fingerprint: 'a'.repeat(24), place: 3 } } };
const manual = { entry_id: 'm', entry_no: 'MJ-2', posting_date: '2026-10-31', evidence: { doc: null, count: 0, flag: null } };
assert.strictEqual(E.stateOf(bank.evidence).key, 'held', 'a bank line sources the entry');
assert.strictEqual(E.stateOf(manual.evidence).key, 'nodoc', 'a manual entry with no bank line and no file stays No source');
for (const may of [true, false]) {
  const chip = E.use({ attach: () => {}, mayAttach: () => may }).chip(bank);
  assert(/title="Bank line 31 Oct"/.test(chip) && !/No receipt|Attach receipt/.test(chip), 'chip names the line: ' + chip);
}
assert(/No receipt/.test(E.use({ raw() {} }).chip(manual)), 'a manual entry still reads No receipt');
assert.strictEqual(E.stateOf({ doc: { chit_id: 'c' }, count: 0, bank_line: { place: 1 } }).key, 'none', 'a document with no file stays No file');
console.log('ev-bank-line-chip: ok');
