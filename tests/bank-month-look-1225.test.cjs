/* bank-month-look-1225.test.cjs — one file over six months with lines waiting: the months not signed off are said once above the chart with the count, a signed month has a tick and no other month has a word, and the clearing chart is left out only when all is 0.00.
 * OWNS      the proof of bank-hub-next.js bhnMonthLook · cap-bank-chart.js bkcNoteOf, bkcUnsignedLine, bkcNothingToDraw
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
    console, window: { addEventListener() {} }, tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), txn: (one, many, count, v) => (count === 1 ? one : many).replace(/\{(\w+)\}/g, (m, k) => (k === 'count' ? count : v[k])),
    bkstMonth: (key) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(key.slice(5, 7)) - 1],
    bhnKind: NEXT.bhnKind, bhnMonthLook: NEXT.bhnMonthLook, BKST: { data: { months, files: [file], today: '2026-12-25' } }, bankHomeStateOf: () => 'open', bankHomeLapsed: () => false, bankHomeMayAdd: () => true, bkbLoad: () => null, bkhFileSigned: () => false,
    bhcOpenOf: (files) => files.reduce((sum, one) => sum + (Number(one.open_lines) || 0), 0), bkhClearingLedger: (one) => !!one.clearing
  }, extra || {});
  vm.createContext(ctx);
  vm.runInContext(app('cap-bank-chart.js'), ctx, { filename: 'cap-bank-chart.js' });
  return (code) => vm.runInContext(code, ctx);
}
const note = (run, month) => run('bkcNoteOf')(account, month);
/* "Not signed off" is said ONCE above the chart, never month by month; under a month stands a tick when it is signed off, else nothing (the owner, 26 Dec). HAND: 80 lines wait on Jul to Dec */
const unread = world({ bhcOwed: () => 80 });
months.forEach((month) => assert.strictEqual(note(unread, month), '', month + ': not signed off, so nothing under it'));
const sentence = (run) => run('bkcUnsignedLine')(account, months);
assert.strictEqual(sentence(unread), 'Jul to Dec not signed off, 80 lines to answer');
/* the same facts, the same answer: after the account's lines were read once and one comes back, nothing changes */
assert.strictEqual(sentence(world({ bhcOwed: () => 80, bghPrimed: () => true, bankOpenInMonth: (month) => (month === '2026-08' ? 13 : 0) })), 'Jul to Dec not signed off, 80 lines to answer');
/* HAND, a gap: August is signed off. It is named rightly and August has its tick */
const gap = world({ bhcOwed: () => 1, bankHomeStateOf: (data, acct, month) => (month === '2026-08' ? 'signed' : 'open') });
assert.strictEqual(sentence(gap), 'Jul, Sep to Dec not signed off, 1 line to answer');
assert.strictEqual(note(gap, '2026-08'), '✓');
/* none waits: no count; all signed off: no sentence, six ticks */
assert.strictEqual(sentence(world({ bhcOwed: () => 0 })), 'Jul to Dec not signed off');
const done = world({ bankHomeStateOf: () => 'signed' });
assert.strictEqual(sentence(done), '');
months.forEach((month) => assert.strictEqual(note(done, month), '✓'));
/* both at once: a month with no statement needs a file, a month not signed off needs a signature. HAND: Jul has no file, Aug is signed, Sep is kept and unsigned, Oct and Nov have no file, Dec is kept */
const states = { '2026-07': 'missing', '2026-08': 'signed', '2026-09': 'open', '2026-10': 'missing', '2026-11': 'missing', '2026-12': 'open' };
const both = world({ bhcOwed: () => 4, bankHomeStateOf: (data, acct, month) => states[month] });
assert.strictEqual(sentence(both), 'Sep, Dec not signed off, 4 lines to answer. Jul, Oct to Nov have no statement');
/* HAND, one month only without a file: the singular; nothing else owed, no other clause */
assert.strictEqual(sentence(world({ bankHomeStateOf: (data, acct, month) => (month === '2026-10' ? 'missing' : 'signed') })), 'Oct has no statement');
/* signed off, then the books moved: no tick, and it says which month to check */
const moved = world({ bankHomeStateOf: () => 'signed', bankHomeLapsed: (data, acct, month) => month === '2026-09' });
assert.strictEqual(note(moved, '2026-09'), '');
assert.strictEqual(sentence(moved), 'Sep changed after sign off');
const nothing = unread('bkcNothingToDraw');
assert.strictEqual(nothing({ clearing: true }, { now: 0, values: { a: 0, b: null } }), true);
assert.strictEqual(nothing({ clearing: true }, { now: 0, values: { a: 500 } }), false, 'one month not zero: the chart is back');
assert.strictEqual(nothing({ clearing: true }, { now: null, values: {} }), false, 'a figure that could not be read is not zero');
assert.strictEqual(nothing({}, { now: 0, values: { a: 0 } }), false, 'a bank account at zero is still drawn');
/* one row for a year: signed months side by side join into one chip; the open ones join only when more than six chips would be left (HAND: Jul-Feb signed = 1 chip, Mar-Jun open = 4) */
const year = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'];
const card = { window: {}, document: { addEventListener() {} }, tx: (s) => s, bhnMonthLook: NEXT.bhnMonthLook, bkhThisMonth: () => '2027-07' }; /* bkhThisMonth: cap-bank-home.js's one month of the shop's day */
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
assert.strictEqual(note(notRead, '2026-07'), '');
assert.strictEqual(notRead('bkcUnsignedLine')(account, months), '', 'the sign-off record not read: nothing is claimed');
assert.strictEqual(notRead('bkcColourOf')(account, '2026-07'), '', 'no colour');
console.log('bank-month-look-1225: ok');
