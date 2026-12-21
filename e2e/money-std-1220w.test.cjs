'use strict';
// @type: unit
/**
 * money-std-1220w.test.cjs - the Books sums that left the screen-calculation count go through the money engine with the figure's own currency (money-std 1220w, web)
 *
 * OWNS      CBUiMoney.wholeOp / sumMinor (whole figures of ONE named currency added or subtracted through CBMoney; NO currency, a missing figure or a non-whole one is null, never thrown, never read as 0) ·
 *           that on whole single-currency figures the answer is the old plain sum (the Day-book group Dr/Cr, the dues group line, the ledger Amount sort key) ·
 *           that cap-books.js reads the three places through them with the answer's own currency (the source pins)
 * CALLED BY ci.yml (the unit checks): node e2e/money-std-1220w.test.cjs
 * CARD      14-accounting/README
 * UNIT      public/app/ui-money.js · public/app/cap-books.js
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
globalThis.window = globalThis;
globalThis.ui = { words: (english) => english, escape: (text) => text, style() {} };
globalThis.CBMoney = require(pub('engine/money.js'));
globalThis.CBLocale = { number: () => '1' };
vm.runInThisContext(fs.readFileSync(pub('app/ui-field.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(pub('app/ui-money.js'), 'utf8'));
const M = vm.runInThisContext('CBUiMoney');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const plain = [118000, 5, 0, -2500, 1234567];
assert.strictEqual(M.sumMinor(plain, 'AUD'), plain.reduce((a, b) => a + b, 0));
assert.strictEqual(M.sumMinor([], 'AUD'), 0);
ok('sumMinor: whole figures of one currency add up to the plain sum (and an empty list is 0)');
assert.strictEqual(M.sumMinor(plain, undefined), null);
assert.strictEqual(M.sumMinor(plain, ''), null);
ok('sumMinor: no currency is not comparable (CUR-1 D0), never the shop\'s');
for (const bad of [[1, 2.5], [1, null], [1, 'x'], [1, undefined], [1, '']]) assert.strictEqual(M.sumMinor(bad, 'AUD'), null, JSON.stringify(bad));
ok('sumMinor: a fraction, a missing or a text figure makes the sum null, never thrown');
assert.strictEqual(M.wholeOp('addWhole', 100, 25, 'AUD'), 125);
assert.strictEqual(M.wholeOp('diffWhole', 100, 25, 'AUD'), 75);
assert.strictEqual(M.wholeOp('diffWhole', 0, 2500, 'INR'), -2500);
assert.strictEqual(M.wholeOp('addWhole', '300', 5, 'OMR'), 305);
ok('wholeOp: add and difference of whole figures (the Amount sort key is dr - cr)');
assert.strictEqual(M.wholeOp('addWhole', 1, 2, null), null);
assert.strictEqual(M.wholeOp('addWhole', null, 2, 'AUD'), null);
assert.strictEqual(M.wholeOp('diffWhole', 1.5, 2, 'AUD'), null);
ok('wholeOp: no currency, a null or a fraction answers null (a null total never turns into 0 on the next day)');

/* the Day-book group Dr/Cr the way cap-books.js folds it: one null day makes the group null, whole days add up as before */
const fold = (days, currency) => days.reduce((total, one) => { const dr = total && M.wholeOp('addWhole', total.dr, one.dr_minor || 0, currency), cr = total && M.wholeOp('addWhole', total.cr, one.cr_minor || 0, currency); return dr == null || cr == null ? null : { dr, cr }; }, { dr: 0, cr: 0 });
assert.deepStrictEqual(fold([{ dr_minor: 100, cr_minor: 40 }, { dr_minor: 25 }, { cr_minor: 5 }], 'AUD'), { dr: 125, cr: 45 });
assert.strictEqual(fold([{ dr_minor: 100 }, { dr_minor: 2.5 }, { dr_minor: 7 }], 'AUD'), null);
assert.strictEqual(fold([{ dr_minor: 100 }], undefined), null);
ok('Day-book group Dr/Cr: whole days = the old sums; a fraction or no currency leaves no figure');

const src = fs.readFileSync(pub('app/cap-books.js'), 'utf8');
assert.ok(/bkDvGroupDrCr\(mode, key, currency\)/.test(src) && /function bkDvGroupDrCr\(mode, key, currency\)/.test(src) && !/total\.dr \+ Number/.test(src));
assert.ok(/CBUiMoney\.sumMinor\(rows\.map\(function \(item\) \{ return item\.balance_minor \|\| 0; \}\), currency\)/.test(src) && !/total \+ Number\(item\.balance_minor/.test(src));
assert.ok(/bkLgSorts\(currencyNow\)/.test(src) && /CBUiMoney\.wholeOp\('diffWhole', l\.dr_minor \|\| 0, l\.cr_minor \|\| 0, currencyOf\(\)\)/.test(src));
ok('cap-books.js reads the group Dr/Cr, the dues group line and the Amount sort through them, with the answer\'s own currency');
assert.ok(/function payAllocSums\(list, currency\)/.test(src) && /CBUiMoney\.sumMinor\(applied, currency\)/.test(src) && /preview\.bills_currency/.test(src) && /payRefusal\(payAllocs\(\), amount, payBillsCurrency\(\)\)/.test(src));
assert.ok(!/sums\.used \+= |amount - sums\.used/.test(src));
ok('the pay form\'s allocation sums, left-to-pay line and refusal read the preview\'s bills_currency through CBUiMoney (rows carry none; never the shop\'s bkCur)');
console.log(ran + ' ok');
