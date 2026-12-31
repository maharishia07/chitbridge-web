'use strict';
// @type: unit
/**
 * bank-two-statements-1228.test.cjs - two statements in one month (28 Dec 2026): the answer step shows one; the other's open lines are said, with the press that reads it.
 * OWNS      (1) the other unsigned statement of the month with lines to answer (or never counted) is named, the shown one and a finished one are not; (2) the month is never said to be all in the books
 *           while another waits; (3) the press reads that statement and the page keeps to it instead of going back to the newest.
 * CALLED BY node tests/bank-two-statements-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const load = (rel) => vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', rel), 'utf8'), { filename: rel });
const account = { account_id: 'a1', code: '1500' };
const file = (id, from, to, open) => ({ id, account_id: 'a1', period_from: from, period_to: to, open_lines: open });
const read = [];
globalThis.txf = (text, params) => String(text).replace(/\{(\w+)\}/g, (all, name) => (params && params[name] != null ? params[name] : all));
globalThis.tx = (text) => text;
globalThis.txn = (one, many, count, params) => globalThis.txf(count === 1 ? one : many, Object.assign({ count }, params));
globalThis.bkDate = (iso) => iso;
globalThis.bkstE = (text) => String(text);
globalThis.bkQuiet = () => {};
globalThis.BKST = { data: { files: [file('late', '2026-11-16', '2026-11-30', 0), file('early', '2026-11-01', '2026-11-15', 3), file('done', '2026-11-01', '2026-11-30', 0), file('other-month', '2026-10-01', '2026-10-31', 5)] } };
globalThis.window = { addEventListener() {} };
globalThis.bkhAccountByCode = () => account;
globalThis.esc = globalThis.bksE = (text) => String(text);
load('cap-bank-chart.js');
load('cap-open-line.js');
load('bank-signoff-other.js');
load('bank-hub-card.js');
load('bank-hub-tabs.js');
load('bank-flow-views.js');
load('bank-flow-pick.js');
globalThis.bghReadFile = (one) => { read.push(one.id); return Promise.resolve(); };
const hub = bankHubNow();
Object.assign(hub, { acct: '1500', month: '2026-11', readId: 'late' });

assert.deepStrictEqual(bflOthers().map((one) => one.id), ['early']);
assert.ok(['1 other statement', 'this month, 3 lines to answer', '<span>2026-11-01 to 2026-11-15</span><span>3 lines</span>', 'data-testid="bank-flow-other-read" data-file="early"'].every((part) => bflOtherHtml().includes(part)));
console.log('ok  the other statement of the month is named with its lines and a press');

const facts = { total: 4, inBooks: 4, waiting: 0, opening: 0, start: '', apart: 0, left: 0, money: String };
assert.strictEqual(bflRest(facts).words, 'Every line of this month is in your books.');
assert.strictEqual(bflRest(Object.assign({ others: 1 }, facts)).words, 'No line of this statement is left to answer.');
console.log('ok  the month is not said to be finished while another statement waits');

bflReadOther({ getAttribute: () => 'early' });
assert.deepStrictEqual(read, ['early']);
globalThis.bwnFileOf = (files) => files[0];
assert.strictEqual(vm.runInThisContext('bhtNewestFile')(account).id, 'early', 'the page keeps to the statement asked for');
hub.month = '2026-10';
assert.strictEqual(vm.runInThisContext('bhtNewestFile')(account).id, 'late', 'another month: the usual choice');
console.log('ok  the press reads that statement and the page keeps to it');

BKST.data.files[1].open_lines = null;
Object.assign(hub, { month: '2026-11', readId: 'late' });
assert.ok(bflOtherHtml().includes('not counted yet'), 'never counted is not zero');
hub.readId = '';
assert.strictEqual(bflOtherHtml(), '', 'the page cannot tell which statement is shown: nothing is said');
console.log('ok  never counted is said; an unknown shown statement says nothing');
