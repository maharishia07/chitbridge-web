'use strict';
// @type: unit
/**
 * bank-rule-leak-1217.test.cjs - bank rules never cross books (critic finding 1, P2b) and the rule-check dialog never ends in a lone Close (finding 3).
 * OWNS      (1) ONE device, an adviser seat: book A is opened and a rule taught; book B is opened: the rule is NOT proposed. The adviser's own session id stays the same in both
 *               (only CBBooksActing.current() changes), which is why the old key (cb_bankrec:<SESSION.entityId>) shared one list. The owner's own book still sees its rules, and leaving a
 *               client's book back to the owner's own shows the owner's list again. Rules stored before the fix under the adviser's own id are never read inside a client's book.
 *           (2) the sheet row of the bank dialog ("Add to your books", one line open) draws Use it anyway / Change / Back for a rule that only part fits, from the ONE ruleFitHtml
 * CALLED BY ci.yml (the unit checks): node e2e/bank-rule-leak-1217.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
const src = (rel) => fs.readFileSync(pub(rel), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

/* 1 - the device store: the real cap-bank.js key code and the real acting helper */
const bank = src('app/cap-bank.js');
const from = bank.indexOf('const bkbShop = () => {'), to = bank.indexOf('const bkbBy = () => {');
assert.ok(from > 0 && to > from, 'the device store block is found');
const store = {};
const sandbox = { console, BANK_PAGE: { acct: 'a1' }, SESSION: { entityId: 'ADVISER-OWN', name: 'Adviser' }, cbQuiet() {}, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } } };
sandbox.window = sandbox; sandbox.root = sandbox; vm.createContext(sandbox);
vm.runInContext(src('app/books-acting.js'), sandbox);
const words = src('app/device-id.js'), readFrom = words.indexOf('function parsedOr'); /* the page's ONE safe storage read, the real one */
vm.runInContext(words.slice(readFrom, words.indexOf('\n  }\n', words.indexOf('function cbStoreRead')) + 5) + '\nthis.cbStoreRead = cbStoreRead;', sandbox);
vm.runInContext(bank.slice(from, to) + '\nthis.bkbRules = bkbRules; this.bkbSave = bkbSave;', sandbox);
const rulesNow = () => { sandbox.BANK_PAGE.rules = null; return Array.from(sandbox.bkbRules()); }; /* the page forgets its memory copy at each statement load (cap-bank.js bankStoreLoad) */
const teach = (id) => { sandbox.BANK_PAGE.rules = null; sandbox.bkbSave('rules', sandbox.bkbRules().concat([{ id, has: 'CITY FUEL' }])); };
const Acting = sandbox.CBBooksActing;

teach('own-1'); /* the adviser's own book first (no context): the rules he taught before the fix sit under his own id */
assert.deepStrictEqual(rulesNow().map((r) => r.id), ['own-1']);
Acting.enter({ id: 'CLIENT-A', name: 'Client A' }, 'adviser', 'adviser_posts');
assert.deepStrictEqual(rulesNow(), [], 'the adviser\'s own rules are never used inside a client\'s book');
teach('a-1');
assert.deepStrictEqual(rulesNow().map((r) => r.id), ['a-1']);
Acting.enter({ id: 'CLIENT-B', name: 'Client B' }, 'adviser', 'adviser_posts');
assert.strictEqual(sandbox.SESSION.entityId, 'ADVISER-OWN', 'the session id did not move: only the acting context did');
assert.deepStrictEqual(rulesNow(), [], 'a rule taught in client A\'s book is not proposed in client B\'s book');
teach('b-1');
Acting.enter({ id: 'CLIENT-A', name: 'Client A' }, 'auditor', '');
assert.deepStrictEqual(rulesNow().map((r) => r.id), ['a-1'], 'back in A: A\'s rules only');
Acting.leave();
assert.deepStrictEqual(rulesNow().map((r) => r.id), ['own-1'], 'the owner\'s own book still sees its own rules');
ok('rules are per book: A then B on one device share nothing; the own book keeps its rules');
assert.ok(/CBBooksActing/.test(bank.slice(from, to)), 'the book comes from the acting helper');
ok('the key names the acting helper, not a copy');

/* 2 - the rule-check dialog on the sheet row */
globalThis.esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
globalThis.CBBankPreview = { looksLike: () => '', sentenceOf: () => '', dateText: (d) => d, NEEDS_WORDS: { rule_check: 'Your rule does not fully fit this line', needs_tick: 'Needs your tick' }, STATE_WORDS: {}, asWritten: () => '' };
require(pub('app/bank-preview-ui-parts.js'));
const UI = require(pub('app/bank-preview-ui.js'));
const item = { key: 'r1', state: 'proposed', ready: false, blockers: ['needs_tick', 'rule_check'], entry: { lines: [] }, event: { type: 'expense', class: '6350', tax_kind: 'taxable', paid_from: 'bank' }, why: 'only part of this line is what you taught', line: { narration: 'CITY FUEL 4420 BP', debit_minor: 8800, credit_minor: 0, date: '2026-12-03' } };
const controller = { view: () => ({ items: [item], results: {} }), resolveLine: () => ({ ok: true }), answered: () => false, only: () => 'r1' };
const host = { innerHTML: '', addEventListener() {}, querySelectorAll: () => [] };
const mounted = UI.mount({ host, controller: () => controller, only: () => 'r1', currency: 'AUD', country: 'AU', amountText: (m) => 'A$' + m, say() {}, changed() {} });
mounted.paint({ items: [item], results: {} });
['bd-rule-use', 'bd-rule-change', 'bd-rule-back'].forEach((id) => assert.ok(host.innerHTML.includes('data-testid="' + id + '"'), 'the sheet row has ' + id));
ok('the sheet row of a part-fit rule ends in Use it anyway, Change and Back');
console.log(ran + ' passed');
