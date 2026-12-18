/* tests/msc-019-pay-alloc-one-reading.test.cjs: MSC-019 (money standard, class B). The payment form's allocation list is read ONCE (payAllocSums → used · n · open);
 * the words (payAllocWords), the line under the table (payLeftPaint) and the refusal (payRefusal) all read that one result.
 * HAND CASE (INR): bill B1 has 100.00 open, bill B2 has 50.00 open. Pay 120.00 as 100.00 to B1 + 20.00 to B2 → used 120.00, 2 bills, B2 part-paid: 30.00 still open.
 * Pay 150.00 as 100.00 + 50.00 → settles 2 bills. Typed 100.00 + 50.00 against a 120.00 payment → "More applied than paid". A bill given more than it has open → refused.
 * CI / a booked box only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
function part(name) { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, 'found ' + name); return src.slice(at, src.indexOf('\n}\n', at) + 3); }
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + String(e.message).split('\n')[0]); } };
const box = { textContent: '', style: {} };
const ctx = { tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]), txn: (one, many, n, o) => String(n === 1 ? one : many).replace(/\{(\w+)\}/g, (m, k) => (k === 'count' ? n : o[k])),
  bkMoney: (m) => (m / 100).toFixed(2), document: { getElementById: (id) => (id === 'pay_left' ? box : null) }, PAY: { kind: 'customer', name: 'Asha', preview: { proposal: [] } }, amount: 0, payMode: () => 'cash',
  bkMoneyRead: () => ctx.amount, payAllocs: () => ctx.list };
const kindSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'day-book-kind.js'), 'utf8'); /* FW-11: the word by side is the one helper; a customer is owed invoices */
vm.createContext(ctx);
vm.runInContext(kindSrc.slice(kindSrc.indexOf('function docWordOfSide('), kindSrc.indexOf('\n}\n', kindSrc.indexOf('function docWordOfSide(')) + 3), ctx);
vm.runInContext(['payAllocSums', 'payAllocWords', 'payLeftPaint', 'payRefusal'].map(part).join('\n'), ctx);
const alloc = (ref, amount, open) => ({ against_ref: ref, amount_minor: amount, open_minor: open, disputed: false });
const line = (list, amount) => { ctx.list = list; ctx.amount = amount; vm.runInContext('payLeftPaint()', ctx); return box.textContent; };

t('one reading: used 120.00 · 2 bills · 30.00 still open on the part-paid one', () => {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(vm.runInContext('payAllocSums', ctx)([alloc('B1', 10000, 10000), alloc('B2', 2000, 5000), alloc('B3', 0, 900)]))), { used: 12000, n: 2, open: 3000 });
});
t('the line under the table says it: "120.00 part-pays 2 invoices, 30.00 still open"; 150.00 "settles 2 invoices"', () => {
  assert.strictEqual(line([alloc('B1', 10000, 10000), alloc('B2', 2000, 5000)], 12000), '120.00 part-pays 2 invoices, 30.00 still open');
  assert.strictEqual(line([alloc('B1', 10000, 10000), alloc('B2', 5000, 5000)], 15000), '150.00 settles 2 invoices');
});
t('the money left over is an advance, and too much is said: 150.00 paid, 120.00 applied → 30.00 kept as an advance', () => {
  assert.strictEqual(line([alloc('B1', 10000, 10000), alloc('B2', 2000, 5000)], 15000), '120.00 part-pays 2 invoices, 30.00 still open · 30.00 is kept as an advance from Asha');
});
t('the refusal reads the same sums: 150.00 applied against a 120.00 payment is refused; equal passes; a bill over its open amount is refused', () => {
  const refuse = vm.runInContext('payRefusal', ctx);
  assert.strictEqual(refuse([alloc('B1', 10000, 10000), alloc('B2', 5000, 5000)], 12000), 'More applied than paid');
  assert.strictEqual(refuse([alloc('B1', 10000, 10000), alloc('B2', 2000, 5000)], 12000), null);
  assert.strictEqual(refuse([alloc('B1', 10100, 10000)], 20000), 'More than that bill has open');
});
t('the three functions share the one reading: no reduce over the list in payAllocWords, payLeftPaint or payRefusal', () => {
  for (const name of ['payAllocWords', 'payLeftPaint', 'payRefusal']) assert.ok(!/\.reduce\(/.test(part(name)), name + ' does not reduce the list itself');
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
