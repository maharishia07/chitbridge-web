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
/* the ONE money helper the pay functions read (CBUiMoney, public/app/ui-money.js) loaded into the sandbox as the page has it */
function loadMoneyHelper(ctx) {
  ctx.window = ctx; ctx.ui = { words: (english) => english, escape: (text) => text, style() {} }; ctx.CBLocale = { number: () => '1' };
  ctx.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
  for (const file of ['ui-field.js', 'ui-money.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8'), ctx);
}
const box = { textContent: '', style: {} };
const ctx = { tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]), txn: (one, many, n, o) => String(n === 1 ? one : many).replace(/\{(\w+)\}/g, (m, k) => (k === 'count' ? n : o[k])),
  bkMoney: (m) => (m / 100).toFixed(2), document: { getElementById: (id) => (id === 'pay_left' ? box : null) }, PAY_FORM: { kind: 'customer', name: 'Asha', preview: { proposal: [], bills_currency: 'INR' } }, amount: 0, payMode: () => 'cash',
  bkMoneyRead: () => ctx.amount, payAllocs: () => ctx.list };
const kindSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'day-book-kind.js'), 'utf8'); /* FW-11: the word by side is the one helper; a customer is owed invoices */
vm.createContext(ctx);
loadMoneyHelper(ctx);
vm.runInContext(kindSrc.slice(kindSrc.indexOf('function docWordOfSide('), kindSrc.indexOf('\n}\n', kindSrc.indexOf('function docWordOfSide(')) + 3), ctx);
vm.runInContext(['payBillsCurrency', 'payAllocSums', 'payLeftOf', 'payAllocWords', 'payLeftSaid', 'payLeftNote', 'payLeftWithHeld', 'payLeftPaint', 'payRefusal'].map(part).join('\n'), ctx);
const alloc = (ref, amount, open) => ({ against_ref: ref, amount_minor: amount, open_minor: open, disputed: false });
const line = (list, amount) => { ctx.list = list; ctx.amount = amount; vm.runInContext('payLeftPaint()', ctx); return box.textContent; };

t('one reading: used 120.00 · 2 bills · 30.00 still open on the part-paid one', () => {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(vm.runInContext('payAllocSums', ctx)([alloc('B1', 10000, 10000), alloc('B2', 2000, 5000), alloc('B3', 0, 900)], 'INR'))), { used: 12000, n: 2, open: 3000 });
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
  assert.strictEqual(refuse([alloc('B1', 10000, 10000), alloc('B2', 5000, 5000)], 12000, 'INR'), 'More applied than paid');
  assert.strictEqual(refuse([alloc('B1', 10000, 10000), alloc('B2', 2000, 5000)], 12000, 'INR'), null);
  assert.strictEqual(refuse([alloc('B1', 10100, 10000)], 20000, 'INR'), null, "over a bill's open amount is the SERVER's verdict (confirmItems), never compared in the browser");
  assert.ok(!/open_minor/.test(part('payRefusal')), 'payRefusal does not read open_minor');
  assert.strictEqual(refuse([{ against_ref: 'D1', amount_minor: 10100, open_minor: 10000, disputed: true }], 20000, 'INR'), 'A disputed bill takes nothing');
  assert.strictEqual(refuse([alloc('B1', -1, 10000)], 20000, 'INR'), 'Type the amount');
});
t('CUR-1 D0: the bills\' own currency (bills_currency) is the only one read; none, or a fraction, is not comparable and never summed as the shop\'s', () => {
  const sums = vm.runInContext('payAllocSums', ctx), refuse = vm.runInContext('payRefusal', ctx), list = [alloc('B1', 10000, 10000), alloc('B2', 5000, 5000)];
  assert.deepStrictEqual(JSON.parse(JSON.stringify(sums(list, null))), { used: null, n: 2, open: 0 });
  assert.strictEqual(refuse(list, 12000, null), null); /* nothing to compare: the server decides */
  assert.strictEqual(sums([alloc('B1', 100.5, 10000)], 'INR').used, null);
  ctx.PAY_FORM.preview.bills_currency = null; assert.strictEqual(line(list, 15000), '', 'no currency: only the server words'); ctx.PAY_FORM.preview.bills_currency = 'INR';
  assert.strictEqual(line([], 15000), '150.00 is kept as an advance from Asha', 'no bills: the whole amount stays as an advance, no currency needed');
});
t('odd cents on two invoices: 33.33 + 66.67 against 100.01 leaves 0.01 as an advance, the same as the old plain sums', () => {
  assert.strictEqual(line([alloc('B1', 3333, 3333), alloc('B2', 6667, 6667)], 10001), '100.00 settles 2 invoices · 0.01 is kept as an advance from Asha');
});
t('the three functions share the one reading: no reduce over the list in payAllocWords, payLeftPaint or payRefusal', () => {
  for (const name of ['payAllocWords', 'payLeftPaint', 'payRefusal']) assert.ok(!/\.reduce\(/.test(part(name)), name + ' does not reduce the list itself');
});
/* SIT business run biz1451 scenario 2 (23 Dec): B1 100.00 + B2 50.00 open, the owner types 100.01 on B1 and clears B2; the server answers 409 "More than is owed" (excess).
 * The old payWriteFailed repainted the bills table from the proposal (B1 10000 + B2 1), so "Pay as advance" re-sent a split nobody typed. The band alone is repainted now. */
function fakePage() {
  const nodes = { pay_bills: { innerHTML: 'TYPED' }, pay_band: { hidden: true, innerHTML: '' }, alloc_0: { value: '100.01' }, alloc_1: { value: '' }, pay_why: { textContent: '' }, pay_chq: { hidden: true, style: {} } };
  const record = { disabled: false };
  const page = { mode: 'cash', paints: 0, nodes, record };
  const sb = { PAY_FORM: { kind: 'supplier', ack: ['stale'], done: false, preview: { proposal: [{ against_ref: 'B1', open_minor: 10000, apply_minor: 10000 }, { against_ref: 'B2', open_minor: 5000, apply_minor: 1 }], warnings: [] } },
    document: { getElementById: (id) => nodes[id] || null, querySelector: () => record }, payMode: () => page.mode, payLeftPaint() {}, payBandPaint: (band, list) => { band.innerHTML = list.map((w) => w.words).join(' '); },
    payBillsHtml: () => 'REPAINTED-FROM-PROPOSAL', bkMoneyMinor: (text) => Math.round(parseFloat(text) * 100), tx: (x) => x };
  vm.createContext(sb);
  vm.runInContext(['payOpenWarnings', 'payBillsHidden', 'payWarningsPaint', 'payPaint', 'payModePaint', 'payAllocs', 'payWriteFailed'].map(part).join('\n'), sb);
  return { sb, page };
}
t('409 excess keeps what the owner typed: the bills table is not repainted, the band shows the words, Pay as advance re-sends B1 10001 and nothing on B2', () => {
  const { sb, page } = fakePage();
  sb.payWriteFailed('x', { status: 409, data: { warnings: [{ code: 'excess', words: 'More than is owed by A$0.01.', over_minor: 1 }] } });
  assert.strictEqual(page.nodes.pay_bills.innerHTML, 'TYPED', 'the typed bills are not redrawn from the proposal');
  assert.deepStrictEqual(sb.payAllocs().map((x) => [x.against_ref, x.amount_minor]), [['B1', 10001], ['B2', 0]]);
  assert.ok(/More than is owed/.test(page.nodes.pay_band.innerHTML), 'the band holds the warning words');
  assert.deepStrictEqual(Array.from(sb.PAY_FORM.ack), []);
  assert.strictEqual(page.record.disabled, true, 'Record waits for the band');
});
t('a cash/bank switch keeps the typed bills; only the cheque switch (which hides the table) repaints it', () => {
  const { sb, page } = fakePage();
  sb.PAY_FORM.billsHidden = false;
  sb.payModePaint();
  assert.strictEqual(page.nodes.pay_bills.innerHTML, 'TYPED', 'cash to bank: nothing redrawn');
  page.mode = 'cheque'; sb.payModePaint();
  assert.strictEqual(page.nodes.pay_bills.innerHTML, '', 'cheque hides the table');
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
