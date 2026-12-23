'use strict';
// @type: unit
/**
 * bank-bulk.test.cjs - the auditor's bulk confirm (demo 23 Dec 2026): filter, select, check, add, through the ONE runner and the ONE post.
 *
 * OWNS      the proof that (1) the limit is whole minor units and STRICTLY less (60.00 is not under 60.00), a bad or negative limit filters nothing, (2) only money-out ordinary lines are offered (money in, a transfer, a locked month are not),
 *           (3) the words filter uses the engine's phrase, (4) the widened runner adds the ready lines, names the ones with a question or blocker and keeps counting after a bad line, never posting a line that is not settled,
 *           (5) the tax-invoice word 'held' goes only to lines the engine asks it of and only when the owner ticked, (6) the wiring: one post (bkshPostLine), widened bghRunYes, tick box and bar on the Needs you tab, one afterPost in a finally.
 * HAND FIGURES  PETROL 55.00, 44.00 and 60.00 (money out), filter under 60.00: 5500 and 4400 minor units are shown, 6000 is not; 10% GST included: 55.00 holds 5.00, 44.00 holds 4.00, total 99.00, tax 9.00, expense 90.00.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-bulk.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), assert = require('assert');
const app = (file) => path.join(__dirname, '..', 'public', 'app', file);
global.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.bkCur = () => 'AUD';
global.CBBankRecon = { phrase: (text) => String(text).toUpperCase().replace(/[^A-Z ]+/g, ' ').replace(/\s+/g, ' ').trim() };
const B = require(app('bank-bulk.js')), Y = require(app('bank-guess-yes.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const line = (key, narration, debit, extra) => Object.assign({ key, state: 'needs_you', line: { narration, debit_minor: debit, credit_minor: 0 } }, extra || {});
const items = [line('a', 'PETROL STATION 12', 5500), line('b', 'PETROL STATION 13', 4400), line('c', 'PETROL STATION 14', 6000), line('d', 'RENT', 132000), line('e', 'PETROL REFUND', 0, { line: { narration: 'PETROL REFUND', debit_minor: 0, credit_minor: 1000 } }), line('f', 'PETROL OLD', 3000, { state: 'closed' }), line('g', 'PETROL TO SAVINGS', 2000, { what: { kind: 'transfer' } })];

assert.strictEqual(B.bulkLimitMinor('60'), 6000);
assert.strictEqual(B.bulkLimitMinor('60.00'), 6000);
assert.strictEqual(B.bulkLimitMinor('60.5'), 6050);
['', 'abc', '-5', '0', '6,0'].forEach((bad) => assert.strictEqual(B.bulkLimitMinor(bad), null, bad));
ok('the limit is whole minor units in the statement currency; empty, text, negative and zero are no limit');

B.BULK.words = 'petrol'; B.BULK.limit = '60';
assert.deepStrictEqual(B.bulkShown(items).map((one) => one.key), ['a', 'b']);
B.BULK.limit = '';
assert.deepStrictEqual(B.bulkShown(items).map((one) => one.key), ['a', 'b', 'c']);
B.BULK.words = ''; B.BULK.limit = '60';
assert.deepStrictEqual(B.bulkShown(items).map((one) => one.key), ['a', 'b']);
ok('petrol under 60.00 shows 55.00 and 44.00 only: 60.00 is not under 60.00; money in, a locked month and a transfer are never offered');

const run = async (spec) => {
  const states = Object.assign({}, spec.states), posted = [], invoiced = [], calls = [];
  const deps = {
    item: (key) => ({ item: states[key] }), tier: () => 'likely', tick: () => {}, ledger: () => '',
    check: (d, key) => (states[key] ? { ok: true, item: states[key] } : { why: 'gone' }),
    prepare: (key) => { if (spec.held && states[key].needs === 'tax_invoice') { invoiced.push(key); states[key] = Object.assign({}, states[key], { needs: '', ready: true, blockers: [] }); } },
    settle: (d, key) => (states[key].ready && !(states[key].blockers || []).length ? { ok: true } : { why: 'open question' }),
    many: async (keys) => { calls.push(keys.slice()); posted.push(...keys); },
    done: (key) => (spec.failing === key ? { failed: 1 } : { added: 1 })
  };
  const res = await Y.bghRunYes(Object.keys(states), deps);
  return { res, posted, invoiced, calls };
};
(async () => {
  const states = { a: { ready: true, blockers: [] }, b: { ready: true, blockers: [] }, x: { ready: false, blockers: ['tax_kind'] }, y: { ready: false, blockers: [], needs: 'tax_invoice' } };
  let got = await run({ states });
  assert.deepStrictEqual(got.posted, ['a', 'b']);
  assert.strictEqual(got.calls.length, 1, 'the settled lines go in ONE post call, not one call each');
  assert.deepStrictEqual([got.res.added, got.res.failed, got.res.skipped.map((one) => one.key)], [2, 0, ['x', 'y']]);
  ok('the widened runner adds the ready lines and names the ones with a blocker or an open invoice question, posting nothing for them');
  got = await run({ states, held: true });
  assert.deepStrictEqual(got.invoiced, ['y']);
  assert.deepStrictEqual(got.posted, ['a', 'b', 'y']);
  ok("the word 'held' reaches only the line the engine asks it of, and only when the owner ticked the box; unticked, that line is left");
  got = await run({ states: { a: states.a, b: states.b, c: states.a }, failing: 'b' });
  assert.deepStrictEqual([got.posted, got.res.added, got.res.failed], [['a', 'b', 'c'], 2, 1]);
  ok('one line that fails to post does not stop the rest: it is counted as not added, the others are added');

  const src = (file) => fs.readFileSync(app(file), 'utf8');
  assert.ok(/many: bkshPostLine/.test(src('bank-bulk.js')) && /bghRunYes\(keys, bulkDeps\(\)\)/.test(src('bank-bulk.js')), 'the ONE post and the ONE runner');
  assert.ok(!/postReady|api\('booksEntry/.test(src('bank-bulk.js')), 'bank-bulk.js posts nothing itself');
  assert.ok(/resolveMany/.test(src('bank-bulk.js')) && /resolveMany: function/.test(src('bank-preview.js')), 'one projection for all the answers, not two per line');
  assert.ok(/deps\.check \|\| bghStillGuess/.test(src('bank-guess-yes.js')) && /deps\.settle \|\| bghSettled/.test(src('bank-guess-yes.js')), 'bghRunYes widened, not copied');
  assert.ok(/bulkTickHtml\(item\)/.test(src('bank-guess-tabs.js')) && /bulkBarHtml\(now\)/.test(src('bank-guess-tabs.js')));
  assert.ok(/finally \{\s*await bkshAfterPost\(\)/.test(src('bank-bulk.js')), 'the books are read once, in a finally');
  assert.ok(/confirmAsk\(/.test(src('bank-bulk.js')), 'the owner is asked with the count before anything is added');
    ok('wiring: one post, one runner (widened), tick box and bar on Needs you, one read after in a finally, confirm first');
  console.log(ran + ' checks passed');
})();
