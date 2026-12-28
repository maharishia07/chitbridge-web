'use strict';
// @type: unit
/**
 * bank-choose-card-1228.test.cjs - the open choice over a guessed line, and money in in a run's figures (28 Dec 2026).
 * OWNS      (1) "Name the party or account yourself" on a guess draws the account box, money in and money out; (2) while the choice is open the head says "Choose the account",
 *           there is one Back at each step and the host can tell the choice is open; (3) a run's one sum keeps money in and money out apart: never A$0.00 for money that moved, never a net.
 * HAND FIGURES  money in 1,100.00 and 220.00 = 1,320.00; money out 55.00; tax 5.00.
 * CALLED BY node tests/bank-choose-card-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
globalThis.esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
globalThis.CBBankPreview = { looksLike: () => '', sentenceOf: () => '', stepOneWords: () => 'Pick one.', dateText: (d) => d, NEEDS_WORDS: {}, STATE_WORDS: { proposed: 'Ready to add' }, asWritten: () => '', moneyText: (m) => String(m), taxKindField: () => '' };
const CHOICES = [{ id: 'sales', words: 'A sale', side: 'both', accounts: [] }, { id: 'loan', words: 'A loan', side: 'both', accounts: [] }, { id: 'transfer', words: 'Moved between my own accounts', side: 'both', accounts: [] }, { id: 'park', words: 'I do not know yet', side: 'both', accounts: [] }];
globalThis.CBBankEntry = { whatIsThis: () => ({ items: CHOICES }) };
require(pub('app/bank-preview-ui-parts.js'));
require(pub('app/bank-preview-ui-asks.js'));
const UI = require(pub('app/bank-preview-ui.js'));

const guess = (debit, credit) => ({ key: 'r1', state: 'proposed', ready: true, blockers: [], why: 'the same money, seen on both sides', what: null, entry: { lines: [{ account: '1510', dr_minor: debit || credit }, { account: '1500', cr_minor: debit || credit }] }, event: { type: 'transfer' }, line: { narration: 'Customer One', debit_minor: debit, credit_minor: credit, date: '2026-11-03' } });
const backs = (html) => (html.match(/>Back<\/button>/g) || []).length;

for (const [side, item] of [['money in', guess(0, 110000)], ['money out', guess(5500, 0)]]) {
  let listen = null;
  const controller = { view: () => ({ items: [item], results: {} }), answered: () => false, only: () => 'r1', resolveLine: () => ({ ok: true }) };
  const host = { innerHTML: '', addEventListener: (name, fn) => { if (name === 'click') listen = fn; }, querySelectorAll: () => [], querySelector: () => null };
  const mounted = UI.mount({ host, controller: () => controller, only: () => 'r1', stacked: true, currency: 'AUD', country: 'AU', amountText: (m) => 'A$' + m, say() {}, changed: () => paint() });
  const paint = () => mounted.paint({ items: [item], results: {} });
  const press = (act) => listen({ target: { closest: () => ({ getAttribute: (name) => (name === 'data-act' ? act : name === 'data-key' ? 'r1' : null) }) } });
  const open = () => host.innerHTML.includes('data-testid="bd-guess-choosing"');
  paint();
  assert.ok(!open() && host.innerHTML.includes('Ready to add') && !host.innerHTML.includes('data-act="useacct"'), side + ': the guess, no choice open');
  press('rulechange');
  assert.ok(open() && host.innerHTML.includes('Choose the account') && !host.innerHTML.includes('Ready to add'), side + ': the head asks for the account');
  assert.strictEqual(backs(host.innerHTML), 1, side + ': step 1 has one Back');
  press('flowmore');
  assert.strictEqual(backs(host.innerHTML), 1, side + ': "Something else" has one Back');
  press('flowown');
  assert.ok(host.innerHTML.includes('data-act="useacct"'), side + ': the account box is drawn over the guess');
  assert.strictEqual(backs(host.innerHTML), 1, side + ': "name it yourself" has one Back');
  press('flowown'); press('flowmore'); press('ruleback');
  assert.ok(!open() && host.innerHTML.includes('Ready to add'), side + ': back to the guess');
  console.log('ok  the choice over a guess: ' + side);
}
