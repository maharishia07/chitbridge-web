'use strict';
// @type: unit
/**
 * bank-guess-tiers.test.cjs - bank flow slice 2 (17 Dec 2026), items 1, 2 and 4: the tier of each line, the groups of lines that say the same, the counts on the tabs, the one Yes and Ask me later.
 *
 * OWNS      the proof that (1) a line the engine flags sure is Sure, a proposed line held only by the tick is Likely, a line with another question (tax invoice) or no entry Needs you, a line the books hold is "Already in your books" and never offered
 *           (2) two lines with the same words, side and ledger are ONE group, (3) the tab counts are lines: 1 sure, 2 likely, 3 guessed, 2 needs, 1 done, 6 all (4) a Yes ticks and posts a Likely line, posts a Sure line without a tick, SKIPS a line whose question stays open or whose ledger moved, never posts a line already in the books
 *           (5) Ask me later is kept per account and toggles back
 * HAND FIGURES  six made-up lines: s1 (sure, +5000), l1 and l2 (SHELL FUEL 11 and 12, out, ledger 6100, tick only), l3 (tick + tax_invoice), n1 (no entry), d1 (in books). Counts are by hand, not computed from the code under test.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-guess-tiers.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const assert = require('assert'), path = require('path');
const app = (name) => require(path.join(__dirname, '..', 'public', 'app', name));
const T = app('bank-guess-tiers.js'), Y = app('bank-guess-yes.js');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const mk = (key, state, blockers, event, narration, side) => ({ key, ref: key, i: ran, state, blockers, entry: state === 'proposed' ? {} : null, event, line: side === 'out' ? { narration, debit_minor: 1250 } : { narration, credit_minor: 5000 } });
const items = [
  mk('s1', 'proposed', [], { type: 'payment_received', party: 'c1' }, 'ACME PTY 123', 'in'),
  mk('l1', 'proposed', ['needs_tick'], { type: 'expense', class: '6100' }, 'SHELL FUEL 11', 'out'),
  mk('l2', 'proposed', ['needs_tick'], { type: 'expense', class: '6100' }, 'SHELL FUEL 12', 'out'),
  mk('l3', 'proposed', ['needs_tick', 'tax_invoice'], { type: 'expense', class: '6100' }, 'SHELL FUEL 13', 'out'),
  mk('n1', 'needs_you', ['needs_answer'], null, 'UNKNOWN 9', 'out'),
  mk('d1', 'in_books', [], null, 'OLD LINE', 'out')
];
const phrase = (words) => String(words || '').toUpperCase().split(/[^A-Z0-9&]+/).filter((one) => one && !/[0-9]/.test(one)).join(' ');
const sureOf = (item) => item.key === 's1';
const groups = T.bgtGroupsOf(items, {}, phrase, sureOf);
assert.deepStrictEqual(Object.keys(groups), ['sure', 'likely', 'needs', 'done']);
assert.strictEqual(groups.likely.length, 1);
assert.deepStrictEqual(groups.likely[0].keys, ['l1', 'l2']);
ok('two lines with the same words, side and ledger are ONE Likely group; the tax-invoice line is not in it');
assert.deepStrictEqual(T.bgtCountsOf(groups), { sure: 1, likely: 2, guessed: 3, needs: 2, done: 1, all: 6 });
ok('counts on the tabs are lines: 1 sure 2 likely 3 guessed 2 needs 1 done 6 all');
assert.strictEqual(T.bgtTierOf(items[5], {}, sureOf), 'done');
assert.strictEqual(T.bgtTierOf(items[1], { ok: true }, sureOf), 'done');
assert.strictEqual(T.bgtTierOf(Object.assign({}, items[1], { closed: { words: 'closed' } }), undefined, sureOf), 'needs');
ok('a line in the books or just added is done; a line in a closed month needs you');
assert.strictEqual(T.bgtReasonOf({ source: { narration: 'your books: 4 of 5' }, why: 'x' }), 'your books: 4 of 5');
assert.strictEqual(T.bgtReasonOf({ why: 'the words match' }), 'the words match');
ok('the reason is the rule source, else the engine reason');
global.txf = (t, b) => t.replace(/\{(\w+)\}/g, (_, k) => b[k]);
global.tx = (t) => t;
const deps = (state, log) => ({
  item: (key) => ({ item: state[key], result: undefined }),
  tier: (item, result) => T.bgtTierOf(item, result, sureOf),
  ledger: T.bgtLedgerOf,
  tick: (key) => { log.push('tick ' + key); if (state[key].blockers.join() === 'needs_tick') state[key] = Object.assign({}, state[key], { blockers: [] }); },
  post: async (key) => { log.push('post ' + key); return { added: 1, failed: 0 }; }
});
(async () => {
  const state = {}, log = [];
  items.forEach((one) => (state[one.key] = one));
  const res = await Y.bghRunYes(['s1', 'l1', 'l2', 'l3', 'd1'], deps(state, log));
  assert.deepStrictEqual(log, ['post s1', 'tick l1', 'post l1', 'tick l2', 'post l2']);
  assert.strictEqual(res.added, 3);
  assert.deepStrictEqual(res.skipped.map((one) => one.key), ['l3', 'd1']);
  ok('Yes posts the sure line with no tick, ticks then posts each likely line in order, skips the tax-invoice line without ticking it and never touches the line in the books');
  const moved = { l1: items[1] }, log2 = [], base = deps(moved, log2);
  base.tick = (key) => { log2.push('tick'); moved[key] = Object.assign({}, moved[key], { blockers: [], event: { type: 'expense', class: '6200' } }); };
  const res2 = await Y.bghRunYes(['l1'], base);
  assert.deepStrictEqual(log2, ['tick']);
  assert.strictEqual(res2.added, 0);
  assert.strictEqual(res2.skipped.length, 1);
  ok('a line whose ledger moved after the tick is not posted');
  assert.strictEqual(Y.bghYesOf(res), '3 added to your books. 2 left for you.');
  ok('the words say 3 added and 2 left');
  const store = { m: {}, getItem(k) { return this.m[k] || null; }, setItem(k, v) { this.m[k] = v; } };
  assert.ok(T.bgtLaterToggle(store, '1100', 'l1').has('l1'));
  assert.ok(!T.bgtLaterSet(store, '2200').has('l1'));
  assert.ok(!T.bgtLaterToggle(store, '1100', 'l1').has('l1'));
  ok('Ask me later is kept per account and toggles back');
  console.log(ran + ' checks');
})().catch((failure) => { console.error(failure); process.exit(1); });
