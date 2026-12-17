/**
 * e2e/pay-band-words.test.cjs - walk 14 Dec row 38 (P1-CLOSE-1217): the Receive/Pay band says "again" only when the same money was recorded before.
 * A first payment above what is open ('excess') asks to keep the extra as an advance, never "Receive A$20.00 again". Runs the REAL payBandPaint + payAdvanceQuestion.
 */
'use strict';
const vm = require('vm');
const assert = require('assert');
const { liftFns } = require('./lib/lift-fn.cjs');
const run = (kind, list) => {
  const band = { hidden: true, innerHTML: '' };
  const cx = vm.createContext({ PAY: { kind, amount: 2000 }, esc: (x) => String(x), tx: (x) => x, txf: (x, o) => x.replace(/\{(\w+)\}/g, (m, k) => o[k]), bkMoney: (n) => 'A$' + (n / 100).toFixed(2), bkMountAttribute: () => '', bkTapAttribute: () => '' });
  vm.runInContext(liftFns('public/app/cap-books.js', ['payAdvanceQuestion', 'payAckWords', 'payBandPaint']) + '\nthis.go = payBandPaint;', cx);
  cx.go(band, list);
  return band.innerHTML;
};
let n = 0;
const ok = (m) => console.log('  ok   ' + m) || n++;
const excess = run('customer', [{ code: 'excess', words: 'A$20.00 is more than the A$11.00 open - A$9.00 would be kept as an advance.' }]);
assert.ok(/Receive A\$20\.00 and keep the extra as an advance\?/.test(excess) && !/again/.test(excess), excess);
ok('an excess payment from a customer asks to keep the extra, with no "again"');
const supplier = run('supplier', [{ code: 'excess', words: 'More than owed.' }]);
assert.ok(/Pay A\$20\.00 and keep the extra as an advance\?/.test(supplier) && !/again/.test(supplier), supplier);
ok('the same for a supplier');
const repeat = run('supplier', [{ code: 'nothing_owed', words: 'Nothing is owed.' }]);
assert.ok(/Pay A\$20\.00 again as an advance\?/.test(repeat), repeat);
ok('nothing_owed (money already recorded) still says "again"');
console.log(n + ' passed');
