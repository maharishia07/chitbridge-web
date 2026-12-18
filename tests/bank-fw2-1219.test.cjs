/* tests/bank-fw2-1219.test.cjs - walk 19 Dec FW2-01 (a) and FW2-02. Each check fails when its fix is undone.
 * FW2-02: a kept month while the newest file is unread is never offered "Sign off" (an unknown count is not "nothing to answer"); once read and at nil it signs off as before; an older kept month keeps today's rule.
 * FW2-01a (decided 19 Dec): an OUT line shows the cost card ('A cost of the business', engine id expense) beside the kinds; other_income stays out; an IN line never lists expense; the cost card is a fifth card so loan/refund keep their place.
 * HAND-COMPUTED fixtures.  OWNS the proof of bhnNext(unread), bhcUnreadMonth (bank-hub-card.js)    CARD 16-finance/bank-reconciliation */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const slice = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
const js = (value) => JSON.parse(JSON.stringify(value));
const hub = {}; vm.createContext(hub); vm.runInContext(app('bank-hub-next.js') + ';this.bhnNext = bhnNext;', hub);
const card = { bghPrimed: () => false }; vm.createContext(card); vm.runInContext(slice(app('bank-hub-card.js'), 'function bhcUnreadMonth', '/** the kept files') + ';this.f = bhcUnreadMonth;', card);
const parts = {}; vm.createContext(parts); vm.runInContext(slice(app('bank-preview-ui-parts.js'), 'function kindList', 'function kindChoices') + ';this.f = kindList;', Object.assign(parts, { guessKind: () => null }));
const asks = { CARDS_SHOWN: 4 }; vm.createContext(asks); vm.runInContext(slice(app('bank-preview-ui-asks.js'), 'function splitChoices', '/** the answers behind') + ';this.f = splitChoices;', asks);
const kept = [{ month: '2026-10', state: 'open', lapsed: false }], base = { rows: kept, files: 1, toAnswer: 0, guessed: 0, mayAdd: true };
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
ok('FW2-02: kept month, lines not read: "Check the lines", not "Sign off"', () => {
  const next = js(hub.bhnNext(Object.assign({}, base, { unread: '2026-10' })));
  assert.strictEqual(next.tab, 'needs'); assert.strictEqual(next.go, 'Check the lines'); assert.ok(!/Sign off/.test(next.words + next.go));
});
ok('FW2-02: read and nothing to answer: Sign off as before; no unread given: unchanged', () => {
  assert.strictEqual(js(hub.bhnNext(Object.assign({}, base, { unread: '' }))).go, 'Sign off 2026-10');
  assert.strictEqual(js(hub.bhnNext(base)).go, 'Sign off 2026-10');
});
ok('FW2-02: the newest file is unread: the first kept month (an older month of the same file, as in the walk) waits too; once read it signs off', () => {
  const rows = [{ month: '2026-10', state: 'open' }, { month: '2026-12', state: 'open' }];
  assert.strictEqual(js(hub.bhnNext(Object.assign({}, base, { rows, unread: '2026-12' }))).go, 'Check the lines');
  assert.strictEqual(js(hub.bhnNext(Object.assign({}, base, { rows, unread: '' }))).go, 'Sign off 2026-10');
});
ok('FW2-02: lines to answer still say Answer n lines (the unread rule never hides them)', () => assert.strictEqual(js(hub.bhnNext(Object.assign({}, base, { toAnswer: 8, unread: '2026-10' }))).go, 'Answer 8 lines'));
ok('FW2-02: bhcUnreadMonth: newest file of THIS account when the page has not read it; primed gives nothing; no file gives nothing', () => {
  const data = { files: [{ account_id: 'a', period_to: '2026-09-30' }, { account_id: 'a', period_to: '2026-10-31' }, { account_id: 'b', period_to: '2026-11-30' }] };
  assert.strictEqual(card.f(data, { account_id: 'a' }), '2026-10');
  assert.strictEqual(card.f({ files: [] }, { account_id: 'a' }), '');
  card.bghPrimed = () => true; assert.strictEqual(card.f(data, { account_id: 'a' }), ''); card.bghPrimed = () => false;
});
const choice = (id, side) => ({ id, side: side || 'out', words: id }), ids = (list) => js(list).map((c) => c.id);
const engineOut = [choice('expense'), choice('other_income', 'in'), choice('transfer', 'both'), choice('cash', 'both'), choice('tax_payment'), choice('loan_repaid'), choice('drawings'), choice('sales_return'), choice('park', 'both'), choice('loan_taken', 'in'), choice('card_settlement', 'in')];
ok('FW2-01a: an out line lists the cost card; an in line never does; other_income is out on both', () => {
  assert.deepStrictEqual(ids(parts.f({ line: { debit_minor: 88000 } }, engineOut)), ['expense', 'transfer', 'cash', 'tax_payment', 'loan_repaid', 'drawings', 'sales_return', 'park']);
  assert.ok(!ids(parts.f({ line: { credit_minor: 88000 } }, engineOut)).includes('expense'));
  assert.ok(!ids(parts.f({ line: { debit_minor: 1 } }, engineOut)).includes('other_income') && !ids(parts.f({ line: { credit_minor: 1 } }, engineOut)).includes('other_income'));
});
ok('FW2-01a: five cards with the cost card (loan repayment keeps its place, refund and drawings wait), four without', () => {
  assert.deepStrictEqual(ids(asks.f(parts.f({ line: { debit_minor: 1 } }, engineOut)).shown), ['expense', 'transfer', 'cash', 'tax_payment', 'loan_repaid']);
  assert.deepStrictEqual(ids(asks.f(parts.f({ line: { debit_minor: 1 } }, engineOut.slice(1))).shown), ['transfer', 'cash', 'tax_payment', 'loan_repaid']);
});
ok('FW2-01a: the cost card sends its tax kind with the account; any other card sends exactly what it did', () => {
  const ui = {}; vm.createContext(ui); vm.runInContext(slice(app('bank-preview-ui.js'), 'function kindAnswers', '/** what the buttons that only') + ';this.f = kindAnswers;', ui);
  assert.deepStrictEqual(js(ui.f('expense', 'rent', 'taxable')), { kind: 'expense', account: 'rent', tax_kind: 'taxable' });
  assert.deepStrictEqual(js(ui.f('expense', 'rent', '')), { kind: 'expense', account: 'rent' });
  assert.deepStrictEqual(js(ui.f('transfer', 'savings', 'taxable')), { kind: 'transfer', account: 'savings' });
});
console.log('\n' + pass + ' passed');
