// A statement that opens exactly where the latest earlier kept statement of the account closed asks no question about the account.
// Seen 31 Dec 2026: a statement opening at 5.10, where the one of the same day closed, was asked "Is it the right bank account?" against the books of the day before.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-right.js'), 'utf8');
const box = vm.createContext({ module: { exports: {} } });
vm.runInContext(source, box);
const { brFollowsFiles } = box.module.exports;

const file = (id, from, to, closing, account) => ({ id, account_id: account || 'savings', period_from: from, period_to: to, closing_minor: closing });
const asked = (opening, extra) => Object.assign({ accountId: 'savings', from: '2026-12-31', to: '2026-12-31', opening, ownId: 'mine' }, extra);
const own = file('mine', '2026-12-31', '2026-12-31', 12460);

test('follows on the same day: nothing to ask', () => {
  const before = [file('a', '2026-12-29', '2026-12-30', 43500), file('b', '2026-12-31', '2026-12-31', 510)];
  assert.strictEqual(brFollowsFiles(before.concat(own), asked(510, { closing: 12460 })), true);
  assert.strictEqual(brFollowsFiles(before, asked(510, { closing: 12460, ownId: '' })), true); /* while the file is being added it is not kept yet */
});
test('follows on from the day before: nothing to ask', () => {
  assert.strictEqual(brFollowsFiles([file('a', '2026-12-29', '2026-12-30', 510), own], asked(510)), true);
});
test('a gap: the latest earlier statement closed elsewhere, even if an older one closed here', () => {
  assert.strictEqual(brFollowsFiles([file('old', '2026-12-01', '2026-12-24', 510), file('a', '2026-12-29', '2026-12-30', 43500), own], asked(510)), false);
});
test('the wrong account: its statements close elsewhere, and another account does not count', () => {
  assert.strictEqual(brFollowsFiles([file('a', '2026-12-29', '2026-12-30', 43500), file('other', '2026-12-30', '2026-12-30', 510, 'cheque'), own], asked(510)), false);
});
test('a statement never follows itself, and an unstated opening or closing says nothing', () => {
  assert.strictEqual(brFollowsFiles([own], asked(12460, { ownId: '', closing: 12460 })), false);
  assert.strictEqual(brFollowsFiles([file('a', '2026-12-30', '2026-12-30', null)], asked(510)), false);
  assert.strictEqual(brFollowsFiles([file('a', '2026-12-30', '2026-12-30', 510)], asked(null)), false);
});
