/* tests/acc-510-before-books-start-one-count.test.cjs — ACC-510 (10 Dec 2026): a line dated before the books start is in the opening balance, never "to go".
 * HAND-COMPUTED  the finding's data: an AU shop whose books start 10 Dec, a statement of 5 lines dated 3-7 Dec (in 1,100.00 · out 1,650.00 · out 22.00 · in 12.50 · in 330.00, net -229.50).
 *   Before the start: bankBeforeStart().count = 5, bkbCount('books') = 0, bkbCount('opening') = 5, the band says "Nothing to answer. These 5 lines are before your books start (10 Dec), so they belong in your opening balance." and never "to go" or "Unexplained".
 *   Books start 1 Dec: the same 5 lines are in the period: count 0, bkbCount('books') = 5, the band says "3 of 5 lines to answer." once two are in the books.
 * OWNS the one classification: bankBeforeStart (cap-bank-opening.js, the engine's before_books_start) read by bkbRowGroup (cap-bank.js) and the band (bank-band.js).   CARD 16-finance/bank-reconciliation */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').split('\r\n').join('\n');
const pick = (text, name) => { const at = text.indexOf('function ' + name + '('); assert.ok(at >= 0, name); return text.slice(at, text.indexOf('\n}\n', at) + 2); };
const opening = app('cap-bank-opening.js'), bank = app('cap-bank.js'), offer = app('bank-opening-offer.js');
const rowGroup = bank.slice(bank.indexOf('const bkbBeforeBooks = '), bank.indexOf('const bkbCount = '));
assert.ok(rowGroup.length > 40, 'bkbRowGroup found');
const lines = [['2026-12-03', 0, 110000], ['2026-12-04', 165000, 0], ['2026-12-05', 2200, 0], ['2026-12-06', 0, 1250], ['2026-12-07', 0, 33000]].map(([date, debit_minor, credit_minor]) => ({ date, debit_minor, credit_minor }));
function world(start, status) {
  const ctx = {
    BANK_PAGE: { parsed: { lines }, rows: lines.map((line, i) => ({ i, status: (status && status[i]) || 'bank-only' })) }, CBBankOpening: require('../public/app/bank-opening-offer.js'),
    booksStartOf: () => start, bkToday: () => '2026-12-10', bkDate: () => '10 Dec', bkbGroupOf: () => 'books',
    txn: (one, other, n, v) => (n === 1 ? one : other).replace('{count}', n).replace('{date}', v.date)
  };
  ctx.bankLineCounts = () => { const of = (key) => ctx.BANK_PAGE.rows.filter((item) => vm.runInContext('bkbRowGroup', ctx)(item) === key).length; return { toAdd: of('books') }; }; /* stand-in for cap-bank-rows.js bankLineCounts over the same classification */
  vm.createContext(ctx);
  vm.runInContext(pick(opening, 'bankBeforeStart') + pick(opening, 'bankBeforeStartWords') + rowGroup + 'const bkbCount = (key) => BANK_PAGE.rows.filter((item) => bkbRowGroup(item) === key).length;this.api = { bankBeforeStart, bankBeforeStartWords, bkbCount };', ctx);
  return ctx.api;
}
/* CBLabKit.figure: the band draws its tiles and the go row beneath them only through the one label kit (bank-band.js tilesHtml); a minimal stand-in carries the label and the value */
const root = { esc: (s) => String(s), tx: (s) => s, CBLabKit: { figure: (o) => '<div class="fig">' + o.label + ' ' + o.value + '</div>' } };
/* month words come from helpers.js monthNames (the one list; bank-band.js no longer carries its own) */
const monthNames = () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
vm.runInNewContext(app('bank-band.js'), { globalThis: root, window: root, monthNames });
const band = root.CBBankBand;
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
ok('books start after the lines: ONE classification, 5 before, 0 to go', () => {
  const w = world('2026-12-10');
  assert.strictEqual(w.bankBeforeStart().count, 5);
  assert.strictEqual(w.bkbCount('books'), 0);
  assert.strictEqual(w.bkbCount('opening'), 5);
  assert.strictEqual(w.bankBeforeStartWords(), 'Nothing to answer. These 5 lines are before your books start (10 Dec), so they belong in your opening balance.');
});
ok('books start before the lines: none are before, all 5 are to answer', () => {
  const w = world('2026-12-01');
  assert.strictEqual(w.bankBeforeStart().count, 0);
  assert.strictEqual(w.bkbCount('books'), 5);
  assert.strictEqual(w.bankBeforeStartWords(), '');
});
ok('the band: one sentence per state, never "to go", never "Unexplained" beside a Difference tile', () => {
  const base = { tid: 'bank-finish', compact: true, account: 'A', from: '2026-12-03', to: '2026-12-07', count: 5, currency: 'AUD', statement: '4,770.50', books: '0.00', difference: '4,770.50', unexplained: '5,000.00', nil: false, total: 5, inBooks: 0 };
  const before = band.html(Object.assign({}, base, { toGo: 0, beforeWords: world('2026-12-10').bankBeforeStartWords() }));
  assert.ok(/Nothing to answer\. These 5 lines are before your books start/.test(before));
  assert.ok(!/to go|Unexplained/.test(before));
  const period = band.html(Object.assign({}, base, { toGo: 3, inBooks: 2 }));
  assert.ok(/3 of 5 lines to answer\./.test(period));
  assert.ok(!/to go|Unexplained/.test(period));
});
ok('no second copy: the date test lives only in the engine; the offer and the adjuster ask CBBankOpening.beforeStart', () => {
  assert.ok(!/dayOf\(item\.date\) < start/.test(offer), 'bank-opening-offer.js has its own before-start date test');
  assert.ok(!/\.slice\(0, 10\) < day/.test(opening), 'cap-bank-opening.js has its own before-start date test');
  assert.ok(/CBBankOpening\.runningAt\(\{ lines: parsed\.lines/.test(opening), 'the adjuster asks the one running balance');
  assert.ok(/beforeStart\(facts\.lines, start\)/.test(offer), 'the one running balance asks the engine classification');
});
console.log('\n' + pass + ' passed');

/* ACC-510b · ACC-509b · FIN-26 (14 Dec 2026): the Bank statement screens' last P1 faults, proven in tests/bank-p1-web-1214.cases.cjs */
require('./bank-p1-web-1214.cases.cjs');
