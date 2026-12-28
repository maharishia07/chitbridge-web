'use strict';
// @type: unit
/**
 * bank-signed-to-1228.test.cjs - a month signed only part of the way says "Signed off to {day}" (28 Dec 2026), as Period end does for the same month.
 * OWNS      the hand days: signed to 19 Sep; 25 Aug to 24 Sep; the next one signed with no gap; signed to the last day exactly; a sign-off with no kept file; a gap; and the card never joins a part month
 *           into a run of signed ones.
 * CALLED BY node tests/bank-signed-to-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8').split('\r\n').join('\n');
const home = read('cap-bank-home.js');
const cut = (from, to) => { const a = home.indexOf(from), b = home.indexOf(to, a); assert.ok(a > 0 && b > a, from + ' is in cap-bank-home.js'); return home.slice(a, b); };
const box = {
  BANK_HOME: { signed: {} },
  txf: (text, params) => String(text).replace(/\{(\w+)\}/g, (all, name) => (params && params[name] != null ? params[name] : all)),
  tx: (text) => text, bkDate: (day) => day, bkhThisMonth: () => '2026-12', bhnMonthLook: () => ({ tone: 'done', mark: '+' }), window: { addEventListener() {} }
};
vm.createContext(box);
vm.runInContext(cut('const bkhCovers =', '/** a sign-off just made') + cut('/** a day text as a UTC moment', '/** ⭐ THE ONE ORDER OF SIGN-OFFS') + read('bank-hub-card.js') + '; this.api = { bkhSignedShort, bkhSignedSaid, bhcRuns };', box);
const { bkhSignedShort, bkhSignedSaid, bhcRuns } = box.api;
const account = { account_id: 'a1' };
const signed = (...spans) => { box.BANK_HOME.signed = { a1: spans.map(([from, to]) => ({ period_from: from, period_to: to })) }; };
const short = (month) => bkhSignedShort(account, month);

signed(['2026-09-01', '2026-09-19']);
assert.strictEqual(short('2026-09'), '2026-09-19');
assert.strictEqual(bkhSignedSaid(account, '2026-09', 'Signed off'), 'Signed off to 2026-09-19');
signed(['2026-08-25', '2026-09-24']);
assert.deepStrictEqual([short('2026-08'), short('2026-09')], ['', '2026-09-24']);
signed(['2026-09-25', '2026-10-24'], ['2026-08-25', '2026-09-24']);
assert.deepStrictEqual([short('2026-09'), short('2026-10')], ['', '2026-10-24'], 'the next one joins with no gap');
signed(['2026-09-01', '2026-09-30']);
assert.strictEqual(bkhSignedSaid(account, '2026-09', 'Signed'), 'Signed', 'the last day itself');
signed([null, '2026-09-19']);
assert.strictEqual(short('2026-09'), '2026-09-19', 'a record with its end day only');
signed(['2026-09-01', '2026-09-10'], ['2026-09-20', '2026-09-30']);
assert.strictEqual(short('2026-09'), '2026-09-10', 'a gap: signed to where it is unbroken');
assert.strictEqual(short('2026-11'), '', 'no sign-off: nothing said');
console.log('ok  the day a month is signed to, by the sign-offs together');

signed(['2026-07-01', '2026-09-19'], ['2026-10-01', '2026-11-30']);
const strip = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map((month) => ({ month, kind: 'signed', words: 'Signed' }));
assert.strictEqual(bhcRuns({}, strip, account).map((run) => run.month.slice(5) + '-' + run.to.slice(5) + ' ' + run.words).join(', '), '07-08 Signed, 09-09 Signed off to 2026-09-19, 10-11 Signed');
assert.strictEqual(bhcRuns({}, strip).length, 1, 'without an account the runs are as before');
console.log('ok  the card keeps a part month by itself, with its day');
