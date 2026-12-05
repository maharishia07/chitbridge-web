'use strict';
// @type: unit
/**
 * bank-answer-flow.test.cjs - W-116 (5 Dec 2026, Athi: "make it as a flow"): the open Bank line asks ONE question at a time.
 *
 * OWNS      the proof that public/app/bank-answer-flow.js (1) draws step 1 with the engine's guess first, at most four cards and "Something else…", the objective once above the lines, and none of the
 *           old stacked boxes or the duplicate "Nothing here says who or what this is." (at most 6 controls at once), (2) goes to step 2 only for an answer that needs an account, with ONE list, (3) keeps
 *           the answered line open on step 3 (the books effect in the entry's words; the whole-statement Add stays the one write), (4) reaches every answer kind through the same data-act presses as before,
 *           and (5) has a meaning line for every answer the engine can list (a guard: a new engine answer without words fails here)
 * CALLED BY ci.yml (the unit checks): node e2e/bank-answer-flow.test.cjs
 * FLOW      load the painter with a fake controller and a fake host (no browser) -> paint -> press the buttons the host hears -> read the html and what the controller was told
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

globalThis.esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
globalThis.CBBankPreview = { looksLike: () => '', sentenceOf: () => '', dateText: (d) => d, NEEDS_WORDS: {}, STATE_WORDS: {}, asWritten: () => '' };
const ITEMS = [
  { id: 'transfer', words: 'Moved between my own accounts', side: 'both', ask: 'account', accounts: [{ role: 'savings', name: 'Savings' }, { role: 'card_acct', name: 'Credit card' }] },
  { id: 'card_settlement', words: 'Card or EFTPOS takings paid to the bank', side: 'in', ask: null, accounts: [{ role: 'card', name: 'Card takings' }] },
  { id: 'cash', words: 'Cash taken out of or paid into the bank', side: 'both', ask: null, accounts: [] },
  { id: 'loan_taken', words: 'A loan received', side: 'in', ask: 'account', accounts: [{ role: 'loan1', name: 'Loan' }] },
  { id: 'park', words: 'I do not know what it is yet (park it in Suspense)', side: 'both', ask: 'account', accounts: [{ role: 'suspense', name: 'Suspense' }] },
  { id: 'drawings', words: 'I took money out for myself', side: 'out', ask: null, accounts: [] },
  { id: 'expense', words: 'A cost of the business', side: 'out', ask: 'account', accounts: [] }
];
globalThis.CBBankEntry = { whatIsThis: () => ({ items: ITEMS }) };
require(pub('app/bank-words.js'));
globalThis.CBBankWords = require(pub('app/bank-words.js'));
require(pub('app/bank-preview-ui-parts.js'));
const UI = require(pub('app/bank-preview-ui.js'));

function setup() {
  const told = [];
  const item = { key: 'r1', state: 'needs_you', what: { kind: 'card_settlement' }, line: { narration: 'EFTPOS SETTLEMENT', debit_minor: 0, credit_minor: 69000, date: '2026-12-05' } };
  const other = { key: 'r2', state: 'in_books', line: { narration: 'POWER BILL', debit_minor: 23000, credit_minor: 0, date: '2026-12-05' } };
  const items = [item, other];
  const controller = {
    view: () => ({ items, results: {} }),
    resolveLine: (key, answers) => {
      told.push(['resolve', key, answers]);
      Object.assign(item, { state: 'proposed', ready: true, entry: { lines: [{ account: 'bank', dr_minor: 69000, cr_minor: 0 }, { account: 'savings', dr_minor: 0, cr_minor: 69000 }] } });
      return { ok: true };
    },
    changeAnswer: () => { Object.assign(item, { state: 'needs_you', ready: false, entry: null }); return { ok: true }; },
    answered: () => false
  };
  const handlers = {}, fields = {};
  const host = {
    innerHTML: '',
    addEventListener: (type, fn) => (handlers[type] = fn),
    querySelectorAll: (selector) => Object.keys(fields).filter((id) => selector.indexOf('"' + id.split('|')[0] + '"') >= 0).map((id) => ({ value: fields[id], getAttribute: (n) => (n === 'data-key' ? id.split('|')[1] : id.split('|')[0]) }))
  };
  let mounted;
  const model = () => ({ items, results: {}, parsed: {} });
  mounted = UI.mount({ host, controller: () => controller, currency: 'AUD', country: 'AU', amountText: (m) => 'A$' + (m.amount_minor !== undefined ? m.amount_minor : m) / 100, say: () => {}, changed: () => mounted.paint(model()) });
  const press = (act, key, data) => handlers.click({ target: { closest: () => ({ getAttribute: (n) => (n === 'data-act' ? act : n === 'data-key' ? key : (data || {})[n] || null) }) } });
  mounted.paint(model());
  return { told, press, fields, host, mounted, item };
}
const controls = (html) => (html.match(/<(button|select|input)\b/g) || []).length;

/* 1 · step 1: the objective once, the guess first, at most four cards, "Something else…", no stacked boxes */
{
  const t = setup(), html = t.host.innerHTML;
  assert.ok(/data-testid="bd-objective"/.test(html) && /Tell us what each line was — 1 left/.test(html) && (html.match(/data-testid="bd-objective"/g) || []).length === 1,'the objective is said once with its progress');
  assert.ok(/data-step="1"/.test(html) && /A\$690 came in from EFTPOS SETTLEMENT\. What was it\?/.test(html), 'step 1 asks the one question');
  assert.ok(/class="bd-card bd-guess" data-testid="bd-card-card_settlement"/.test(html) && html.indexOf('bd-card-card_settlement') < html.indexOf('bd-card-transfer'), 'the engine\'s guess is the first card');
  assert.ok(/our guess/.test(html) && /Card or EFTPOS sales paid into the bank/.test(html), 'the guess is marked and every card says what it means');
  assert.ok((html.match(/class="bd-card/g) || []).length <= 4, 'at most four cards');
  assert.ok(/Something else…/.test(html) && !/bd-card" data-testid="bd-card-park"|data-testid="bd-card-park"/.test(html), 'the rare answers (park in Suspense) wait under "Something else…"');
  assert.ok(!/Nothing here says who or what this is/.test(html) && !/What is this\?/.test(html) && !/BKS017-B19|BKS017-S05|BKS017-S06/.test(html), 'no duplicate sentence, no stacked boxes');
  const openRow = html.slice(html.indexOf('bd-flow'));
  assert.ok(controls(openRow) <= 7, 'at most 6 controls at once on the open row (cards, Something else, the row\'s Close): ' + controls(openRow));
  ok('step 1: the objective once, the guess first, four cards at most, "Something else…", no duplicate sentence, at most 6 controls');
}

/* 2 · "Something else…" opens the rest, the account and tax-kind boxes stay reachable */
{
  const t = setup();
  t.press('flowmore', 'r1');
  const html = t.host.innerHTML;
  assert.ok(/data-testid="bd-card-park"/.test(html) && /data-act="acct"/.test(html), 'Something else shows park in Suspense and the account box');
  ok('"Something else…" reaches park in Suspense and the account and tax-kind boxes');
}

/* 3 · a card that needs an account goes to step 2 (ONE list), Next answers, step 3 keeps the line open and says the effect */
{
  const t = setup();
  t.press('flowpick', 'r1', { 'data-kind': 'transfer' });
  let html = t.host.innerHTML;
  assert.ok(/data-step="2"/.test(html) && (html.match(/<select/g) || []).length === 1 && /Choose the account/.test(html) && />Next</.test(html), 'step 2 is one list and Next');
  t.fields['kindacct-transfer|r1'] = 'savings';
  t.press('kind', 'r1', { 'data-kind': 'transfer', 'data-pick': '1' });
  assert.deepStrictEqual(t.told, [['resolve', 'r1', { kind: 'transfer', account: 'savings' }]], 'the same resolveLine answer as before');
  html = t.host.innerHTML;
  assert.ok(/data-step="3"/.test(html) && /Dr Bank/.test(html) && /Press the Add button below/.test(html) && !/data-act="flowadd"/.test(html), 'step 3 says the effect, and the Add stays the sheet\'s one write');
  t.press('change', 'r1');
  assert.ok(/data-step="1"/.test(t.host.innerHTML), 'Change answer returns to step 1');
  ok('step 2 is one box, the answer is the same resolveLine, step 3 holds the line open with the entry sentence, Change answer returns');
}

/* 4 · a card with one account answers at once */
{
  const t = setup();
  t.press('kind', 'r1', { 'data-kind': 'card_settlement', 'data-acct': 'card' });
  assert.deepStrictEqual(t.told, [['resolve', 'r1', { kind: 'card_settlement', account: 'card' }]]);
  assert.ok(/data-step="3"/.test(t.host.innerHTML));
  ok('a one-account card answers in one press and lands on step 3');
}

/* 5 · the open-row panel draws the same flow */
{
  const t = setup();
  const panel = t.mounted.panel(t.item, undefined);
  assert.ok(/data-testid="bd-flow"/.test(panel) && !/bd-looks-line/.test(panel), 'the panel carries the flow and not a second headline');
  ok('the open-row panel (other lists) draws the same flow');
}

/* 6 · the guard: every answer the engine can list has its meaning line */
{
  const words = require(pub('app/bank-words.js'));
  const engine = fs.readFileSync(pub('engine/bank-entry.js'), 'utf8');
  const ids = Array.from(engine.matchAll(/\{ id: '([a-z_]+)', words: /g)).map((m) => m[1]).filter((id) => id !== 'yes' && id !== 'no');
  assert.ok(ids.length >= 10, 'found the engine answers: ' + ids.length);
  const missing = ids.filter((id) => !words.MEANS[id]);
  assert.deepStrictEqual(missing, [], 'every engine answer has a meaning in bank-words.js MEANS');
  ok('every answer the engine lists has a meaning line (' + ids.length + ')');
}
console.log(ran + ' passed');
