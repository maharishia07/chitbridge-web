/* bank-near-rule-1231.cjs — over a rule's "up to" the line is filled in and waits; it is never ready. Hand cases, every expected answer written down before the run. */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
/* the engine wants the country packs loaded first, as a page loads them */
const sandbox = { console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'engine', 'tax.js'), 'utf8'), sandbox);
globalThis.CBRegulation = sandbox.CBRegulation;
const match = require('../public/engine/bank-recon-match.js');
const recon = require('../public/engine/bank-recon.js');
globalThis.CBBankReconMatch = match;
globalThis.txf = (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => values[name]);
globalThis.bkCur = () => 'AUD';
globalThis.bkMoney = (minor) => 'A$' + (minor / 100).toFixed(2);
const near = require('../public/app/bank-near-rule.js');

const has = (value) => ({ field: 'description', op: 'has', value });
const rule = (id, account, when, more) => Object.assign({ id, side: 'out', when: Object.assign({ match: 'all' }, when), event: { type: 'expense', class: account, tax_kind: 'gst' }, party: null, source: { at: '2026-12-31T0' + id.length + ':00:00Z' } }, more);
const paid = (narration, minor) => ({ date: '2026-12-30', narration, ref: '', debit_minor: minor, credit_minor: 0 });

const FUEL = rule('fuel', 'motor_fuel', { text: [has('EASTVALE FUEL')], amount_to: 20000, any_of: [{ text: [has('HIGHWAY FUEL')], amount_to: 8000 }] });
const HARBOUR = rule('harbour', 'insurance', { text: [has('HARBOUR INSURANCE')], amount_to: 15000 });
const RULES = [FUEL, HARBOUR];

let ran = 0;
function hand(name, line, rules, expected) {
  const said = near.of(line, rules, '1001');
  const read = recon.suggest(line, { country: 'AU', learned: near.learned(line, rules, '1001'), bank_account: '1001' });
  const got = said ? { rule: said.rule.id, limit: said.limit_minor, words: said.words } : null;
  assert.deepStrictEqual(got, expected, name);
  if (expected) {
    assert.strictEqual(read.rule, 'learned', name + ': the line is filled in by the rule');
    assert.strictEqual(read.rule_flag, expected.words, name + ': and held, so it is never ready');
    assert.strictEqual(read.event.class, rules.filter((one) => one.id === expected.rule)[0].event.class, name + ': the rule\'s ledger');
  } else assert.ok(!(read.rule_flag && /press Yes/.test(read.rule_flag)), name + ': nothing is filled in from above a limit');
  ran += 1;
}
const above = (id, limit, figure) => ({ rule: id, limit, words: 'above ' + figure + ', press Yes' });

hand('200.00 is within: the rule takes it', paid('EASTVALE FUEL', 20000), RULES, null);
hand('200.01', paid('EASTVALE FUEL', 20001), RULES, above('fuel', 20000, 'A$200.00'));
hand('215.00', paid('EASTVALE FUEL', 21500), RULES, above('fuel', 20000, 'A$200.00'));
hand('highway 80.00 is within', paid('HIGHWAY FUEL 9', 8000), RULES, null);
hand('highway 80.01', paid('HIGHWAY FUEL 9', 8001), RULES, above('fuel', 8000, 'A$80.00'));
hand('highway 95.00', paid('HIGHWAY FUEL 9', 9500), RULES, above('fuel', 8000, 'A$80.00'));
hand('both boxes nearly fit: the higher limit is said', paid('EASTVALE FUEL HIGHWAY FUEL', 21500), RULES, above('fuel', 20000, 'A$200.00'));
hand('harbour 150.00 is within', paid('HARBOUR INSURANCE', 15000), RULES, null);
hand('harbour 150.01', paid('HARBOUR INSURANCE', 15001), RULES, above('harbour', 15000, 'A$150.00'));
hand('a line no rule speaks of', paid('CORNER BAKERY', 99999), RULES, null);
/* a switched-off rule is not among the page's rules at all (bkrLive) */
hand('the rule switched off', paid('EASTVALE FUEL', 21500), [HARBOUR], null);
hand('two near rules, two ledgers: no suggestion', paid('EASTVALE FUEL', 21500), [FUEL, rule('other', 'repairs', { text: [has('EASTVALE')], amount_to: 10000 })], null);
hand('two near rules, one ledger: one suggestion, the higher limit', paid('EASTVALE FUEL', 21500), [FUEL, rule('other', 'motor_fuel', { text: [has('EASTVALE')], amount_to: 10000 })], above('other', 20000, 'A$200.00'));
hand('another rule takes the line outright', paid('EASTVALE FUEL', 21500), [FUEL, rule('big', 'repairs', { text: [has('EASTVALE')], amount_from: 20100 })], null);
hand('"between" is not lifted', paid('EASTVALE FUEL', 21500), [rule('mid', 'motor_fuel', { text: [has('EASTVALE')], amount_from: 1000, amount_to: 20000 })], null);
hand('"from" alone that fails is not lifted', paid('EASTVALE FUEL', 500), [rule('big', 'motor_fuel', { text: [has('EASTVALE')], amount_from: 1000 })], null);
hand('money in is not read by a money-out rule', { date: '2026-12-30', narration: 'EASTVALE FUEL', ref: '', debit_minor: 0, credit_minor: 21500 }, RULES, null);

process.stdout.write('bank-near-rule-1231: ' + ran + ' hand cases pass\n');
