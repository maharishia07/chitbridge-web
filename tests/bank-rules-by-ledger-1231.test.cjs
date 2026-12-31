/* tests/bank-rules-by-ledger-1231.test.cjs — Bank rules "By ledger" (the owner, 31 Dec 2026): one line per name under its ledger.
 * HAND  the test shop's ten rules: insurance 1 name (posts), stationers 1 (suggests), fuel 4 names in boxes of 200/200/200/80 (posts), seven more of 1 name each that suggest = 13 rows, 5 of 13 post.
 *   Posted so far: 2 (insurance) + 0 + 3 (fuel, one rule, counted once) = 5. A rule with "has not", a day or two words is one row in full. After a Save only the new rows are marked; on the first look none are.
 * CARD 16-finance/bank-reconciliation-and-bank-rail */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const page = {};
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-rules-ledger.js'), 'utf8') + '\nthis.KIT = { bkrlNames, bkrlRows, bkrlGroups, bkrlMark, BKRL };', page);
const { bkrlRows, bkrlGroups, bkrlMark, BKRL } = page.KIT;

const has = (...values) => ({ field: 'description', op: 'has', values });
const rule = (id, text, more, extra) => Object.assign({ id, on: true, when: Object.assign({ match: 'all', text: [text] }, more) }, extra);
const posts = (limit_minor) => ({ posts: { limit_minor } });
const fuel = rule('r3', has('MILLBRIDGE FUEL', 'EASTVALE FUEL', 'WESTGATE FUEL'), { amount_to: 20000, any_of: [{ text: [has('HIGHWAY FUEL')], amount_to: 8000 }] }, Object.assign({ posted: 3 }, posts(20000)));
const rules = [rule('r1', has('HARBOUR INSURANCE'), { amount_to: 15000 }, Object.assign({ posted: 2 }, posts(15000))), rule('r2', has('STATIONERS'), {}), fuel]
  .concat(['INTEREST', 'CITY PROPERTY', 'CORNER PHONE', 'MONTHLY ACCOUNT FEE', 'OVEN REPAIR', 'PAPER PLUS', 'QUILLSTONE COURIERS'].map((name, at) => rule('r' + (at + 4), has(name), {})));
const rows = rules.flatMap((one) => bkrlRows(one, () => 'said in full')).map((row) => Object.assign(row, { ledger: row.rule.id === 'r3' ? '6080 Motor vehicle' : 'L ' + row.rule.id, code: row.rule.id, key: row.rule.id + '|' + row.name }));
assert.strictEqual(rows.length, 13);
const groups = bkrlGroups(rows);
assert.strictEqual(groups.reduce((sum, group) => sum + group.posting, 0), 5, '5 of 13 post by themselves');
assert.strictEqual(groups.reduce((sum, group) => sum + group.posted, 0), 5, 'a rule with four rows is counted once');
const motor = groups.find((group) => group.ledger === '6080 Motor vehicle');
assert.deepStrictEqual(Array.from(motor.rows, (row) => [row.name, row.up_to]), [['MILLBRIDGE FUEL', 20000], ['EASTVALE FUEL', 20000], ['WESTGATE FUEL', 20000], ['HIGHWAY FUEL', 8000]], 'each name its box\'s amount');

const full = (when) => Array.from(bkrlRows({ id: 'x', when }, () => 'said in full'), (row) => row.name);
assert.deepStrictEqual(full({ text: [{ field: 'description', op: 'not', value: 'REFUND' }] }), ['said in full'], 'has not');
assert.deepStrictEqual(full({ text: [has('A'), has('B')] }), ['said in full'], 'two words with and');
assert.deepStrictEqual(full({ text: [has('A')], day_from: 1, day_to: 5 }), ['said in full'], 'a day');
assert.deepStrictEqual(full({ text: [has('A')], amount_from: 100, amount_to: 200 }), ['said in full'], 'a range of amounts');

const keyed = (...keys) => keys.map((key) => ({ key }));
bkrlMark(keyed('a', 'b'));
assert.strictEqual(BKRL.fresh.size, 0, 'nothing is new on the first look');
bkrlMark(keyed('a', 'b', 'c'));
assert.deepStrictEqual(Array.from(BKRL.fresh), ['c'], 'a saved rule\'s row is new');
bkrlMark(keyed('a', 'b', 'c'));
assert.deepStrictEqual(Array.from(BKRL.fresh), ['c'], 'and stays marked until a press');
BKRL.fresh.clear();
bkrlMark(keyed('z'));
assert.strictEqual(BKRL.fresh.size, 0, 'another book marks nothing');
console.log('  ok   Bank rules by ledger: 13 rows, 5 of 13 post');
