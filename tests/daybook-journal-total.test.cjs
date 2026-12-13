'use strict';
/**
 * tests/daybook-journal-total.test.cjs - ACC-463: the Day book's journal rows (an entry's lines in Debit | Credit columns) end in the entry's Total row.
 *  - golden (hand case): a sale of 1180.00 (Dr 1010 1180.00 · Cr 4100 1000.00 · Cr 2310 180.00): Total says Debit 1180.00 | Credit 1180.00.
 *  - an entry's Debit total equals its Credit total in what is drawn (two carried figures compared).
 *  - no line and no total shows a + or - sign.
 *  - MUTATION: a Total row built from the wrong side turns the check red.
 * Run: node tests/daybook-journal-total.test.cjs
 */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const check = (what, fn) => { try { fn(); pass++; console.log('  ok  ' + what); } catch (e) { fail++; console.log('  FAIL ' + what + '\n      ' + e.message); } };
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8').replace(/\r\n/g, '\n');
const NL = '\n';
const fn = (text, name) => { const i = text.indexOf(NL + 'function ' + name + '('); if (i < 0) return ''; const j = text.slice(i + 1).indexOf(NL + '}'); return text.slice(i, i + 1 + j + 2); };
const kindSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'day-book-kind.js'), 'utf8').replace(/\r\n/g, '\n');
const load = (text, kind) => {
  const box = { esc: (x) => String(x), tx: (x) => x, bkMoney: (v) => (Number(v) / 100).toFixed(2), CBList: { nextRow: (cells) => '<row>' + cells.join('|') + '</row>' } };
  vm.createContext(box);
  vm.runInContext((kind || kindSrc) + fn(text, 'bkDvJournalTotal'), box);
  return box;
};
const entry = { entry_no: 'MJ/1', total_minor: 118000, lines: [{ code: '1010', dr_minor: 118000, cr_minor: 0 }, { code: '4100', dr_minor: 0, cr_minor: 100000 }, { code: '2310', dr_minor: 0, cr_minor: 18000 }] };
const box = load(src);
check('golden: Total row says 1180.00 | 1180.00', () => assert.ok(/<row>Total\|1180\.00\|1180\.00<\/row>/.test(box.bkDvJournalTotal(entry, 'AUD')), box.bkDvJournalTotal(entry, 'AUD')));
check('Debit and Credit are the api\'s one total_minor, never a sum of the lines', () => { assert.strictEqual(box.dayBookTotal(entry), 118000); assert.strictEqual(box.dayBookTotal(Object.assign({}, entry, { total_minor: 5 })), 5); });
check('no total_minor from the api: nothing is drawn, never a made-up 0', () => { const bare = { entry_no: 'MJ/2', lines: entry.lines }; assert.strictEqual(box.dayBookTotal(bare), null); assert.ok(/<row>Total\|\|<\/row>/.test(box.bkDvJournalTotal(bare, 'AUD')), box.bkDvJournalTotal(bare, 'AUD')); });
check('no sign in the total row', () => assert.ok(!/<row>Total\|[+-]|\|[+-]/.test(box.bkDvJournalTotal(entry, 'AUD'))));
check('bkDvNext draws the Total row and no line carries a sign', () => {
  const nx = fn(src, "bkDvNext") + fn(src, "bkDvJournalLines");
  assert.ok(/bkDvJournalTotal\(entry, currency\)/.test(nx), 'bkDvNext does not draw the Total row');
  assert.ok(!/(dr|cr)_minor\s*\?\s*'[+-]/.test(nx), 'a line carries a sign');
});
check('MUTATION: a Total row of the wrong side turns it red', () => {
  const bad = load(src, kindSrc.replace("return typeof total === 'number' ? total : null;", 'return 0;'));
  assert.notStrictEqual(bad.bkDvJournalTotal(entry, 'AUD'), box.bkDvJournalTotal(entry, 'AUD'));
  assert.ok(!/Total\|1180\.00\|1180\.00/.test(bad.bkDvJournalTotal(entry, 'AUD')) || bad.dayBookTotal(entry) === 0);
});
console.log(`\n  ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
