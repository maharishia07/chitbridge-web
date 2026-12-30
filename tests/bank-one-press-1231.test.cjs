/**
 * bank-one-press-1231.test.cjs - which lines a press on Post may take (public/app/bank-one-press.js).
 * ID        BKS014
 * HAND FIGURES  made up. A line with its event and entry may go; a guess from the bank's words, a line held against its rule, a move between own accounts
 *               never goes together with others; in a shop with several tax rates a line that may bear tax does not go at all from this screen.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (what one press posts)
 */
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

/** rates = the pack's taxed kinds; registered = the shop is in tax */
function page({ rates = 1, registered = true } = {}) {
  const box = {
    BANK_ONE: {}, bnoRegistered: () => registered, bnoChart: () => ({ taxKinds: new Array(rates).fill({ id: 'gst', rate: 10 }).concat({ id: 'free', rate: 0 }) }),
    bnoNear: (item) => item.near || [], bnoMovesOwn: (item) => !!item.own, bnoKinds: () => ({ off: 'free' }), bnoKindOfGuess: () => 'gst'
  };
  vm.createContext(box);
  for (const name of ['bank-one-tax.js', 'bank-one-press.js']) { /* the page loads both: whether a rate is still asked lives in the first */
    const file = path.join(__dirname, '..', 'public', 'app', name);
    vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
  }
  const ask = (fn, item) => vm.runInContext(fn + '(' + JSON.stringify(item) + ')', box);
  return { post: (item) => ask('bnoCanPost', item), join: (item) => ask('bnoCanJoin', item) };
}
const line = (rest) => Object.assign({ rule: 'learned', event: { type: 'expense', class: 'fuel' }, entry: {} }, rest);
let pass = 0;
const t = (name, work) => { try { work(); pass++; console.log('  ok  ' + name); } catch (error) { process.exitCode = 1; console.log('  FAIL ' + name); } };

t('a line with its event and entry may go; with no entry, shut, or a like entry already in the books it may not', () => {
  const one = page();
  assert.deepStrictEqual([line(), line({ entry: null }), line({ state: 'closed' }), line({ near: [1] })].map(one.post), [true, false, false, false]);
});
t('something still asked of the person holds it; a hold the press itself answers does not', () => {
  const one = page();
  assert.deepStrictEqual([line({ needs: 'which_invoice' }), line({ blockers: ['needs_tick'] })].map(one.post), [false, true]);
});
t('a guess, a line held against its rule, a balance that does not follow and a move between own accounts never go with others', () => {
  const one = page();
  const held = [line({ rule: 'words', blockers: ['needs_tick'] }), line({ blockers: ['rule_check'] }), line({ blockers: ['balance_break'] }), line({ own: true })];
  assert.deepStrictEqual([one.join(line())].concat(held.map(one.join)), [true, false, false, false, false]);
});
t('several tax rates: a line that bears or may bear tax is not posted here; one known to bear none is; a shop not in tax is not held', () => {
  const two = page({ rates: 2 });
  assert.deepStrictEqual([two.post(line()), two.post(line({ tax: { kind: 'free' } })), two.post(line({ tax: { kind: 'free', tax_minor: 5 } }))], [false, true, false]);
  assert.strictEqual(page({ rates: 2, registered: false }).post(line()), true);
});
console.log(pass + ' passed');
