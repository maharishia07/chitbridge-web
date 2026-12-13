'use strict';
// @type: unit
/**
 * tb-csv-money.test.cjs - the Trial balance CSV money cell reads the ONE minor-unit text helper (CBUiMoney.minorText), not its own minor / 10^d (screen-sums 13 Dec 2026, guard-browser-sum).
 * OWNS      old vs new over a grid (negatives, 0, 1, large, JPY 0dp, INR 2dp, OMR 3dp): equal for every whole minor figure; the two known differences are pinned (a fractional input is cut, -0 reads 0.00)
 * CALLED BY CI unit step; by hand with node on this file
 * CARD      14-accounting/books
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public', 'app');
let failures = 0;
const check = (ok, message) => { console.log((ok ? '  ok ' : '  FAIL ') + message); if (!ok) failures++; };
const DEC = { INR: 2, JPY: 0, OMR: 3, AUD: 2 };
const cx = vm.createContext({ console, CBMoney: { decimals: (code) => DEC[code] }, CBUiField: { marks: () => ({ mark: ',' }) }, BK: { cur: 'INR' } });
vm.runInContext(fs.readFileSync(path.join(PUB, 'ui-money.js'), 'utf8') + '\nthis.CBUiMoney = CBUiMoney;', cx);
const tb = fs.readFileSync(path.join(PUB, 'cap-books-tbline.js'), 'utf8');
const fn = tb.match(/function bkTbCsvMoney[\s\S]*?\n}\n/)[0];
check(!/toFixed|Math\.pow/.test(fn) && /CBUiMoney\.minorText/.test(fn), 'bkTbCsvMoney reads CBUiMoney.minorText and does no division of its own');
vm.runInContext('function bkDec(c){return CBUiMoney.decimals(c);}' + fn.replace('function bkTbCsvMoney', 'this.csv = function'), cx);
const old = (minor, currency) => (minor == null ? '' : (Number(minor) / Math.pow(10, DEC[currency])).toFixed(DEC[currency]));
let bad = 0, n = 0;
[0, 1, -1, 5, -5, 99, 100, 101, -101, 12345, -12345, 99999999, -99999999, 123456789012].forEach((m) => Object.keys(DEC).forEach((c) => { n++; if (cx.csv(m, c) !== old(m, c)) { bad++; console.log('  differs', m, c, cx.csv(m, c), old(m, c)); } }));
check(bad === 0, 'old and new agree on ' + n + ' whole minor figures (4 currencies)');
check(cx.csv(null, 'INR') === '', 'null is an empty cell');
check(cx.csv(12.5, 'INR') === '0.12', 'a fractional minor figure is cut (the server sends whole units)');
check(cx.csv(-0.4, 'INR') === '0.00', 'negative zero reads 0.00 (was -0.00)');
console.log(failures ? 'FAILED' : 'PASSED');
process.exit(failures ? 1 : 0);
