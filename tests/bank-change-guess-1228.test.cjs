'use strict';
// @type: unit
/**
 * bank-change-guess-1228.test.cjs - Change on a guessed line asks the same as an unanswered line (the owner, 28 Dec 2026).
 * OWNS      four sorts of guess (kept from memory, your own rule, a pair guessed as a transfer, the bank's words): the card has a Change button; pressing it draws the choices with
 *           "Something else" and park in Suspense reachable; nothing is answered or posted by Change; Back shows the guess again; a choice answers this line only.
 * CALLED BY node tests/bank-change-guess-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
globalThis.esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
globalThis.CBBankPreview = { looksLike: () => '', sentenceOf: () => '', stepOneWords: () => 'Pick one.', dateText: (d) => d, NEEDS_WORDS: {}, STATE_WORDS: {}, asWritten: () => '', moneyText: (m) => String(m), taxKindField: () => '', oldestDueFirst: (bills) => bills, invoiceLead: () => '' };
const CHOICES = [{ id: 'expense', words: 'A business cost', side: 'out', accounts: [] }, { id: 'drawings', words: 'Money for the owner', side: 'out', accounts: [] }, { id: 'loan', words: 'A loan', side: 'out', accounts: [] },
  { id: 'transfer', words: 'Moved between my own accounts', side: 'both', accounts: [] }, { id: 'bank_fee', words: 'A bank charge', side: 'out', accounts: [] }, { id: 'tax', words: 'Tax paid', side: 'out', accounts: [] }, { id: 'park', words: 'I do not know yet', side: 'both', accounts: [] }];
globalThis.CBBankEntry = { whatIsThis: () => ({ items: CHOICES }) };
require(pub('app/bank-preview-ui-parts.js'));
require(pub('app/bank-preview-ui-asks.js'));
const UI = require(pub('app/bank-preview-ui.js'));

const SORTS = [['kept from memory', 'You answered a line with "STATIONERY" as sundry expense.'], ['your rule', 'your rule'], ['a pair guessed as a transfer', 'the same money, seen on both sides'], ['the bank\'s words', 'the line says STATIONERY']];
const guess = (why) => ({ key: 'r1', state: 'proposed', ready: true, blockers: [], why, what: null, entry: { lines: [{ account: '6190', dr_minor: 5000 }, { account: '1500', cr_minor: 5500 }] }, event: { type: 'expense' }, line: { narration: 'Stationery', debit_minor: 5500, credit_minor: 0, date: '2026-11-15' } });

for (const [sort, why] of SORTS) {
  const item = guess(why), answered = [];
  let listen = null, mine = false;
  const controller = { view: () => ({ items: [item], results: {} }), answered: () => mine, only: () => 'r1', resolveLine: (key, given) => { answered.push([key, given]); mine = true; return { ok: true }; }, changeAnswer: () => { mine = false; return { ok: true }; } };
  const host = { innerHTML: '', addEventListener: (name, fn) => { if (name === 'click') listen = fn; }, querySelectorAll: () => [], querySelector: () => null };
  const mounted = UI.mount({ host, controller: () => controller, only: () => 'r1', stacked: true, currency: 'AUD', country: 'AU', amountText: (m) => 'A$' + m, say() {}, changed: () => paint() });
  const paint = () => mounted.paint({ items: [item], results: {} });
  const press = (act, more) => listen({ target: { closest: () => ({ getAttribute: (name) => (name === 'data-act' ? act : name === 'data-key' ? 'r1' : (more || {})[name] || null) }) } });
  paint();
  assert.ok(host.innerHTML.includes('data-testid="bd-guess-change"'), sort + ': the guess has Change');
  press('rulechange');
  assert.ok(host.innerHTML.includes('data-testid="bd-flow"') && host.innerHTML.includes('What was it?') && host.innerHTML.includes('Something else'), sort + ': the same choices as an unanswered line');
  assert.ok(host.innerHTML.includes('data-testid="bd-guess-was"') && host.innerHTML.includes('data-testid="bd-guess-keep"'), sort + ': the guess is said first, with Back');
  press('flowmore');
  assert.ok(host.innerHTML.includes('data-testid="bd-pick-park"') && host.innerHTML.includes('Name the party or account yourself'), sort + ': park in Suspense and Name it yourself');
  assert.deepStrictEqual(answered, [], sort + ': Change answers nothing');
  press('ruleback');
  assert.ok(!host.innerHTML.includes('data-testid="bd-flow"') && host.innerHTML.includes('data-testid="bd-guess-change"'), sort + ': Back shows the guess again');
  press('rulechange');
  press('kind', { 'data-kind': 'drawings' });
  assert.strictEqual(answered.length, 1, sort + ': one choice, one answer');
  assert.strictEqual(answered[0][0], 'r1', sort + ': for this line');
  assert.ok(!host.innerHTML.includes('data-testid="bd-guess-was"'), sort + ': the choice replaced the guess');
  console.log('ok  Change on a guess: ' + sort);
}
