'use strict';
// @type: unit
/**
 * bank-window-marks-1228.test.cjs - the payments window keeps the marks the old group calendar had (28 Dec 2026).
 * OWNS      (1) the calendar is handed public holidays, each flagged day with its reasons and the days whose lines are all ticked, through its own options; (2) a row says its timing reason and that its day
 *           is a public holiday, a held reason is not said twice; (3) the note that State holidays are not marked.
 * CALLED BY node tests/bank-window-marks-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const load = (rel) => vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', rel), 'utf8'), { filename: rel });
const item = (key, day) => ({ key, ref: key, line: { date: day, debit_minor: 500, narration: 'x' } });
const items = [item('a', '2027-01-26'), item('b', '2027-01-27'), item('c', '2027-01-27')];
globalThis.window = { addEventListener() {} };
globalThis.txf = (text, params) => String(text).replace(/\{(\w+)\}/g, (all, name) => (params && params[name] != null ? params[name] : all));
globalThis.tx = (text) => text;
globalThis.bgbEsc = (text) => String(text);
globalThis.bgbPosting = () => false;
globalThis.bgbListDay = (day) => day;
globalThis.bgbAmount = String;
globalThis.bgbItem = (key) => items.filter((one) => one.key === key)[0];
globalThis.bulkEligible = () => true;
globalThis.BGW_HOLDS = ['dup', 'high'];
globalThis.groupBoardNow = () => ({ view: 'payee' });
globalThis.bgwGroup = () => ({ key: 'g', items });
globalThis.bgwFlags = () => ({ a: [{ code: 'late', days: 40, usual: 30 }], b: [{ code: 'dup' }], c: [{ code: 'dup' }] });
load('bank-group-calendar.js');
load('bank-window.js');
let state = 'NSW';
globalThis.bgcShop = () => ({ days: { '2027-01-26': { name: 'Australia Day' } } });
globalThis.bgcStateLists = () => ({});
globalThis.bgcState = () => state;
globalThis.bgcFirm = () => false;
const host = vm.runInThisContext('bwnHost')('Payee', 'Account');

host.shown(items.map((one) => ({ key: one.key, day: one.line.date })));
const marks = host.calendar();
assert.deepStrictEqual(marks.holidays, { '2027-01-26': 'Australia Day' });
assert.deepStrictEqual(marks.flags, { '2027-01-26': '40 days after the last; usually every 30', '2027-01-27': 'Possible duplicate: same day and amount' });
assert.deepStrictEqual(marks.selected, ['2027-01-26'], 'the held pair is not ticked, so their day is not all picked');
assert.strictEqual(marks.multi, true);
console.log('ok  the calendar gets the holidays, the flagged days and the fully picked days');

const row = (key, day) => vm.runInThisContext('bwnRowOf')({ key, day, minor: 500, line: { what: 'x' } }, '');
assert.ok(row('a', '2027-01-26').includes('data-testid="bank-window-flag">40 days after the last') && row('a', '2027-01-26').includes('data-testid="bank-window-holiday">Public holiday'));
assert.ok(row('b', '2027-01-27').includes('data-testid="bank-window-held">Please look: Possible duplicate') && !row('b', '2027-01-27').includes('bank-window-flag') && !row('b', '2027-01-27').includes('bank-window-holiday'));
console.log('ok  a row says its timing reason and its holiday; a holding reason once');

assert.strictEqual(host.note(), '');
state = '';
assert.ok(host.note().includes('State holidays are not marked: your state is not set.'));
console.log('ok  an unset state is said under the calendar');
