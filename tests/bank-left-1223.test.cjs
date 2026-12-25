'use strict';
// @type: unit
/**
 * bank-left-1223.test.cjs - FW3-01 g / FW3-02 b: the Guessed list reads oldest first, the Sign off offer names the statement's days.
 *
 * OWNS      the proof that (1) bgtGroupsOf lists lines and groups in date order and keeps the statement's order on one day, with the counts unchanged,
 *           (2) bhnNext says "Sign off <days>" when the month has one unsigned statement (rangeOf) and the month's own name when it has none, (3) the invoice select names a due date in words
 * HAND FIGURES  made-up lines on 2026-11-09, 2026-11-02, 2026-11-02 (second); statement 2026-10-20 to 2026-11-18
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const tiers = new Function(app('bank-guess-tiers.js') + '\nreturn { bgtGroupsOf, bgtCountsOf };')();
const item = (key, date, words) => ({ key, line: { date, narration: words, debit_minor: 100 }, state: 'proposed', entry: {}, event: { class: 'power' }, blockers: ['needs_tick'] });
const items = [item('a', '2026-11-09', 'POWER'), item('b', '2026-11-02', 'BREAD'), item('c', '2026-11-02', 'POWER')];
const groups = tiers.bgtGroupsOf(items, {}, (text) => text, null, null);
assert.deepStrictEqual(groups.likely.map((one) => one.phrase), ['BREAD', 'POWER'], 'the group of the oldest line comes first');
assert.deepStrictEqual(groups.likely[1].keys, ['c', 'a'], 'lines of a group read oldest first');
assert.strictEqual(tiers.bgtCountsOf(groups).likely, 3, 'counts are unchanged');
assert.deepStrictEqual(tiers.bgtGroupsOf([item('x', '2026-11-02', 'P'), item('y', '2026-11-02', 'P')], {}, (t) => t).likely[0].keys, ['x', 'y'], 'one day keeps the statement order');
console.log('ok  Guessed in date order');

const next = new Function(app('bank-hub-next.js') + '\nreturn { bhnNext };')().bhnNext;
/* 'open' = a kept statement not signed; 'kept' now means the sign-off record was not read, and then nothing is asked (25 Dec) */
const base = { rows: [{ month: '2026-10', state: 'open' }], files: 1, toAnswer: 0, mayAdd: true, monthName: () => 'October 2026' };
assert.strictEqual(next(Object.assign({ rangeOf: () => '20 Oct 2026 – 18 Nov 2026' }, base)).words, 'Sign off 20 Oct 2026 – 18 Nov 2026');
assert.strictEqual(next(Object.assign({ rangeOf: () => '' }, base)).words, 'Sign off October 2026', 'no single statement: the month stands');
assert.strictEqual(next(base).words, 'Sign off October 2026');
console.log('ok  sign-off offer names the days');

const asks = app('bank-preview-ui-asks.js');
assert(/due ' \+ preview\.dateText\(one\.due_date\)/.test(asks) && !/\(one\.due_date \|\| one\.date \|\| ''\)/.test(asks), 'the invoice select says "due 9 Nov 2026", not the raw date');
console.log('ok  invoice due date in words');

/* FW3-01 (d): an open_amount guess that proposes a party says so; any other rule keeps the engine's words */
const vm = require('vm');
const box = { console, CBShopTime: { day: (ym) => 'M' + ym.slice(5) }, CBBankWords: { say: (k) => k } };
box.window = box; box.globalThis = box;
vm.createContext(box);
vm.runInContext(app('bank-preview-line.js'), box, { filename: 'bank-preview-line.js' });
const K = box.CBBankPreviewLine, engine = 'the amount is exactly the open invoice INV-7, 3 days from its due day; the narration does not name who. Check it';
const guess = { rule: 'open_amount', against: [{ bill_no: 'INV-7' }], event: { type: 'payment_received' } };
assert.strictEqual(K.plainWhy(engine, 'Harbour Cafe', 'p1', guess), 'Harbour Cafe has one open invoice INV-7 for exactly this amount. The bank line does not carry their name, so check it.');
assert.strictEqual(K.plainWhy(engine, 'Harbour Cafe', 'p1', Object.assign({}, guess, { event: { type: 'payment_made' } })).includes('open bill INV-7'), true, 'a payment out says bill');
assert.strictEqual(K.plainWhy(engine, '', 'p1', guess), 'The amount is exactly the open invoice INV-7, 3 days from its due day; the narration does not name who. Check it', 'no party name: the engine words stand');
assert.strictEqual(K.plainWhy(engine, 'Harbour Cafe', 'p1', Object.assign({}, guess, { rule: 'open_item' })).startsWith('The amount is exactly'), true, 'another rule keeps its words');
assert.strictEqual(K.plainWhy(engine, 'Harbour Cafe', 'p1', Object.assign({}, guess, { against: [{ bill_no: 'A' }, { bill_no: 'B' }] })).startsWith('The amount is exactly'), true, 'two invoices: not "one open invoice"');
assert.strictEqual(K.plainWhy(engine, 'Harbour Cafe', 'p1', { rule: 'open_amount', against: null, event: { type: 'payment_received' } }), 'Harbour Cafe is the likely payer, from an open amount that matches. The bank line does not carry their name, so check it.', 'invoice used by an earlier line: the party still named');
assert(/rule: proposalField_\(proposal, 'rule'\)/.test(app('bank-preview-line.js')), 'the proposal carries the engine rule');
console.log('ok  open_amount reason names the party');

/* B: the customer is named, the open invoices are oldest due first, nothing is picked here */
assert.deepStrictEqual(K.oldestDueFirst([{ bill_no: 'B', due_date: '2026-12-01' }, { bill_no: 'A', due_date: '2026-11-09' }, { bill_no: 'C', date: '2026-11-20' }]).map((one) => one.bill_no), ['A', 'C', 'B']);
assert.strictEqual(K.invoiceLead({ partyName: 'Harbour Cafe' }, [{ bill_no: 'INV-7' }]), 'Harbour Cafe has one open invoice: INV-7. Pick it if this paid it.');
assert.strictEqual(K.invoiceLead({ partyName: 'Harbour Cafe' }, [{}, {}, {}]), 'Harbour Cafe has 3 open invoices: pick the one this paid.');
assert.strictEqual(K.invoiceLead({}, [{}]), '', 'no customer named: nothing said');
assert.strictEqual(K.invoiceLead({ partyName: 'Harbour Cafe' }, []), '', 'no open invoice: nothing said');
assert(/picked === one\.ref/.test(asks) && !/selected[^;]*bills\[0\]/.test(asks), 'only the engine against is ever selected');
assert(/item\.needs === 'which_invoice' \? '<div class="bd-flow-ask" data-testid="bd-flow-invoice">'/.test(asks), 'the invoice question is on step 1 of a tagged line');
/* D: the tax kind field pre-selects the suggestion, keeps the owner's pick, and is labelled */
const ctx = { chartOf: () => ({ taxKinds: [{ id: 'gst', name: 'GST' }, { id: 'free', name: 'GST-free' }] }), suggestionOf: () => ({ kind: 'gst', why: 'power is taxed.' }), escapeHtml: String, taxWordOf: () => 'GST', optionsOf: (list, value, name, picked) => list.map((one) => '<o ' + (picked === value(one) ? 'sel ' : '') + value(one) + '>').join('') };
const field = K.taxKindField(ctx, { key: 'k' }, 'k', {});
assert(field.includes('GST kind') && field.includes('Suggested: power is taxed.') && field.includes('<o sel gst>'), 'labelled, suggested and pre-selected');
const kept = K.taxKindField(ctx, { key: 'k' }, 'k', { tax: 'free' });
assert(kept.includes('<o sel free>') && !kept.includes('<o sel gst>') && !kept.includes('Suggested'), 'a kept pick is not reset to the suggestion');
assert.strictEqual(K.taxKindField(Object.assign({}, ctx, { chartOf: () => ({ taxKinds: [] }) }), { key: 'k' }, 'k', {}), '', 'no kinds: no field');
assert(/state\.flowState\(key\)\.tax = chosenFor\('taxkind', key\)/.test(app('bank-preview-ui.js')), 'Next without an account keeps the tax kind');
console.log('ok  B and D');
assert.strictEqual(K.stepOneWords({ needs: 'which_invoice', party: { name: 'Harbour Cafe' } }), 'Pick the invoice this paid, then what it was.');
assert.strictEqual(K.stepOneWords({ needs: 'which_invoice' }), 'Pick one. Nothing is chosen for you.', 'no customer named: unchanged');
assert.strictEqual(K.stepOneWords({ party: { name: 'Harbour Cafe' } }), 'Pick one. Nothing is chosen for you.', 'no invoice to pick: unchanged');
console.log('ok  step 1 words');
