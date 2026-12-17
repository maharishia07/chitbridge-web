'use strict';
// @type: unit
/**
 * bank-answers-row41.test.cjs - bank flow row 41a (16 Dec 2026): the books' answers become pre-selected suggestions only when they are strong enough.
 *
 * OWNS      the proof that (1) words seen 2+ times with ONE ledger on 80%+ become a rule, (2) words seen once are NOT (a hint only), (3) two stored narrations that read as one phrase are summed, (4) a split just under 80% gives no rule, (5) money out is an expense event and money in income, with no tax kind, (6) the same words on the other side stay apart
 * HAND FIGURES  made-up counts only: FUEL STOP 4 entries all in 6350; BEAN SUPPLY 5+1 (5/6 = 83%) in 5100; CLEAN CO 3+1 (3/4 = 75%) no rule; PRINT SHOP 1 entry no rule
 * CALLED BY ci.yml (the unit checks): node e2e/bank-answers-row41.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const A = require(path.join(__dirname, '..', 'public', 'app', 'bank-answers.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
/* the engine's phrase: upper case words without digits (bank-recon phraseOf_) */
const phrase = (text) => String(text || '').toUpperCase().split(/[^A-Z0-9&]+/).filter((w) => w && !/[0-9]/.test(w)).join(' ');
const row = (narration, code, name, side, n) => ({ narration, account_code: code, account_name: name, side, n, last_date: '2026-11-0' + n });
const rows = [
  row('FUEL STOP 1234', '6350', 'Fuel and oils', 'out', 2), row('FUEL STOP 9876', '6350', 'Fuel and oils', 'out', 2),
  row('BEAN SUPPLY 11', '5100', 'Beans', 'out', 3), row('BEAN SUPPLY 22', '5100', 'Beans', 'out', 2), row('BEAN SUPPLY 33', '6900', 'Sundry', 'out', 1),
  row('CLEAN CO 5', '6200', 'Cleaning', 'out', 3), row('CLEAN CO 6', '6900', 'Sundry', 'out', 1),
  row('PRINT SHOP 7', '6400', 'Printing', 'out', 1),
  row('FUEL STOP 55', '4300', 'Sundry income', 'in', 2)
];
const rules = A.bkaRulesOf(rows, phrase), by = (id) => rules.filter((r) => r.id === id)[0];
assert(by('out:books:FUEL_STOP') && by('out:books:FUEL_STOP').event.class === '6350'); ok('2+ entries, one ledger: a rule');
assert(!rules.some((r) => r.has === 'PRINT SHOP')); ok('seen once: no rule (a hint only)');
assert(by('out:books:BEAN_SUPPLY').event.class === '5100' && by('out:books:BEAN_SUPPLY').source.narration.indexOf('5 of 6') > 0); ok('two narrations, one phrase, summed: 5 of 6 = 83%');
assert(!rules.some((r) => r.has === 'CLEAN CO')); ok('3 of 4 = 75%: no rule');
assert.deepStrictEqual(by('out:books:FUEL_STOP').event, { type: 'expense', class: '6350', paid_from: 'bank' }); ok('out = expense event, no tax kind');
assert(by('in:books:FUEL_STOP') && by('in:books:FUEL_STOP').event.type === 'other_income' && by('in:books:FUEL_STOP').side === 'in'); ok('the same words on the other side stay apart');
assert.strictEqual(A.bkaRulesOf([], phrase).length, 0); assert.strictEqual(A.bkaRulesOf(null, phrase).length, 0); ok('no answers: no rules');
/* a failed read of the books' answers is PAINTED (the sheet's first words, with the api's code), never swallowed; the screen goes on with no guesses (circle-errors guard, 17 Dec) */
(async () => {
  Object.assign(global, { bkshStatementAccount: () => ({ code: '1010' }), tx: (w) => w, bkQuiet: () => {}, cbRefusalSaid: (f, w) => w + ' [' + (f && f.code) + ']', api: async () => { throw Object.assign(new Error('boom'), { code: 'books_down' }); } });
  const said = await A.bkaLoad();
  assert.strictEqual(said, A.BANK_ANSWERS.said); assert(/Past answers could not be read; guesses from them are off\. \[books_down\]/.test(A.BANK_ANSWERS.said)); assert.deepStrictEqual(A.BANK_ANSWERS.rows['1010'], []); ok('failed read of the answers: painted with its code, no guesses, no crash');
  global.api = async () => ({ answers: rows }); A.BANK_ANSWERS.rows = {}; await A.bkaLoad();
  assert.strictEqual(A.BANK_ANSWERS.said, ''); assert.strictEqual(A.BANK_ANSWERS.rows['1010'].length, rows.length); ok('a good read clears the line');
  console.log(ran + ' ok');
})().catch((e) => { console.error(e); process.exit(1); });
