/* bank-transfer-ask.test.cjs - "Same transfer, or another one?": the statement's account is said, and the person's answer is what is sent again.
 * HAND  one move of 2,500.00 from a bank line, refused with one entry standing: "same" sends same_entry, "another" sends another_than; left unanswered, the refusal stands.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert'), path = require('node:path');
const door = require(path.join(__dirname, '../public/app/cap-bank-transfer.js'));

const move = { kind: 'contra', client_ref: 'bank:abc-1', amount: 2500, from: '1500', to: '1510' };
const existing = [{ entry_id: 'e1', entry_no: 'CN/1', may_be_same: true }];

test('the account of the statement is said on a move from a bank line, and nowhere else', () => {
  assert.strictEqual(door.bktStated(move, () => '1510').line_account, '1510');
  assert.strictEqual(door.bktStated({ kind: 'expense', client_ref: 'bank:abc-2' }, () => '1510').line_account, undefined);
  assert.strictEqual(door.bktStated({ kind: 'contra', client_ref: 'typed-1' }, () => '1510').line_account, undefined);
});

test('the answer is what is sent again: never a bare yes', () => {
  assert.strictEqual(door.bktReply(move, 'same', existing).same_entry, 'e1');
  assert.deepStrictEqual(door.bktReply(move, 'another', existing).another_than, ['e1']);
});

test('the transfer step says from which account to which: money out leaves the statement\'s account, money in arrives in it', () => {
  const held = [global.tx, global.bkbE];
  global.tx = (words) => words;
  global.bkbE = (words) => String(words);
  const out = door.bktSides({ line: { debit_minor: 250000, credit_minor: 0 } }, { id: 'transfer' }, 'Everyday');
  const into = door.bktSides({ line: { debit_minor: 0, credit_minor: 250000 } }, { id: 'transfer' }, 'Savings');
  assert.deepStrictEqual([out.label, /From<\/span> Everyday/.test(out.fixed)], ['To', true]);
  assert.deepStrictEqual([into.label, /To<\/span> Savings/.test(into.fixed)], ['From', true]);
  assert.strictEqual(door.bktSides({ line: { debit_minor: 1 } }, { id: 'expense' }, 'Everyday'), null);
  [global.tx, global.bkbE] = held;
});

test('only this refusal is a question', () => {
  assert.deepStrictEqual(door.bktExisting({ status: 409, data: { code: 'BANK_TRANSFER_STANDS', existing } }), existing);
  assert.strictEqual(door.bktExisting({ status: 409, data: { code: 'EVENT_REF_REUSED' } }), null);
});
