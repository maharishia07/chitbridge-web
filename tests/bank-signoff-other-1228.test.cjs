'use strict';
// @type: unit
/**
 * bank-signoff-other-1228.test.cjs - a month is not signed off while ANOTHER of its statements has lines to answer (28 Dec 2026): the button and the press both ask; a refusal from the server stays readable.
 * OWNS      (1) an earlier or same-start statement open, or never counted, holds; a later one, both answered, one statement only and next month's do not; (2) the button is closed with visible words and the press that
 *           reads that statement, and a press that survives a repaint sends nothing; (3) a server refusal stays under the button with its code, until the next press.
 * CALLED BY node tests/bank-signoff-other-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const load = (rel) => vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', rel), 'utf8'), { filename: rel });
const account = { account_id: 'a1', code: '1500' };
const file = (id, from, to, open) => ({ id, account_id: 'a1', period_from: from, period_to: to, open_lines: open });
const said = [], sent = [];
let spec = null;
globalThis.txf = (text, params) => String(text).replace(/\{(\w+)\}/g, (all, name) => (params && params[name] != null ? params[name] : all));
globalThis.tx = (text) => text;
globalThis.txn = (one, many, count, params) => globalThis.txf(count === 1 ? one : many, Object.assign({ count }, params));
globalThis.bkDate = (iso) => iso;
globalThis.bkstE = globalThis.bksE = (text) => String(text);
globalThis.toast = (words) => said.push(words);
globalThis.BKST = { data: { files: [] } };
globalThis.BANK_HUB = { readId: 'late' };
globalThis.window = { addEventListener() {} };
globalThis.bkhAccountByCode = () => account;
globalThis.bflReadOther = () => {};
globalThis.CBBankWords = require('../public/app/bank-words.js');
globalThis.esc = (text) => String(text);
load('cap-bank-chart.js');
load('cap-open-line.js');
load('bank-hub-card.js');
load('bank-signoff-other.js');
load('cap-bank-store.js');
const state = vm.runInThisContext('bankStoreState');
state.view = { acct: '1500', stmtAcct: '1500', from: '2026-11-16', to: '2026-11-30', brs: { ok: true, difference_minor: 0 }, ledgerRaw: {}, parsed: null }; /* null until the page's own load fills it (cap-bank-store.js) */
state.mode = 'server';
const late = file('late', '2026-11-16', '2026-11-30', 0);
const held = (...others) => {
  BKST.data.files = [late, ...others];
  return vm.runInThisContext('bankOtherWords()');
};

assert.strictEqual(held(file('early', '2026-11-01', '2026-11-15', 3)), 'Another statement of this month has 3 lines to answer: 2026-11-01 to 2026-11-15.');
const shownWith = (from, to, other) => {
  Object.assign(state.view, { from, to });
  BKST.data.files = [file('late', from, to, 0), other];
  return vm.runInThisContext('bankOtherWords()');
};
assert.strictEqual(shownWith('2026-09-25', '2026-10-24', file('oct', '2026-10-25', '2026-11-24', 4)), '', 'a later statement does not hold the earlier one');
assert.ok(shownWith('2026-09-25', '2026-10-24', file('aug', '2026-08-25', '2026-09-24', 4)).includes('has 4 lines to answer: 2026-08-25 to 2026-09-24.'), 'an earlier one holds');
assert.ok(shownWith('2026-11-16', '2026-11-30', file('twin', '2026-11-16', '2026-11-30', 2)).includes('has 2 lines'), 'same dates, other lines');
Object.assign(state.view, { from: '2026-11-16', to: '2026-11-30' });
assert.ok(held(file('early', '2026-11-01', '2026-11-15', null)).includes('is not counted yet'), 'never counted is not zero');
assert.strictEqual(held(file('early', '2026-11-01', '2026-11-15', 0)), '');
assert.strictEqual(held(), '');
assert.strictEqual(held(file('next', '2026-12-01', '2026-12-31', 7)), '');
console.log('ok  only another statement of the same month with lines to answer holds');

/* the server's rule: an earlier month holds too (api bank-rec-signoff otherStatementsAnswered); a statement ending before a line can be booked does not */
assert.strictEqual(held(file('oct', '2026-10-01', '2026-10-31', 3)), 'An earlier statement has 3 lines to answer: 2026-10-01 to 2026-10-31.');
assert.strictEqual(held(file('aug', '2026-08-01', '2026-08-31', null)), 'An earlier statement is not counted yet: 2026-08-01 to 2026-08-31.');
BKST.data.books_start = '2026-11-01'; /* the list's own start is floored for a moved-in shop: it decides nothing here */
BKST.data.accounts = [{ account_id: 'a1', lines_count_from: '2026-09-01' }];
assert.strictEqual(held(file('aug', '2026-08-01', '2026-08-31', 2)), '', 'before a line can be booked');
assert.ok(held(file('sep', '2026-09-01', '2026-09-30', 2)).includes('has 2 lines'), 'the server\'s day, not books_start');
delete BKST.data.books_start;
delete BKST.data.accounts;
const view = state.view;
state.view = null; /* the Bank flow page draws the same line with no store state */
BKST.data.files = [file('early', '2026-11-01', '2026-11-15', 3)];
assert.strictEqual(vm.runInThisContext("bankSameMonth({ period_from: '2026-11-01', period_to: '2026-11-15' })"), true);
state.view = view;
console.log('ok  an earlier month holds as the server holds it, and no statement before the first day a line can be booked');

held(file('early', '2026-11-01', '2026-11-15', 3));
const disabled = vm.runInThisContext('bankStoreSignDisabled'), control = vm.runInThisContext('bankStoreSignControl');
assert.ok(disabled(false, '').includes('disabled') && disabled(false, '').includes('has 3 lines to answer'));
const drawn = control('', false);
assert.ok(drawn.includes('data-testid="bank-signoff-why-other"') && drawn.includes('data-testid="bank-signoff-other-read" data-file="early"'));
globalThis.bkbBound = () => true;
globalThis.api = () => sent.push('post');
globalThis.CBAction = { run: (button, fn, options) => { spec = options; return fn(); } };
const press = vm.runInThisContext('bankStoreSignOff');
press(null);
assert.strictEqual(sent.length, 0);
assert.ok(said.pop().includes('has 3 lines to answer'));
console.log('ok  the button is closed with the words and the press; a press sends nothing');

held(file('early', '2026-11-01', '2026-11-15', 0));
assert.strictEqual(disabled(false, ''), '');
globalThis.bswFailed = () => false;
globalThis.bankStoreBody = () => ({ account: '1500', period_to: '2026-11-30' });
globalThis.bankStoreAsk = () => ({});
press(null);
assert.strictEqual(sent.length, 1);
let under = '';
const button = { isConnected: true, getAttribute: () => null, parentNode: { querySelectorAll: () => [] }, insertAdjacentHTML: (where, html) => { under = html; } };
press(button);
spec.onFail('Could not sign off', { code: 'BANK_SIGNOFF_PAST_STATEMENT', message: 'The statement ends earlier.' });
assert.ok(under.includes('role="alert"') && under.includes('data-cb-error-code="BANK_SIGNOFF_PAST_STATEMENT"') && under.includes('The statement ends earlier.'));
assert.ok(control('', false).includes('The statement ends earlier.'), 'it stays after a repaint');
press(button);
assert.ok(!control('', false).includes('The statement ends earlier.'), 'gone at the next press');
console.log('ok  a refusal stays on the page with its code until the next press');
