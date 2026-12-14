/* tests/bank-p1-web-1214.cases.cjs — ACC-510b · ACC-509b · FIN-26 (14 Dec 2026): the Bank statement screens' last P1 faults, each on the finding's own data.
 * HAND-COMPUTED  the finding's shop: AU, books start 14 Dec, a 5-line statement dated 3-7 Dec (in 1,550.00 · out 177.50, closing 1,372.50), so the five lines are before the books start.
 *   ACC-510b  the sentence "Nothing to answer. These 5 lines are before your books start (14 Dec 2026), so they belong in your opening balance." is drawn whole (a wrapping box, never the one-line nowrap box that cut it at 1366),
 *             the ONE door ("Enter the opening balance") stands beside it, and the Difference chip is not the loud (amber) one: the lines are no gap to chase.
 *   ACC-509b  a compact band never opens "Right account?" by itself, even when a fact differs: the facts sit behind that button in More (the rows come first); the phone's three figures share one row.
 *   FIN-26    "Ask the party" is not offered on a card settlement (nobody to ask); the heading "Bank reconciliation as at 7 Dec 2026" is on the trail's own line.
 * OWNS the stored proof of those three rows.   CARD 16-finance/bank-reconciliation */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').split('\r\n').join('\n');
const pick = (text, name) => { const at = text.indexOf('function ' + name + '('); assert.ok(at >= 0, name); return text.slice(at, text.indexOf('\n}\n', at) + 2); };
const root = { esc: (s) => String(s), tx: (s) => s, CBLabKit: { figure: (o) => '<div class="fig' + (o.loud ? ' loud' : '') + '">' + o.label + ' ' + o.value + '</div>' } };
const monthNames = () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
vm.runInNewContext(app('bank-band.js'), { globalThis: root, window: root, monthNames });
const band = root.CBBankBand, css = app('bank-band.css');
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
const SENTENCE = 'Nothing to answer. These 5 lines are before your books start (14 Dec 2026), so they belong in your opening balance.';
root.bankBeforeDoorHtml = (id) => '<button class="act bb-door" data-testid="' + id + '">Enter the opening balance</button>'; /* the host's hook (cap-bank-opening.js) */
const DOOR = root.bankBeforeDoorHtml('bank-finish-before-door');
const fact = (extra) => Object.assign({ tid: 'bank-finish', compact: true, account: 'Business bank account', from: '2026-12-03', to: '2026-12-07', count: 5, statement: 'A$1,372.50', books: 'A$0.00', difference: 'A$1,372.50', toGo: 0, total: 5, actions: '' }, extra || {});

ok('ACC-510b: the sentence is drawn whole in a wrapping box with its one door, and the chip is not the loud one', () => {
  const html = band.html(fact({ beforeWords: SENTENCE }));
  assert.ok(html.indexOf(SENTENCE) > 0, 'the sentence is whole');
  assert.ok(/class="bb-go bb-go-note"/.test(html), 'the sentence box is the wrapping one');
  assert.ok(html.indexOf(DOOR) > html.indexOf(SENTENCE), 'the door stands after the sentence');
  assert.strictEqual((html.match(/before-door/g) || []).length, 1, 'ONE door');
  assert.ok(!/fig loud">Difference/.test(html), 'the Difference chip is not loud');
});
ok('ACC-510b: a statement with lines to answer keeps the one-line sentence and the loud chip', () => {
  const html = band.html(fact({ toGo: 3, total: 5 }));
  assert.ok(/class="bb-go"/.test(html) && !/bb-go-note/.test(html) && !/before-door/.test(html));
  assert.ok(/fig loud">Difference/.test(html));
});
ok('ACC-510b: the stylesheet lets the note wrap and gives it its own row', () => {
  assert.ok(/\.bb-go\.bb-go-note\{[^}]*white-space:normal/.test(css), 'the note wraps');
  assert.ok(/\.bb-row2 \.bb-gorow:has\(\.bb-go-note\)\{flex:1 1 100%\}/.test(css), 'its own row');
});
ok('ACC-510b: the door goes to the existing Opening balances page, with the bank row filled when the statement offers a figure (no new flow)', () => {
  const opening = app('cap-bank-opening.js');
  const calls = [];
  const ctx = { bankBeforeStartWords: () => SENTENCE, bkbReadOnly: () => false, bkbE: (s) => s, tx: (s) => s, bankOpeningFacts: () => ({ offer: { minor: 1 } }), bankOpeningUse: () => calls.push('use'), bkTab: (t) => calls.push('tab:' + t) };
  vm.createContext(ctx);
  vm.runInContext(pick(opening, 'bankReviewButton') + pick(opening, 'bankBeforeDoorHtml') + pick(opening, 'bankBeforeDoor') + 'this.api = { bankBeforeDoorHtml, bankBeforeDoor };', ctx);
  assert.ok(/bank-before-door/.test(ctx.api.bankBeforeDoorHtml('bank-before-door')) && /Enter the opening balance/.test(ctx.api.bankBeforeDoorHtml('bank-before-door')));
  ctx.api.bankBeforeDoor();
  ctx.bankOpeningFacts = () => null;
  ctx.api.bankBeforeDoor();
  assert.deepStrictEqual(calls, ['use', 'tab:opening']);
  ctx.bankBeforeStartWords = () => '';
  assert.strictEqual(ctx.api.bankBeforeDoorHtml('x'), '', 'no door when nothing is before the start');
  ctx.bankBeforeStartWords = () => SENTENCE; ctx.bkbReadOnly = () => true;
  assert.strictEqual(ctx.api.bankBeforeDoorHtml('x'), '', 'a reader who may not act gets none');
});
ok('ACC-509b: a compact band keeps the facts folded even when one differs; the toggle in More says so in words and starts closed', () => {
  const right = [{ id: 'open', state: 'bad', text: 'Opening A$100,000.00 differs from your books (A$87,320.00)' }, { id: 'cur', state: 'ok', text: 'Currency AUD' }];
  const html = band.html(fact({ right, actions: band.RIGHT_SLOT }));
  assert.ok(/class="bb-right bb-has-bad" hidden/.test(html), 'the facts panel is folded');
  assert.ok(/aria-expanded="false"[^>]*data-testid="bank-finish-toggle"|data-testid="bank-finish-toggle"/.test(html));
  assert.ok(/Right account\? ✓ 1 · ✕ 1/.test(html), 'the button says what it holds, in words and marks');
  assert.ok(/data-bb-toggle aria-expanded="false"/.test(html), 'closed to start');
});
ok('ACC-509b: on a phone the three figures share one row and the totals take one small line', () => {
  assert.ok(/\.bb-row2 \.bb-tiles\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\);gap:4px\}/.test(css), 'three figures in one row');
  assert.ok(/\.bb-head \.bb-totals\{flex-basis:100%;font-size:12px\}/.test(css), 'the totals are one small line');
});
ok('FIN-26: no "Ask the party" on a card settlement, still on a payment from a party', () => {
  const rows = app('cap-bank-rows.js');
  const ctx = { BANK_PAGE: { rail: { parties: [{ party_id: 'p' }] } } };
  vm.createContext(ctx);
  vm.runInContext('const bankLineHasParty = ' + rows.slice(rows.indexOf('const bankLineHasParty = ') + 'const bankLineHasParty = '.length, rows.indexOf('\n', rows.indexOf('const bankLineHasParty = '))) + 'this.has = bankLineHasParty;', ctx);
  assert.strictEqual(ctx.has({ sugg: { what: { kind: 'card_settlement' }, event: { type: 'contra' } } }), false, 'card settlement');
  assert.strictEqual(ctx.has({ sugg: { event: { type: 'contra', to: 'bank' } } }), false, 'a transfer between own ledgers');
  assert.strictEqual(ctx.has({ sugg: { event: { type: 'payment_received' } } }), true, 'a customer paid');
  assert.strictEqual(ctx.has({ sugg: null }), true, 'no suggestion yet: the row keeps its button');
  assert.ok(/when: \(r\) => \(r\.status === 'bank-only'[^\n]*&& bankLineHasParty\(r\)/.test(rows), 'the Ask action reads it');
});
ok('FIN-26: the heading "Bank reconciliation as at <the last day>" is on the trail, once', () => {
  const home = app('cap-bank-home.js');
  const ctx = { BANK_PAGE: { parsed: { to: '2026-12-07' } }, bkhE: (s) => s, txf: (s, v) => s.replace('{d}', v.d), bkDate: () => '7 Dec 2026' };
  vm.createContext(ctx);
  vm.runInContext(pick(home, 'bankAsAtHtml') + 'this.f = bankAsAtHtml;', ctx);
  assert.ok(/Bank reconciliation as at 7 Dec 2026/.test(ctx.f()) && /bank-home-asat/.test(ctx.f()));
  ctx.BANK_PAGE.parsed = null;
  assert.strictEqual(ctx.f(), '');
  assert.ok(/bankAsAtHtml\(\) \+ '<\/nav>'/.test(home), 'the trail carries it');
});
console.log('bank-p1-web-1214: ' + pass + ' passed');
