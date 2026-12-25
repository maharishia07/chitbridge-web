/**
 * tests/ops-walk-1202-bank-named-figures.test.cjs — walk 2 Dec W-20: the Bank summary cards and the reconciliation statement printed bare amounts
 * ("Statement 20,535.00") while the modal and the day book said A$. bkbFig(minor, code, true) keeps the currency from the ONE formatter (bkMoney);
 * bankFigures() and the reconciliation statement rows use it. The plain form stays for a table row under a headed currency.
 * Hand-computed: 2053500 minor AUD = A$20,535.00. MUTATION: the named flag dropped → bare again (red). Run: node tests/ops-walk-1202-bank-named-figures.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank.js'), 'utf8');
const fn = (s, head) => { const i = s.indexOf(head); assert.ok(i >= 0, head + ' not found'); let d = 0; const j = s.indexOf('{', i); for (let k = j; k < s.length; k++) { if (s[k] === '{') d++; if (s[k] === '}' && --d === 0) return s.slice(i, k + 1); } };
function world(code) {
  const ctx = vm.createContext({ bkCur: () => 'AUD', bkMoney: (m, c) => 'A$' + (m / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 }), tx: (s) => s, txn: (a) => a, CBBankBand: { differenceWords: () => '' }, bkbCount: () => 0, bankLineCounts: () => ({ open: 0, toAdd: 0, inBooks: 0 }), BANK_PAGE: { brs: { ok: true, bank_balance_minor: 2053500, book_balance_minor: 2053500, gap_minor: 0, difference_minor: 0 } } });
  vm.runInContext(fn(code, 'function bkbFig(') + '\n' + fn(code, 'function bankFigures('), ctx);
  return ctx;
}
let bad = 0; const ok = (n, f) => { try { f(); console.log('  ok  ', n); } catch (e) { bad++; console.log('  FAIL', n, e.message); } };
ok('bankFigures: the summary cards name the currency (A$20,535.00)', () => { const f = vm.runInContext('bankFigures()', world(src)); assert.strictEqual(f.statement, 'A$20,535.00'); assert.strictEqual(f.books, 'A$20,535.00'); });
/* W-20 (3 Dec 2026, 85d8430b2): bkbFig has NO bare mode any more; every bank figure names its currency, table rows included */
ok('bkbFig: no bare mode, a table row names the currency too', () => assert.strictEqual(vm.runInContext('bkbFig(2053500)', world(src)), 'A$20,535.00'));
ok('bkbFig with a code of its own: keeps A$', () => assert.strictEqual(vm.runInContext('bkbFig(2053500, "AUD")', world(src)), 'A$20,535.00'));
ok('MUTATION: bkbFig back to a bare figure → red', () => { const bare = src.replace('return bkMoney(minor, code || undefined);', "return bkMoney(minor, code || undefined).replace(/^[^0-9]+/, '');"); assert.notStrictEqual(bare, src); const f = vm.runInContext('bankFigures()', world(bare)); assert.strictEqual(f.statement, '20,535.00'); });
ok('the statement rows of the reconciliation call the named figure', () => assert.ok(/bkbFig\(Math\.abs\(line\.minor\), undefined\)/.test(src)));
console.log('5 checks, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
