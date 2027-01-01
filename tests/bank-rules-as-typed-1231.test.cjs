/**
 * bank-rules-as-typed-1231.test.cjs - what a written rule asks of a line, and what it may do with it (cap-bank-rules-when.js · cap-bank-rules-fit.js · cap-bank-rules-there.js · cap-bank-general-rules.js).
 * ID        BKS029
 * HAND FIGURES  "1,500.00" typed is 150000 minor units; "up to 20" is amount_to 2000 and no from; a limit of 100.00 posts 100.00 and holds 100.01.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (which lines a rule takes, and whether it posts them without a yes)
 */
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

const app = path.join(__dirname, '..', 'public', 'app');
/** the named files in one made-up page */
function page(files, extra) {
  const box = Object.assign({
    tx: (words) => words, txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]), bkCur: () => 'AUD',
    bkMoney: (minor) => 'A$' + (minor / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 }),
    CBMoney: { decimals: () => 2, toMinor:(text) => (/^\d+(\.\d+)?$/.test(text) ? Math.round(Number(text) * 100) : NaN) }
  }, extra);
  vm.createContext(box);
  files.forEach((name) => vm.runInContext(fs.readFileSync(path.join(app, name), 'utf8'), box, { filename: path.join(app, name) }));
  return { box, run: (code) => JSON.parse(vm.runInContext('JSON.stringify(' + code + ') || "null"', box)) };
}
let pass = 0;
const t = (name, work) => { try { work(); pass++; console.log('  ok  ' + name); } catch (error) { process.exitCode = 1; console.log('  FAIL ' + name); } };

const rows = (conds) => page(['cap-bank-rules-when.js'], {
  WRITTEN: { conds }, bkwIsGiven: (cond) => cond.what === 'day' || cond.what === 'account',
  bkwSets: () => Math.max(1, ...conds.filter((cond) => cond.what !== 'day' && cond.what !== 'account').map((cond) => (cond.set || 0) + 1))
});
t('typed rows become the rule: several words, amounts in minor units with their commas taken off, days and the chosen account', () => {
  const one = rows([{ what: 'description', how: 'has', v: 'telstra, optus', set: 0 }, { what: 'amount', how: 'between', v: '20', w: '1,500.00', set: 0 }, { what: 'day', v: '1', w: '7' }, { what: 'account', v: '1120' }]);
  assert.deepStrictEqual(one.run('bkwWhenOf("all")'), { when: { match: 'all', text: [{ field: 'description', op: 'has', values: ['telstra', 'optus'] }], amount_from: 2000, amount_to: 150000, day_from: 1, day_to: 7, account: '1120' } });
});
t('"up to" sets only the upper end, "from" only the lower, "exactly" both', () => {
  const ends = (how, v) => { const when = rows([{ what: 'amount', how, v, set: 0 }]).run('bkwWhenOf("all")').when; return [when.amount_from, when.amount_to]; };
  assert.deepStrictEqual([ends('to', '20'), ends('from', '20'), ends('exact', '20')], [[undefined, 2000], [2000, undefined], [2000, 2000]]);
});
t('"any condition" with two amount lines is refused, never read as one range; an account row with none chosen is refused', () => {
  assert.ok(rows([{ what: 'amount', how: 'from', v: '1', set: 0 }, { what: 'amount', how: 'to', v: '9', set: 0 }]).run('bkwWhenOf("any")').why);
  assert.ok(rows([{ what: 'account', v: '' }]).run('bkwWhenOf("all")').why);
});
t('a kept rule opened and saved again keeps its month total and its "or when" set', () => {
  const when = { match: 'all', text: [{ field: 'description', op: 'has', value: 'fuel' }], month_total_to_minor: 150000, any_of: [{ text: [{ field: 'reference', op: 'starts', value: 'INV' }], amount_to: 2000 }] };
  const conds = rows([]).run('bkwCondsOf(' + JSON.stringify(when) + ')');
  assert.deepStrictEqual(rows(conds).run('bkwWhenOf("all")').when, when);
});

const fit = (fields, over) => page(['cap-bank-rules-fit.js'], {
  WRITTEN: { id: 'r1' }, bkwField: (name) => fields[name] || '', bkwWider: (when) => ({ month: when.month_total_to_minor !== undefined }),
  CBBankReconMatch: { overPostLimit: (line, limit) => Math.max(line.debit_minor || 0, line.credit_minor || 0) > limit }
});
t('a rule posts only when told to post and the line is within its limit; with no limit it waits', () => {
  const does = (fields, minor, when = {}) => fit(fields).run('bkwDoes({ debit_minor: ' + minor + ' }, ' + JSON.stringify(when) + ')');
  const post = { bkw_auto: 'post', bkw_limit: '100.00' };
  assert.deepStrictEqual([does(post, 10000), does(post, 10001), does({ bkw_auto: 'post', bkw_limit: '' }, 5), does({ bkw_auto: 'ask', bkw_limit: '100.00' }, 5)], ['posts', 'waits for your yes', 'waits for your yes', 'waits for your yes']);
  assert.strictEqual(does(post, 500, { month_total_to_minor: 9 }), 'by the month\'s total');
});
t('a form that asks nothing, or an amount that is no number, is no rule yet', () => {
  const draft = (when) => fit({}).run('bkwDraft(' + when + ', "out")');
  assert.deepStrictEqual([draft('{ text: [] }'), draft('{ amount_to: NaN }')], [null, null]);
  assert.strictEqual(draft('{ amount_to: 2000 }').id, 'r1');
});

t('a rule being written is held against the client\'s own rules of its side that are on: not itself, not a general one, not one switched off', () => {
  const rules = [{ id: 'r1', side: 'out' }, { id: 'same-side', side: 'out' }, { id: 'other-side', side: 'in' }, { id: 'off', side: 'out', on: false }, { id: 'general', side: 'out', general: true }];
  const one = page(['cap-bank-rules-there.js'], { BANK_RULES: { conditions: rules, rows: [{ side: 'out', on: true, key: 'TELSTRA', answer: {} }] }, WRITTEN: {} });
  assert.deepStrictEqual(one.run('bkwThereOthers({ id: "r1", side: "out" }).map((rule) => rule.id)'), ['same-side', 'learned:0']);
});

t('only a cost or income rule that names no party, no bank account and no "has not" may be offered to every client', () => {
  const cannot = (rule) => page(['cap-bank-general-rules.js'], {}).run('bkgCannot(' + JSON.stringify(rule) + ')') !== '';
  const fine = { answer: { type: 'expense' }, when: { text: [{ op: 'has', value: 'fuel' }] } };
  assert.deepStrictEqual([cannot(fine), cannot({ answer: { type: 'transfer' } }), cannot({ answer: { type: 'expense', party: 'p' } }), cannot({ answer: { type: 'expense' }, when: { account: '1120' } }),
    cannot({ answer: { type: 'expense' }, when: { text: [{ op: 'not', value: 'x' }] } })], [false, true, true, true, true]);
});
console.log(pass + ' passed');
