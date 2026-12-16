/* tests/money-hand2-1217-web.test.cjs: the 17 Dec hand batch of the money standard (web). The allocation sums of the payment form, the books line Amount sort, the cheques Amount sort and the assets Cost / Written-down / Depreciation sorts go through the money value type (CBMoney addMinor / diffMinor / compareMinor, the ledger's currency, a blank cell reads 0 only because the call says so).
 * HAND CASE (INR): B1 100.00 open paid 100.00, B2 50.00 open paid 20.00 -> used 120.00, 2 bills, 30.00 still open (the same figures the bare + gave). A sort puts 5.00 before 20.00 before a blank cell reading 0 first.
 * CI / a booked box only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + String(e.message).split('\n')[0]); } };
const books = read('cap-books.js'), at = books.indexOf('function payAllocSums(');
const sumsSrc = books.slice(at, books.indexOf('\n}\n', at) + 3);
const ctx = { CBMoney: require('../public/engine/money.js'), bkCur: () => 'INR' };
vm.createContext(ctx); vm.runInContext(sumsSrc, ctx);
const sums = (list) => JSON.parse(JSON.stringify(vm.runInContext('payAllocSums(' + JSON.stringify(list) + ')', ctx)));
t('allocation sums: used 120.00, 2 bills, 30.00 still open', () => assert.deepStrictEqual(sums([{ amount_minor: 10000, open_minor: 10000 }, { amount_minor: 2000, open_minor: 5000 }, { amount_minor: 0, open_minor: 900 }]), { used: 12000, n: 2, open: 3000 }));
t('no ledger currency known: the sum REFUSES instead of adding as if it were rupees', () => { ctx.bkCur = () => undefined; assert.throws(() => sums([{ amount_minor: 100, open_minor: 100 }])); ctx.bkCur = () => 'INR'; });
const cmpOf = (file, key) => { const s = read(file), i = s.indexOf("key: '" + key + "'"); return s.slice(i, s.indexOf('}', s.indexOf('cmp:', i) + 12)); };
t('the four sorts read their amounts through CBMoney, not a bare minus', () => {
  assert.ok(/compareMinor\(a\.cost_minor, b\.cost_minor/.test(cmpOf('cap-period.js', 'cost')));
  assert.ok(/compareMinor\(a\.wdv_minor, b\.wdv_minor/.test(cmpOf('cap-period.js', 'wdv')));
  assert.ok(/compareMinor\(a\.accumulated_minor, b\.accumulated_minor/.test(cmpOf('cap-period.js', 'acc')));
  assert.ok(/compareMinor\(a\.amount_minor, b\.amount_minor/.test(cmpOf('cap-books-cheques.js', 'amount')));
  assert.ok(/diffMinor\(l\.dr_minor, l\.cr_minor/.test(cmpOf('cap-books.js', 'amount')));
});
t('compareMinor orders 5.00 < 20.00 < blank-as-zero sorted first', () => { const M = ctx.CBMoney, o = { blank: 'zero' }; const rows = [2000, 500, null].sort((a, b) => M.compareMinor(a, b, 'INR', o)); assert.deepStrictEqual(rows, [null, 500, 2000]); });
console.log(pass + ' ok, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
