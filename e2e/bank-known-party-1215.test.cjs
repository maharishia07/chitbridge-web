'use strict';
// @type: unit
/**
 * bank-known-party-1215.test.cjs - BANK-KNOWN-PARTY-1: a Bank line the engine already tied to a KNOWN party can be given to that party with one press.
 *
 * OWNS      the proof that (1) a line that still needs you, whose party the engine already knows (status 'existing'), holds ONE button that gives the line to that party, with the
 *           party's name on it: money in from a customer "<name> paid this", money out to a supplier "This was paid to <name>"; (2) the press is the one `resolve` act = resolveLine(key)
 *           with no answer of its own, the call the add sheet's "Use this party" ends with (BANK-PICK-PARTY-1), so nothing new posts by itself; (3) no such button where it cannot
 *           apply: a NEW party (it keeps "+ Add as customer"), a party of the wrong side for the line (a supplier on money in), a line that already has its entry, a line not needing you.
 * WHY       sit-x3 walk, 15 Dec 2026: "Say who or what it was" showed "Party: Harbour Cafe Pty Ltd" as a bare label, so "Same money" / "A second payment" could not be reached.
 * HAND FIGURES  AUD: one line of 500.37 in from Harbour Cafe Pty Ltd (customer, known) -> the button says "Harbour Cafe Pty Ltd paid this"; the same line from a supplier -> no button.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-known-party-1215.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'),
  assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

globalThis.esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
globalThis.tx = (text) => text;
globalThis.CBBankPreview = { looksLike: () => '', sentenceOf: () => '', dateText: (d) => d, NEEDS_WORDS: {}, STATE_WORDS: {}, asWritten: () => 'EFT HARBOUR CAFE 5512' };
const PARTS = require(pub('app/bank-preview-ui-parts.js'));
const UI = require(pub('app/bank-preview-ui.js'));

const ctx = { cfg: { controller: () => ({ view: () => ({ items: [] }), customers: () => [] }), currency: 'AUD' }, escapeHtml: globalThis.esc, dataKey: (key) => key, amountText: String, tag: (kind, words) => words };
PARTS.build(ctx);
const known = (kind, over) => Object.assign({ key: 'k1', state: 'needs_you', party: { status: 'existing', id: 'C1', name: 'Harbour Cafe Pty Ltd', kind }, line: kind === 'customer' ? { credit_minor: 50037, debit_minor: 0 } : { debit_minor: 50037, credit_minor: 0 } }, over);
const doors = (html) => (html.match(/data-act="resolve"/g) || []).length;

/* 1 · a known customer on money in: one button, the name on it */
let html = ctx.partyBox(known('customer'));
assert.strictEqual(doors(html), 1, 'one button that gives the line to the known party');
assert(/Harbour Cafe Pty Ltd paid this/.test(html), 'it names the party: ' + html);
assert(/data-key="k1"/.test(html) && /data-testid="bd-use-party"/.test(html), 'it carries the line key and its test id');
assert(/Party: Harbour Cafe Pty Ltd/.test(html), 'the label stays');
ok('a known customer on money in: "Harbour Cafe Pty Ltd paid this", one button');

/* 2 · a known supplier on money out: the words fit that side */
html = ctx.partyBox(known('supplier'));
assert.strictEqual(doors(html), 1, 'one button for money out');
assert(/This was paid to Harbour Cafe Pty Ltd/.test(html), 'money out words: ' + html);
ok('a known supplier on money out: "This was paid to ..."');

/* 3 · where it cannot apply */
assert.strictEqual(doors(ctx.partyBox(known('supplier', { line: { credit_minor: 50037, debit_minor: 0 } }))), 0, 'a supplier on a money-in line: no button');
assert.strictEqual(doors(ctx.partyBox(known('customer', { line: { debit_minor: 50037, credit_minor: 0 } }))), 0, 'a customer on a money-out line: no button');
assert.strictEqual(doors(ctx.partyBox(known('customer', { entry: { id: 'E1' } }))), 0, 'a line that already has its entry: no button');
assert.strictEqual(doors(ctx.partyBox(known('customer', { state: 'ready' }))), 0, 'a line that does not need you: no button');
const nullIn = known(null, { line: { credit_minor: 50037, debit_minor: 0 } });
assert(/ paid this/.test(ctx.partyBox(nullIn)) && doors(ctx.partyBox(nullIn)) === 1, 'an unknown kind (null) fits: the engine proposed it, words by direction');
assert(/This was paid to/.test(ctx.partyBox(known(null, { line: { debit_minor: 50037, credit_minor: 0 } }))), 'null kind on money out: the money-out words');
const answeredCtx = { cfg: { controller: () => ({ answered: () => true }), currency: 'AUD' }, escapeHtml: globalThis.esc, dataKey: (key) => key, amountText: String, tag: (kind, words) => words };
PARTS.build(answeredCtx);
assert.strictEqual(doors(answeredCtx.partyBox(known('customer'))), 0, 'an answered line: no second press');
assert(/sideFits\(added\.role, found\.line\)/.test(require('fs').readFileSync(pub('app/bank-preview-ui.js'), 'utf8')), 'the add sheet reads the same side rule (PARTS.sideFits)');
html = ctx.partyBox({ key: 'k2', state: 'needs_you', party: { status: 'new', name: 'Origin', kind: 'customer' }, line: { credit_minor: 100, debit_minor: 0 } });
assert.strictEqual(doors(html), 0, 'a NEW party gets no resolve button');
assert(/data-act="addparty"/.test(html), 'a NEW party keeps "+ Add as customer"');
ok('no button for a wrong-side party, a line with its entry, a line not needing you, an answered line; an unknown kind gets one; a new party keeps its Add button');

/* 4 · the press is the one resolve act: resolveLine(key) with no answer of its own */
const told = [], handlers = {};
const item = known('customer');
const controller = { view: () => ({ items: [item] }), resolveLine: (...args) => (told.push(args), { ok: true }) };
UI.mount({ host: { addEventListener: (type, fn) => (handlers[type] = fn), querySelectorAll: () => [] }, controller: () => controller, currency: 'AUD', country: 'AU', say: () => {}, changed: () => {} });
handlers.click({ target: { closest: () => ({ getAttribute: (name) => (name === 'data-act' ? 'resolve' : name === 'data-key' ? 'k1' : null) }) } });
assert.deepStrictEqual(told, [['k1']], 'resolveLine(key) and nothing else');
ok('the press calls resolveLine(key) with no answer of its own (the same call the add sheet ends with)');
console.log(ran + ' checks passed');
