/* hidden-figure.test.cjs - a hidden figure is not a zero: a money value the server answers as null is said as "hidden", a real 0 stays 0.
 * The functions are lifted from the page's own files and run with plain stand-ins for the page around them. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const source = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8').replace(/\r\n/g, '\n');
const lift = (text, name) => {
  const at = text.indexOf('\nfunction ' + name + '(');
  assert.ok(at >= 0, 'function ' + name + ' is in the file');
  return text.slice(at, text.indexOf('\n}\n', at) + 3);
};
const has = (text, name) => text.includes('\nfunction ' + name + '(');

const books = source('cap-books.js');
const pay = source('cap-finance-pay.js');
const stand = {
  tx: (words) => words,
  esc: (words) => String(words),
  bkMoney: (minor) => 'M' + (Number(minor || 0) / 100).toFixed(2),
  bkLgPartiesCheck: () => null,
  CBUiMoney: { wholeOp: (op, first, second) => first + second },
  PAYABLES_TAB: { cur: 'AUD', view: 'due', groups: null },
  txn: (one, many, count) => String(count)
};
const load = (text, names) => {
  const body = names.filter((name) => has(text, name)).map((name) => lift(text, name)).join('\n');
  return new Function(...Object.keys(stand), body + '\nreturn { ' + names.filter((name) => has(text, name)).join(', ') + ' };')(...Object.values(stand));
};
/* bkMoneyShown is what the change adds: without it the other functions are still run, so each case is red for its own reason */
const page = load(books, ['bkMoneyShown', 'bkDrCr', 'bkOwes', 'bkStmtAmountText', 'bkDvAddDrCr', 'bkLgFigs']);
stand.bkMoneyShown = page.bkMoneyShown;
stand.bkDrCr = page.bkDrCr;
const figures = load(books, ['bkLgFigs']);

test('a balance in Dr / Cr or in words: null is hidden, 0 stays 0 and settled', () => {
  assert.strictEqual(page.bkDrCr(null, 'AUD'), 'hidden');
  assert.strictEqual(page.bkDrCr(0, 'AUD'), 'M0.00');
  assert.strictEqual(page.bkOwes(null, 'AUD'), 'hidden');
  assert.strictEqual(page.bkOwes(0, 'AUD'), 'settled');
});
test('a line of a statement: null is hidden, 0 stays an empty side', () => {
  assert.strictEqual(page.bkStmtAmountText(null, 'AUD'), 'hidden');
  assert.strictEqual(page.bkStmtAmountText(0, 'AUD'), '');
});
test('a ledger whose opening and closing are hidden says so, not 0', () => {
  assert.strictEqual(figures.bkLgFigs({ opening_minor: null, closing_minor: null }, 'AUD').text, 'Balance hidden');
  assert.strictEqual(figures.bkLgFigs({ opening_minor: 0, closing_minor: 0 }, 'AUD').text, 'Balance M0.00');
});
test('a group with a hidden day has no sum; a day of real zeros adds as zero', () => {
  assert.strictEqual(page.bkDvAddDrCr({ dr: 5, cr: 5 }, { dr_minor: null, cr_minor: null }, 'AUD'), null);
  assert.deepStrictEqual(page.bkDvAddDrCr({ dr: 5, cr: 5 }, { dr_minor: 0, cr_minor: 0 }, 'AUD'), { dr: 5, cr: 5 });
});
test('the To pay cell and a group head: null is hidden, 0 stays 0', () => {
  const cells = load(pay, ['fpCellToPay', 'fpGroupFig']);
  assert.ok(cells.fpCellToPay({ payable: { total_minor: null } }).includes('>hidden<'));
  assert.ok(cells.fpCellToPay({ payable: { total_minor: 0 } }).includes('>M0.00<'));
  stand.PAYABLES_TAB.groups = { late: { count: 1, total_minor: null } };
  assert.strictEqual(cells.fpGroupFig([{ payable: { group: 'late' } }]), '1 · hidden');
});
