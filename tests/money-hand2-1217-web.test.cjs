/* tests/money-hand2-1217-web.test.cjs: the Cheques list's Amount sort (public/app/cap-books-cheques.js) orders through the money value type (CBMoney.compareMinor, the ledger's currency), not a bare minus. HAND CASE: 20.00 and 5.00 and a blank amount sort blank (0), 5.00, 20.00. CI / a booked box only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-cheques.js'), 'utf8');
const at = src.indexOf("cmp: function (first"), from = at + 5, cmpSrc = src.slice(from, src.indexOf("; }", from) + 3);
assert.ok(/CBMoney\.compareMinor\(first\.amount_minor, second\.amount_minor/.test(cmpSrc), 'the Amount sort reads CBMoney.compareMinor: ' + cmpSrc);
const ctx = { CBMoney: require('../public/engine/money.js'), bkCur: () => 'INR' };
vm.createContext(ctx);
const cmp = vm.runInContext('(' + cmpSrc + ')', ctx);
const sorted = [{ amount_minor: 2000 }, { amount_minor: 500 }, { amount_minor: null }].sort(cmp).map((row) => row.amount_minor);
assert.deepStrictEqual(sorted, [null, 500, 2000]);
ctx.bkCur = () => undefined;
assert.throws(() => cmp({ amount_minor: 1 }, { amount_minor: 2 }));
console.log('money-hand2-1217-web: 3 ok');
