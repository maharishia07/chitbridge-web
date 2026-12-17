'use strict';
// @type: unit
/**
 * bank-answers-history.test.cjs - bank guesses lane (17 Dec 2026): moved-in history is a guess source, and a guess from it is a Likely, never in the one-Yes Sure group.
 * OWNS      the proof that (1) history rows reach the share rule like bank-line rows and the reason says how many entries are moved-in history, (2) a rule is from_books (the engine then makes it low, words basis, needs the tick),
 *           (3) a line whose only open blocker is the tick is Likely and its group is NOT in groups.sure, while the engine's sure flag puts a line in groups.sure
 * HAND FIGURES  made-up: FUEL STOP 1 bank-line entry + 3 history entries, all in 6350: 4 of 4 = 100%, 3 of them history -> a rule saying "4 of 4 ... (3 from your moved-in history)". BEAN SUPPLY 1 bank-line + 1 history in 5100 and 1 history in 6900: 2 of 3 = 67% -> no rule.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const A = require(path.join(__dirname, '..', 'public', 'app', 'bank-answers.js'));
const T = require(path.join(__dirname, '..', 'public', 'app', 'bank-guess-tiers.js'));
const phrase = (text) => String(text || '').toUpperCase().split(/[^A-Z0-9&]+/).filter((w) => w && !/[0-9]/.test(w)).join(' ');
const row = (narration, code, source, n) => ({ narration, account_code: code, account_name: code === '6350' ? 'Fuel and oils' : 'Beans', side: 'out', source, n, last_date: '2026-11-01' });
const rules = A.bkaRulesOf([row('FUEL STOP 1', '6350', 'bank_line', 1), row('FUEL STOP 2', '6350', 'history', 3), row('BEAN SUPPLY 1', '5100', 'bank_line', 1), row('BEAN SUPPLY 2', '5100', 'history', 1), row('BEAN SUPPLY 3', '6900', 'history', 1)], phrase);
const fuel = rules.filter((r) => r.has === 'FUEL STOP')[0];
assert(fuel && fuel.from_books === true && fuel.event.class === '6350'); console.log('ok  history rows count toward the rule, from_books');
assert(fuel.source.narration.indexOf('4 of 4 entries') > 0 && fuel.source.narration.indexOf('(3 from your moved-in history)') > 0, fuel.source.narration); console.log('ok  the reason names the history part');
assert(!rules.some((r) => r.has === 'BEAN SUPPLY')); console.log('ok  2 of 3 = 67%: no rule');
const open = (key, narration) => ({ key, line: { narration, debit_minor: 8800 }, state: 'proposed', entry: {}, blockers: ['needs_tick'], event: { class: '6350' } });
const items = [open('a', 'FUEL STOP 1'), open('b', 'FUEL STOP 2')];
const groups = T.bgtGroupsOf(items, {}, phrase, () => false, null);
assert.strictEqual(groups.sure.length, 0); assert.strictEqual(groups.likely.length, 1); assert.deepStrictEqual(groups.likely[0].keys, ['a', 'b']); console.log('ok  a tick-only guess is Likely, never in the Sure group');
const sure = T.bgtGroupsOf(items, {}, phrase, (item) => item.key === 'a', null);
assert.deepStrictEqual(sure.sure.map((g) => g.keys), [['a']]); assert.deepStrictEqual(sure.likely.map((g) => g.keys), [['b']]); console.log('ok  only the engine sure flag makes a Sure group');
console.log('5 ok');
