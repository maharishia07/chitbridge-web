'use strict';
// @type: unit
/**
 * bank-overdrawn-typed-1228.test.cjs - a statement without a closing balance can be told the account is overdrawn (28 Dec 2026).
 * OWNS      (1) the box has the two sides, and shows a held overdraft as the amount with "Overdrawn" chosen; (2) the press keeps the amount with a minus only when overdrawn; (3) a typed minus is not taken.
 * HAND FIGURES  150.00 overdrawn is kept as -150.00; in credit as 150.00.
 * CALLED BY node tests/bank-overdrawn-typed-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const boxes = {};
let drawn = 0;
globalThis.BANK_PAGE = { bal: '' };
globalThis.tx = (text) => text;
globalThis.bkbE = (text) => String(text);
globalThis.peAmt = (id, text) => '<input id="' + id + '" value="' + text + '">';
globalThis.peVal = (id) => String(boxes[id] || '').trim();
globalThis.bankBrs = () => {};
globalThis.bankPaint = () => { drawn += 1; };
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-bal-typed.js'), 'utf8'), { filename: 'bank-bal-typed.js' });

let html = bankBalBox('bk_bal');
assert.ok(html.includes('>In credit</option>') && html.includes('>Overdrawn</option>') && html.includes('value="credit" selected'));
Object.assign(boxes, { bk_bal: '150.00', bk_bal_side: 'overdrawn' });
bankBalShow('bk_bal');
assert.strictEqual(BANK_PAGE.bal, '-150.00');
html = bankBalBox('bk_bal');
assert.ok(html.includes('value="150.00"') && html.includes('value="overdrawn" selected'), 'a held overdraft shows as the amount and its side, no minus in the box');
console.log('ok  overdrawn is chosen, kept with its minus, shown without one');

Object.assign(boxes, { bk_bal_side: 'credit' });
bankBalShow('bk_bal');
assert.strictEqual(BANK_PAGE.bal, '150.00');
boxes.bk_bal = '-20';
const before = drawn;
bankBalShow('bk_bal');
assert.ok(BANK_PAGE.bal === '150.00' && drawn === before, 'a typed minus is left to the box: nothing is taken');
console.log('ok  in credit is kept as typed; a typed minus is not taken');
