'use strict';
// @type: unit
/**
 * bank-groups.test.cjs - the statement read by group (pure): same words, one group; one-line payees in "Not grouped yet"; total = sum of the lines' own minor amounts; the guess only when every line proposes the same.
 *
 * OWNS      the proof of public/app/bank-groups.js: grouping by the engine's phrase (digits do not split a payee), biggest total first and stable, a lone line never a group of one, the split totals add back to the statement total, the guess is the controller's own or "mixed".
 * HAND FIGURES  SHELL 55.00 + 44.00 + 60.00 = 159.00 (3 lines) · COLES 20.00 + 30.00 = 50.00 (2 lines, one proposes Groceries, one Sundry: mixed) · RENT 1,320.00 alone: all lines 1,529.00 = 159.00 + 50.00 + 1,320.00.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-groups.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
global.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.CBBankRecon = { phrase: (text) => String(text).toUpperCase().replace(/[^A-Z ]+/g, ' ').replace(/\s+/g, ' ').trim() };
const G = require(path.join(__dirname, '..', 'public', 'app', 'bank-groups.js'));
const line = (key, narration, debit, ledger) => ({ key, line: { narration, debit_minor: debit, credit_minor: 0 }, event: ledger ? { class: ledger } : null });
const items = [line('a', 'SHELL COLES EXPRESS 1001', 5500, 'motor'), line('b', 'SHELL COLES EXPRESS 1002', 4400, 'motor'), line('c', 'SHELL COLES EXPRESS 1003', 6000, 'motor'), line('d', 'COLES 77', 2000, 'groceries'), line('e', 'COLES 78', 3000, 'sundry'), line('f', 'RENT PROPERTY', 132000, 'rent')];
const groups = G.bgpGroup(items, 'AUD');
assert.deepStrictEqual(groups.map((one) => one.label), ['SHELL COLES EXPRESS', 'COLES', 'Not grouped yet']);
assert.deepStrictEqual(groups.map((one) => [one.count, one.total_minor]), [[3, 15900], [2, 5000], [1, 132000]]);
assert.strictEqual(groups.reduce((sum, one) => sum + one.total_minor, 0), 152900, 'the groups add back to the statement total'); // sum-ok: a test adding the hand figures
assert.strictEqual(groups[0].guess, 'motor', 'every line proposes the same ledger: that is the guess');
assert.strictEqual(groups[1].guess, null, 'two lines, two ledgers: mixed, no guess');
assert.strictEqual(groups[2].guess, 'rent');
assert.deepStrictEqual(G.bgpGroup([], 'AUD'), []);
const again = G.bgpGroup(items.slice().reverse(), 'AUD');
assert.deepStrictEqual(again.map((one) => one.label), groups.map((one) => one.label), 'the board order does not depend on the order of the lines');
/* the SAME lines in every view: the same count, the same total, every line in exactly one group (hand: 55.00 + 44.00 + 1,320.00 + 60.00 = 1,479.00, four lines) */
const dated = (key, narration, debit, date, ledger) => ({ key, line: { narration, debit_minor: debit, credit_minor: 0, date }, event: ledger ? { class: ledger } : null });
const spread = [dated('a', 'SHELL 1', 5500, '2026-12-14', 'motor'), dated('b', 'SHELL 2', 4400, '2026-12-16', 'motor'), dated('c', 'RENT', 132000, '2026-12-21', 'rent'), dated('d', 'X', 6000, '2026-12-22', null)];
G.BGP_VIEWS.forEach((view) => {
  const made = G.bgpGroup(spread, 'AUD', view);
  assert.strictEqual(made.reduce((sum, one) => sum + one.count, 0), 4, view + ': four lines in all'); // sum-ok: a test adding hand figures
  assert.strictEqual(made.reduce((sum, one) => sum + one.total_minor, 0), 147900, view + ': A$1,479.00 in all'); // sum-ok: a test adding hand figures
  assert.deepStrictEqual(made.flatMap((one) => one.items.map((item) => item.key)).sort(), ['a', 'b', 'c', 'd'], view + ': every line in exactly one group');
});
assert.deepStrictEqual(G.bgpGroup(spread, 'AUD', 'band').map((one) => [one.label, one.count, one.total_minor]), [['Under 60', 2, 9900], ['60 to under 500', 1, 6000], ['500 and over', 1, 132000]]);
assert.deepStrictEqual(G.bgpGroup(spread, 'AUD', 'week').map((one) => [one.label, one.count]), [['Week of 2026-12-14', 2], ['Week of 2026-12-21', 2]]);
assert.deepStrictEqual(G.bgpGroup(spread, 'AUD', 'account').map((one) => [one.label, one.total_minor]), [['rent', 132000], ['motor', 9900], ['No guess yet', 6000]]);
assert.strictEqual(G.bgpWeekOf('2026-12-27'), '2026-12-21', 'a Sunday belongs to the week that began on the Monday before');
assert.deepStrictEqual(G.bgpGroup(spread, 'AUD', 'nonsense'), G.bgpGroup(spread, 'AUD', 'payee'), 'an unknown view reads as payee');
assert.strictEqual(G.bgpGroup([dated('j', 'FEE', 100000, '2026-12-01', null)], 'JPY', 'band')[0].label, '500 and over', 'JPY has no minor units: 100000 is 100,000 yen, over 500');
/* the edges: 59.99 under 60, 60.00 in the middle band, 499.99 in it, 500.00 is 500 and over */
assert.deepStrictEqual([5999, 6000, 49999, 50000].map((minor) => G.bgpGroup([dated('e', 'E', minor, '2026-12-01', null)], 'AUD', 'band')[0].label), ['Under 60', '60 to under 500', '60 to under 500', '500 and over']);
console.log('every view splits the same lines: same count, same total, bands and weeks in order');
console.log('ok  grouping by words, totals, guess, stable order (5 checks)');

/* lines worth a look (bgpFlags): made-up rent, one amount; usual gap 7 days */
{
  const rent = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-11-09', '2026-11-10', '2026-11-17'].map((date, at) => ({ key: 'r' + at, line: { date, narration: 'RENT DEPOT', debit_minor: 88000 } }));
  const flags = require('../public/app/bank-groups.js').bgpFlags(rent, '2026-12-20');
  const codes = (key) => (flags[key] || []).map((flag) => flag.code + (flag.days ? ':' + flag.days + '/' + flag.usual : '')).join();
  const got = JSON.stringify([0, 1, 2, 3, 4, 5].map((at) => codes('r' + at)));
  if (got !== JSON.stringify(['', '', '', 'late:21/7,near:1/7', 'near:1/7', 'none_since:33/7'])) throw new Error('flags: ' + got);
  const twice = require('../public/app/bank-groups.js').bgpFlags([0, 1].map((at) => ({ key: 'd' + at, line: { date: '2026-10-09', narration: 'FUEL STOP', debit_minor: 8000 } })), '');
  if (twice.d0[0].code !== 'dup' || twice.d1[0].code !== 'dup') throw new Error('duplicate: ' + JSON.stringify(twice));
  const F = require('../public/app/bank-groups.js'), one = (key, date, minor, words) => ({ key, line: { date, narration: words, debit_minor: minor } });
  const whole = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26'].map((date, at) => one('w' + at, date, 88000, 'RENT DEPOT'));
  if (Object.keys(F.bgpFlags([whole[0], whole[3]], '2026-10-26', whole)).length) throw new Error('a part of a regular series must not read as late');
  const mixed = [1, 2, 3, 4, 5].map((at) => one('s' + at, '2026-10-0' + at, 1000, 'SNACK BAR')).concat(one('big', '2026-10-09', 90000, 'RENT DEPOT'));
  if ((F.bgpFlags(mixed, '2026-10-09').big || []).length) throw new Error('"higher than usual" is judged within one payee only');
  const blank = [1, 2, 3, 4, 5].map((at) => one('b' + at, '2026-10-0' + at, 1000, '')).concat(one('b9', '2026-10-09', 90000, ''));
  if (Object.keys(F.bgpFlags(blank, '2026-10-30')).length) throw new Error('lines with no words are not one payee');
  console.log('ok  flags: same day and amount; a payment a day after the last; a long gap; none since');
}
