/* bank-month-look-1225.test.cjs — one file over six months with lines waiting: no month of it says "Sign off", a month says its own lines, a month over and unsigned is red with a mark, and the clearing chart is left out only when all is 0.00.
 * OWNS      the proof of bank-hub-next.js bhnMonthLook · cap-bank-chart.js bkcNoteOf, bkcHeldOf, bkcNothingToDraw
 * CALLED BY ci.yml
 * FLOW      the real cap-bank-chart.js in a stand-in page
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (reads only)
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const NEXT = require('../public/app/bank-hub-next.js');
assert.deepStrictEqual(NEXT.bhnMonthLook('statement', true), { tone: 'due', mark: '○' });
assert.deepStrictEqual(NEXT.bhnMonthLook('statement', false), { tone: '', mark: '' }, 'the running month is neither red nor green');
assert.deepStrictEqual(NEXT.bhnMonthLook('signed', true), { tone: 'done', mark: '✓' });
assert.strictEqual(NEXT.bhnMonthLook('check', false).tone, 'due');
assert.strictEqual(NEXT.bhnMonthLook('none', true).tone, 'due');

const file = { id: 'f1', account_id: 'a1', period_from: '2026-07-02', period_to: '2026-12-18', open_lines: 92 };
const account = { account_id: 'a1', code: '1500' };
const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
function world(extra) {
  const ctx = Object.assign({
    console, window: { addEventListener() {} }, tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]),
    bhnKind: NEXT.bhnKind, bhnMonthLook: NEXT.bhnMonthLook, BKST: { data: { months, files: [file], today: '2026-12-25' } }, bankHomeStateOf: () => 'open', bankHomeLapsed: () => false, bankHomeMayAdd: () => true, bkbLoad: () => null, bkhFileSigned: () => false,
    bhcOpenOf: (files) => files.reduce((sum, one) => sum + (Number(one.open_lines) || 0), 0), bkhClearingLedger: (one) => !!one.clearing
  }, extra || {});
  vm.createContext(ctx);
  vm.runInContext(app('cap-bank-chart.js'), ctx, { filename: 'cap-bank-chart.js' });
  return (code) => vm.runInContext(code, ctx);
}
const note = (run, month) => run('bkcNoteOf')(account, month);
const unread = world();
months.forEach((month) => assert.strictEqual(note(unread, month), 'Not signed off', month + ': a line of its file waits, so no Sign off is offered and the file\'s one count is not put on a month'));
const read = world({ bghPrimed: () => true, bankOpenInMonth: (month) => (month === '2026-08' ? 2 : month === '2026-10' ? 1 : 0) });
assert.strictEqual(note(read, '2026-08'), '2 to answer');
assert.strictEqual(note(read, '2026-10'), '1 to answer');
assert.strictEqual(note(read, '2026-09'), 'Not signed off', 'none of its own, but the file is signed as a whole');
const nothing = unread('bkcNothingToDraw');
assert.strictEqual(nothing({ clearing: true }, { now: 0, values: { a: 0, b: null } }), true);
assert.strictEqual(nothing({ clearing: true }, { now: 0, values: { a: 500 } }), false, 'one month not zero: the chart is back');
assert.strictEqual(nothing({ clearing: true }, { now: null, values: {} }), false, 'a figure that could not be read is not zero');
assert.strictEqual(nothing({}, { now: 0, values: { a: 0 } }), false, 'a bank account at zero is still drawn');
/* one row for a year: signed months side by side join into one chip; the open ones join only when more than six chips would be left (HAND: Jul-Feb signed = 1 chip, Mar-Jun open = 4) */
const year = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'];
const card = { window: {}, document: { addEventListener() {} }, tx: (s) => s, bhnMonthLook: NEXT.bhnMonthLook };
vm.createContext(card); vm.runInContext(app('bank-hub-card.js'), card, { filename: 'bank-hub-card.js' });
const runs = (kinds) => card.bhcRuns({ today: '2027-07-10' }, kinds.map((kind, i) => ({ month: year[i], kind: kind, words: kind }))).map((r) => r.month.slice(5) + '-' + r.to.slice(5)).join(' ');
const of = (signed, open) => Array(signed).fill('signed').concat(Array(open).fill('statement'));
assert.strictEqual(runs(of(8, 4)), '07-02 03-03 04-04 05-05 06-06', 'eight signed are one chip, the four open stand alone');
assert.strictEqual(runs(of(0, 6)), '07-07 08-08 09-09 10-10 11-11 12-12', 'six open months stay six chips');
assert.strictEqual(runs(of(0, 12)), '07-06', 'twelve open months are one chip, one row');
assert.strictEqual(runs(['signed', '', 'signed']), '07-07 09-09', 'a month with nothing to say in between breaks the run');
/* the sign-off record not read (state 'kept'): no red and no claim, on the card's chip and on the chart (before: red, "Not signed off", even over a signed month) */
assert.strictEqual(NEXT.bhnKind({ state: 'kept' }), 'kept');
assert.deepStrictEqual(NEXT.bhnMonthLook('kept', true), { tone: '', mark: '' });
assert.strictEqual(NEXT.bhnStrip([{ month: '2026-07', state: 'kept' }])[0].words, 'Statement');
assert.strictEqual(NEXT.bhnNext({ rows: [{ month: '2026-07', state: 'kept' }], files: 1, toAnswer: 0 }).words, '', 'neither "Sign off" nor "All up to date"');
const notRead = world({ bankHomeStateOf: () => 'kept' });
assert.strictEqual(note(notRead, '2026-07'), 'Statement');
assert.strictEqual(notRead('bkcColourOf')(account, '2026-07'), '', 'no colour');
console.log('bank-month-look-1225: ok');
