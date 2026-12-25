/* tests/msc-001-dues-group-head.test.cjs: MSC-001 (money standard, class A). The Parties/Dues group head "N parties · owes X" is the SERVER's whole-set head
 * (GET /dues side_groups { rcv, cadv, adv, pay } → { count, total_minor }), never summed in the browser. A list narrowed by a filter or a search says "n of m parties" and no money.
 * HAND CASE (INR): To collect: A owes 100.00 + B owes 50.00 = 150.00 (2 parties) · To pay: C is owed 30.00 by the shop = -30.00 (1) · Advance paid: D paid ahead 20.00 = +20.00 (1).
 * The server figures are the answer's; the shown rows below are chosen so the page's own sum would DIFFER (a search narrowed To collect to A alone: 100.00, not 150.00).
 * CI / a booked box only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
function part(name) {
  const at = src.indexOf('function ' + name + '(');
  assert.ok(at >= 0, 'found ' + name);
  return src.slice(at, src.indexOf('\n}\n', at) + 3);
}
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + String(e.message).split('\n')[0]); } };
/* the real money engine and the page's money helper (cap-books reads its sums through CBUiMoney.wholeOp / sumMinor) */
function realMoneyUi() {
  globalThis.window = globalThis; globalThis.ui = { words: (english) => english, escape: (text) => text, style() {} }; globalThis.CBLocale = { number: () => '1' };
  globalThis.CBMoney = require('../public/engine/money.js');
  vm.runInThisContext(fs.readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'ui-field.js'), 'utf8'));
  vm.runInThisContext(fs.readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'ui-money.js'), 'utf8'));
  return vm.runInThisContext('CBUiMoney');
}
function world(raw) {
  const ctx = { CBUiMoney: realMoneyUi(), tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]), txn: (one, many, n) => String(n === 1 ? one : many).replace('{count}', n),
    bkOwes: (minor) => 'owes ' + (minor / 100).toFixed(2), bkDuesSide: (p) => (p.side === 'supplier' ? 'pay' : 'rcv'), bkDuesHeldWords: () => '' /* the held part of the pay side: its own test, said-words-1225 */, bkDuesAdvance: (p) => p.side === 'supplier' && p.balance_minor > 0, BK: { duesRaw: raw } };
  vm.createContext(ctx);
  vm.runInContext(part('bkDuesServerHead') + part('bkDuesGroup'), ctx);
  return vm.runInContext('bkDuesGroup("INR")', ctx);
}
const A = { party_id: 'a', balance_minor: 10000, side: 'customer' }, B = { party_id: 'b', balance_minor: 5000, side: 'customer' };
const C = { party_id: 'c', balance_minor: -3000, side: 'supplier' }, D = { party_id: 'd', balance_minor: 2000, side: 'supplier' };
const SERVER = { side_groups: { rcv: { count: 2, total_minor: 15000 }, cadv: { count: 0, total_minor: 0 }, adv: { count: 1, total_minor: 2000 }, pay: { count: 1, total_minor: -3000 } } };

t('the whole list: each head is the server\'s count and figure (2 parties 150.00 · 1 party -30.00 · 1 party 20.00)', () => {
  const group = world(SERVER);
  assert.strictEqual(group.fig([A, B], 'side', 'rcv'), '2 parties · owes 150.00');
  assert.strictEqual(group.fig([C], 'side', 'pay'), '1 party · owes -30.00');
  assert.strictEqual(group.fig([D], 'side', 'adv'), '1 party · owes 20.00');
});
t('a narrowed list (a search kept A only): "1 of 2 parties", no money figure of the browser\'s own (its sum would say 100.00)', () => {
  const said = world(SERVER).fig([A], 'side', 'rcv');
  assert.strictEqual(said, '1 of 2 parties');
  assert.ok(!/100\.00/.test(said));
});
t('the server head is used even when the shown rows carry other balances (it is the whole set\'s, not the rows\')', () => {
  assert.strictEqual(world(SERVER).fig([{ party_id: 'a', balance_minor: 1, side: 'customer' }, B], 'side', 'rcv'), '2 parties · owes 150.00');
});
t('an older api (no side_groups) or a hidden one (null) keeps the old line: the rows\' own count and sum', () => {
  assert.strictEqual(world({}).fig([A, B], 'side', 'rcv'), '2 parties · owes 150.00');
  assert.strictEqual(world({ side_groups: null }).fig([A], 'side', 'rcv'), '1 party · owes 100.00');
  assert.strictEqual(world(null).fig([A], 'side', 'rcv'), '1 party · owes 100.00');
});
t('an api from before the paid-ahead head (side_groups with rcv, adv, pay and no cadv) is not believed: its To collect still counts a customer in credit, so the page uses the rows\' own count and sum', () => {
  const OLD = { side_groups: { rcv: { count: 2, total_minor: 15000 }, adv: { count: 1, total_minor: 2000 }, pay: { count: 1, total_minor: -3000 } } };
  assert.strictEqual(world(OLD).fig([A], 'side', 'rcv'), '1 party · owes 100.00');
});
t('a Dues read the api refuses is painted by the ONE failure card (scrErr: the code and the words), not a private sentence', () => {
  const at = src.indexOf('async function bkDues(body, onlySide)'), body = src.slice(at, src.indexOf('\n}\n', at));
  assert.ok(/body\.innerHTML = scrErr\(failure, /.test(body) && !/bkErr\(failure\)/.test(body));
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
