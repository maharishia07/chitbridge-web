/* tests/bas-row9-acc571.test.cjs - ACC-571: a BAS with PAYG withheld leaves row 9 out of the list, Copy, Print, CSV and JSON; the headline keeps the server's total.
 * HAND (cafe, Oct-Dec): GST 613.00 + PAYG withheld 1,000.00 = to pay 1,613.00; row 9 would say 613.00. No pay run (Harbour, 810.21): row 9 stays. Off: the answer as it came.
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { liftFns } = require('../e2e/lib/lift-fn.cjs');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8');
const money = (minor) => (minor / 100).toFixed(2);
/** the real painters over one switch setting (undefined: a page without the switch) */
const load = (switchOn) => {
  const sandbox = { tx: (words) => words, txf: (words, vars) => words.replace(/\{(\w+)\}/g, (_, key) => vars[key]), esc: String, bkDate: String, bkMinorText: money, bkPlainMinor: money, bkCsvCell: (cell) => String(cell == null ? '' : cell), window: {} };
  if (switchOn !== undefined) sandbox.bookForm = () => switchOn;
  vm.createContext(sandbox);
  vm.runInContext(read('cap-period-close.js'), sandbox);
  vm.runInContext(liftFns('public/app/cap-period.js', ['peReturnBlock']) + liftFns('public/app/cap-period-year.js', ['peReturnWhoHtml', 'peReturnSumRow', 'peReturnPrintRow', 'peReturnPrintTop', 'peReturnPrintHtml']), sandbox);
  Object.assign(sandbox, { peMoney: money, peTaxWord: () => 'GST', peReturnStage: () => ({ lodge: true, word: 'Prepared' }), peReturnBasisHtml: () => '' });
  return (code, answer) => vm.runInContext(code, Object.assign(sandbox, { answer }));
};
const box = (code, label, amount) => ({ code, label, amount_minor: amount });
const answer = (gst, payg, net, total) => ({ form: 'BAS', currency: 'AUD', period: { period: 'Q2', label: 'Oct-Dec 2026' }, payg_payable_minor: payg, payable_minor: gst, net_minor: net, total_payable_minor: total,
  boxes: [box('1A', 'GST on sales', 103600), box('W2', 'PAYG withheld', payg), box('9', 'Your payment or refund amount', Math.abs(net))] });
/** what each of the five readers of the kept answer shows */
const seen = (run, given) => {
  const drawn = run('peReturnShown(answer)', given);
  return {
    list: drawn.boxes.map((row) => row.code).join(),
    copy: run('peReturnBlock(answer)', drawn),
    print: run('peReturnPrintHtml(answer)', drawn),
    csv: run('peBasCsv(peBasFile(answer))', drawn),
    json: JSON.stringify(run('peBasFile(answer)', drawn)),
    total: run('peBasFile(answer)', drawn).total.amount
  };
};
const has9 = (shown) => [/(^|,)9(,|$)/.test(shown.list), /^9\t/m.test(shown.copy), /pr-print-box-9"/.test(shown.print), /^9,/m.test(shown.csv), /"code":"9"/.test(shown.json)];
const none = [false, false, false, false, false], all = [true, true, true, true, true];
const on = load(true);

const cafe = answer(61300, 100000, 61300, 161300);
const withPay = seen(on, cafe);
assert.deepStrictEqual(has9(withPay), none, 'a pay run: no row 9 anywhere');
assert.strictEqual(withPay.list, '1A,W2');
assert.strictEqual(withPay.total, '1613.00', 'the headline keeps the total');
assert.ok(/To pay\t1613\.00/.test(withPay.copy) && /1613\.00/.test(withPay.print), withPay.copy);
assert.strictEqual(cafe.boxes.length, 3, 'the answer as it came is not changed');

const harbour = seen(on, answer(81021, 0, 81021, 81021));
assert.deepStrictEqual(has9(harbour), all, 'no pay run: row 9 stays');
assert.strictEqual(harbour.total, '810.21');

assert.deepStrictEqual(has9(seen(on, answer(0, 0, -5000, 0))), all, 'a refund without PAYG keeps row 9');
assert.deepStrictEqual(has9(seen(on, answer(0, 100000, -5000, 100000))), none, 'a GST refund beside PAYG withheld: no row 9');

for (const off of [undefined, false]) {
  const given = answer(61300, 100000, 61300, 161300);
  assert.strictEqual(load(off)('peReturnShown(answer)', given), given, 'off: the very answer as it came');
}
assert.ok(read('cap-period.js').includes('PE_RET.r = returnAnswer = peReturnShown(returnAnswer);'), 'the one place the return is kept');
console.log('bas-row9-acc571: ok');
