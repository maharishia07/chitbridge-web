'use strict';
// @type: unit
/**
 * bank-answer-flow.test.cjs - W-116 (5 Dec 2026, the owner: "make it as a flow"): the open Bank line asks ONE question at a time.
 *
 * OWNS      the proof that public/app/bank-answer-flow.js (1) draws step 1 with the engine's guess first, at most four cards and "Something else…", the objective once above the lines, and none of the
 *           old stacked boxes or the duplicate "Nothing here says who or what this is." (at most 6 controls at once, Ask · Add missing · Note not among them), (1b) puts those three and a short ranked list behind ONE "Something else…" and the party and account boxes behind one more step (W-116b: at most 8 controls on any step, counted here, failing if it grows back), (2) goes to step 2 only for an answer that needs an account, with ONE list, (3) keeps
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
globalThis.CBBankPreview = { looksLike: () => '', sentenceOf: () => '', dateText: (d) => d, oldestDueFirst: (list) => list, invoiceLead: () => '', stepOneWords: () => 'Pick one. Nothing is chosen for you.', taxKindField: () => '', NEEDS_WORDS: {}, STATE_WORDS: {}, asWritten: () => '' };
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
globalThis.CBBankWords = require(pub('app/bank-words.js'));
require(pub('app/bank-preview-ui-parts.js'));
const UI = require(pub('app/bank-preview-ui.js'));

const LINE_ACTIONS = [{ id: 'ask', label: 'Ask the party', tid: 'bank-ask' }, { id: 'add', label: 'Add missing', tid: 'bank-add' }, { id: 'note', label: 'Note', tid: 'bank-note' }];
function setup(extra) {
  const told = [];
  const item = { key: 'r1', state: 'needs_you', what: Object.assign({ kind: 'card_settlement', word: 'EFTPOS' }, extra && extra.what), line: { narration: 'EFTPOS SETTLEMENT', debit_minor: 0, credit_minor: 69000, date: '2026-12-05' } };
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
  const acted = [];
  mounted = UI.mount({ ...(extra || {}), lineActions: () => LINE_ACTIONS, lineAct: (key, id) => acted.push([key, id]), host, controller: () => controller, currency: 'AUD', country: 'AU', amountText: (m) => 'A$' + (m.amount_minor !== undefined ? m.amount_minor : m) / 100, say: () => {}, changed: () => mounted.paint(model()) });
  const press = (act, key, data) => handlers.click({ target: { closest: () => ({ getAttribute: (n) => (n === 'data-act' ? act : n === 'data-key' ? key : (data || {})[n] || null) }) } });
  mounted.paint(model());
  return { told, press, fields, host, mounted, item, acted, controller };
}
const controls = (html) => (html.match(/<(button|select|input)\b/g) || []).length;

/* 1 · step 1: the objective once, the guess first, at most four cards, "Something else…", no stacked boxes */
{
  const t = setup(), html = t.host.innerHTML;
  assert.ok(/data-testid="bd-objective"/.test(html) && /Tell us what each line was — 1 left/.test(html) && (html.match(/data-testid="bd-objective"/g) || []).length === 1,'the objective is said once with its progress');
  assert.ok(/data-step="1"/.test(html) && /data-testid="bd-bigamt">A\$690/.test(html) && /came in · [^<]*EFTPOS SETTLEMENT/.test(html) && /<p class="bd-flow-q">What was it\?<\/p>/.test(html), 'step 1 asks the one question');
  assert.ok(/class="bd-pick bd-guess" data-testid="bd-pick-card_settlement"/.test(html) && html.indexOf('bd-pick-card_settlement') < html.indexOf('bd-pick-transfer'), 'the engine\'s guess is the first card');
  assert.ok(/our guess/.test(html) && /Card or EFTPOS sales paid into the bank/.test(html), 'the guess is marked and every card says what it means');
  assert.ok((html.match(/class="bd-pick[ "]/g) || []).length <= 4, 'at most four cards');
  assert.ok(/Something else…/.test(html) && !/data-testid="bd-pick-park"/.test(html), 'the rare answers (park in Suspense) wait under "Something else…"');
  assert.ok(!/Nothing here says who or what this is/.test(html) && !/What is this\?/.test(html) && !/BKS017-B19|BKS017-S05|BKS017-S06/.test(html), 'no duplicate sentence, no stacked boxes');
  const openRow = html.slice(html.indexOf('bd-flow'));
  assert.ok(controls(openRow) <= 6, 'at most 6 controls at once on the open row (four cards, Something else, the row\'s Close): ' + controls(openRow));
  ok('step 1: the objective once, the guess first, four cards at most, "Something else…", no duplicate sentence, at most 6 controls');
  assert.ok(/your bank line says "EFTPOS"/.test(html), 'the guess says why: the words of the bank line it matched');
}
/* 1b · a kind with NO matched words is not a guess: nothing is highlighted, nothing is chosen for the person (bank-redesign-1218, DESIGN-REVIEW 4.6) */
{
  const html = setup({ what: { word: undefined } }).host.innerHTML;
  assert.ok(!/bd-guess/.test(html) && !/our guess/.test(html) && /Nothing is chosen for you/.test(html), 'no reason, no highlighted guess');
  ok('step 1b: a kind without its matched words is not highlighted');
}

/* 2 · "Something else…" is a short ranked list + the line's actions (one step); the party and account boxes are one more step; every step is counted */
{
  const t = setup();
  const MAX = 8; /* W-116b: the most controls any step of the open line may draw at once; it was 10 under "Something else…" and 3 more row buttons outside the flow */
  t.press('flowmore', 'r1');
  let html = t.host.innerHTML, flow = html.slice(html.indexOf('bd-flow'));
  assert.ok(/data-testid="bd-pick-park"/.test(html), 'Something else lists park in Suspense');
  assert.ok(!/data-act="acct"/.test(html) && !/data-act="addparty"/.test(html), 'the account and party boxes are not on the second step');
  assert.ok((flow.match(/class="bd-pick[ "]/g) || []).length <= 3 + 3, 'a short ranked list: three answers and the three actions');
  assert.ok(/data-testid="bank-ask"/.test(html) && /data-testid="bank-add"/.test(html) && /data-testid="bank-note"/.test(html) && /nothing is booked/i.test(html), 'Ask the party, Add missing and Note are in the flow, each saying what it does to the books');
  assert.ok(controls(flow) <= MAX, 'Something else: at most ' + MAX + ' controls: ' + controls(flow));
  t.press('lineact', 'r1', { 'data-id': 'note' });
  assert.deepStrictEqual(t.acted, [['r1', 'note']], "a flow action runs the host's own function for that line");
  t.press('flowown', 'r1');
  html = t.host.innerHTML; flow = html.slice(html.indexOf('bd-flow'));
  assert.ok(/data-act="acct"/.test(html), 'the account box is one more step away');
  t.press('flowown', 'r1');
  t.press('flowmore', 'r1');
  assert.ok(/data-step="1"/.test(t.host.innerHTML) && !/data-else/.test(t.host.innerHTML), 'Back returns to step 1');
  ok('"Something else…" = the ranked answers + Ask · Add missing · Note (each with its books effect), the boxes one step further, at most ' + MAX + ' controls');
}

/* 2b · the open row draws NO second set of buttons: the host's Ask · Add missing · Note go quiet while the flow draws the line, and come back for a line it does not */
{
  const vm = require('vm'), src = fs.readFileSync(pub('app/cap-bank-rows.js'), 'utf8') + '/**' + fs.readFileSync(pub('app/cap-bank-store.js'), 'utf8').split('/** every action a line can have')[1] + '\n;({ fold: bkbFoldIntoFlow, actions: bkbRowActions, onraw: bkbOnRaw })';
  const BANK_PAGE = { ui: { flowDraws: (item) => item.flow } };
  const sandbox = { BANK_PAGE, tx: (x) => x, bkSymbol: () => '', bkCur: () => 'AUD', console };
  const out = vm.runInNewContext(src, sandbox);
  const list = out.actions(true, { ok: true }).map(out.onraw).map(out.fold).filter((item) => /^(ask|add|note)$/.test(item.id));
  const row = (flow) => ({ item: { flow }, raw: { status: 'bank-only', key: 'k', sugg: null } });
  assert.strictEqual(list.length, 3, 'the three actions exist');
  assert.strictEqual(list.filter((item) => item.when(row(true))).length, 0, 'while the flow draws the line the row has none of them');
  assert.strictEqual(list.filter((item) => item.when(row(false))).length, 3, 'a line the flow does not draw keeps all three row buttons');
  ok('Ask · Add missing · Note leave the row while the flow draws the line (open row: 3 row buttons → 0)');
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
  assert.ok(/data-step="3"/.test(html) && /paid into Bank/.test(html) && /Press the Add button below/.test(html) && !/data-act="flowadd"/.test(html), 'step 3 says the effect, and the Add stays the sheet\'s one write');
  t.press('change', 'r1');
  assert.ok(/data-step="1"/.test(t.host.innerHTML), 'Change answer returns to step 1');
  ok('step 2 is one box, the answer is the same resolveLine, step 3 holds the line open with the entry sentence, Change answer returns');
}

/* 3b · ACC-518: a ready line while the host's Add is HELD never says "Press the Add button": it says the host's blocker, with the host's button (the line without a blocker still points at Add: test 3) */
{
  const held = setup({ addBlocker: () => ({ words: 'First record the opening balance (A$5,000.00)', html: '<button data-testid="bank-row-record">Record</button>' }) });
  held.press('flowpick', 'r1', { 'data-kind': 'transfer' });
  held.fields['kindacct-transfer|r1'] = 'savings';
  held.press('kind', 'r1', { 'data-kind': 'transfer', 'data-pick': '1' });
  const html = held.host.innerHTML;
  assert.ok(/data-step="3"/.test(html) && html.includes('First record the opening balance (A$5,000.00)') && /bank-row-record/.test(html), 'the row names the blocker and carries its button');
  assert.ok(!/Press the Add button|It is ready/.test(html), 'a held Add is never described as ready');
  ok('ACC-518: ready row + unanswered opening question names the blocker, not Add');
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
  const words = require(pub('app/bank-preview-ui-asks.js'));
  const engine = fs.readFileSync(pub('engine/bank-entry.js'), 'utf8');
  const ids = Array.from(engine.matchAll(/\{ id: '([a-z_]+)', words: /g)).map((m) => m[1]).filter((id) => id !== 'yes' && id !== 'no');
  assert.ok(ids.length >= 10, 'found the engine answers: ' + ids.length);
  const missing = ids.filter((id) => !words.MEANS[id]);
  assert.deepStrictEqual(missing, [], 'every engine answer has a meaning in MEANS of bank-preview-ui-asks.js');
  ok('every answer the engine lists has a meaning line (' + ids.length + ')');
}
/* FIN-228 (25 Dec): a cost with an account and no GST kind: the question is asked here, the account stays, the engine is not asked, the words stand once */
{
  globalThis.CBRegulation = { resolve: () => ({ expense_classes: [{ role: 'electricity', name: 'Electricity' }], income_classes: [] }) };
  const entry = globalThis.CBBankEntry, items = entry.whatIsThis().items;
  globalThis.CBBankEntry = { whatIsThis: () => ({ items: items.map((one) => (one.id === 'expense' ? Object.assign({}, one, { accounts: [{ role: 'electricity', name: 'Electricity' }] }) : one)) }), taxKinds: () => [{ id: 'taxable', name: 'Taxable supply' }] };
  const t = setup();
  t.item.line = { narration: 'BRIGHTSPARK', debit_minor: 33000, credit_minor: 0, date: '2026-08-11' };
  delete t.item.what;
  t.press('flowpick', 'r1', { 'data-kind': 'expense' });
  t.fields['kindacct-expense|r1'] = 'electricity';
  t.fields['taxkind|r1'] = '';
  t.press('kind', 'r1', { 'data-kind': 'expense', 'data-pick': '1' });
  assert.deepStrictEqual(t.told, [], 'the engine is not asked without the kind');
  assert.ok(/<option value="electricity" selected>/.test(t.host.innerHTML), 'the account chosen stays chosen');
  assert.strictEqual((t.host.innerHTML.match(/Choose what kind of tax this is first\./g) || []).length, 1, 'the question is said once, in plain words');
  t.fields['taxkind|r1'] = 'taxable';
  t.press('kind', 'r1', { 'data-kind': 'expense', 'data-pick': '1' });
  assert.deepStrictEqual(t.told, [['resolve', 'r1', { kind: 'expense', account: 'electricity', tax_kind: 'taxable' }]]);
  /* any refusal the controller keeps on the line is printed by the step, so it is not said a second time under it (the refund step is built the same way) */
  const r = setup();
  r.item.line = t.item.line;
  delete r.item.what;
  r.controller.resolveLine = () => { r.item.resolveWhy = 'The books say no.'; return { ok: false, why: 'The books say no.' }; };
  r.press('flowpick', 'r1', { 'data-kind': 'expense' });
  r.fields['kindacct-expense|r1'] = 'electricity';
  r.fields['taxkind|r1'] = 'taxable';
  r.press('kind', 'r1', { 'data-kind': 'expense', 'data-pick': '1' });
  assert.strictEqual((r.host.innerHTML.match(/The books say no\./g) || []).length, 1, 'a refusal is said once');
  globalThis.CBBankEntry = entry;
  delete globalThis.CBRegulation;
  ok('FIN-228: the account stays when the GST kind is missing, one plain sentence, the engine not asked');
}

console.log(ran + ' passed');
