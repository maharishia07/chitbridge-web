'use strict';
/**
 * tests/accfix-1121-payleft.test.cjs — F-20: a part payment says what it leaves open, not "settles 1 bill".
 * OWNS    the F-20 proof        CALLED BY npm test        CARD    books/pay
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-books.js'), 'utf8');
const cut = (name) => { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, name); return src.slice(at, src.indexOf('\n}\n', at) + 3); }; /* payAllocWords reads payAllocSums (MSC-019: the one reading of the list) */
/* the ONE money helper the pay functions read (CBUiMoney, public/app/ui-money.js) loaded into the sandbox as the page has it */
function loadMoneyHelper(ctx) {
  ctx.window = ctx; ctx.ui = { words: (english) => english, escape: (text) => text, style() {} }; ctx.CBLocale = { number: () => '1' };
  ctx.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
  for (const file of ['ui-field.js', 'ui-money.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8'), ctx);
}
const ctx = { bkMoney: (m) => 'A$' + (m / 100).toFixed(2), txn: (o, p, n, v) => (n === 1 ? o : p).replace(/\{(\w+)\}/g, (_, k) => (k === 'count' ? n : v[k])) };
const kindSrc = fs.readFileSync(path.join(__dirname, '..', 'public/app/day-book-kind.js'), 'utf8'); /* FW-11: the word by side is the one helper */
ctx.PAY_FORM = { kind: 'supplier' };
vm.createContext(ctx);
loadMoneyHelper(ctx); vm.runInContext(kindSrc.slice(kindSrc.indexOf('function docWordOfSide('), kindSrc.indexOf('\n}\n', kindSrc.indexOf('function docWordOfSide(')) + 3), ctx); vm.runInContext(cut('payAllocSums') + cut('payAllocWords'), ctx);
const w = (list) => vm.runInContext('payAllocWords(payAllocSums(' + JSON.stringify(list) + ', "AUD"))', ctx);
assert.strictEqual(w([{ amount_minor: 100000, open_minor: 3403050 }]), 'A$1000.00 part-pays 1 bill, A$33030.50 still open');
assert.strictEqual(w([{ amount_minor: 5000, open_minor: 5000 }]), 'A$50.00 settles 1 bill');
assert.strictEqual(w([{ amount_minor: 5000, open_minor: 5000 }, { amount_minor: 100, open_minor: 400 }]), 'A$51.00 part-pays 2 bills, A$3.00 still open');
console.log('accfix-1121-payleft: 3 ok');
