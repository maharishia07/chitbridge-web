'use strict';
// @type: unit
/**
 * bank-offer-once-1220.test.cjs - FW2-01 polish: an offer shows ONCE, and the twin question is one clear step.
 * OWNS      the proof that (1) a part-payment offer is the panel's headline in CBBankWords words ("Harbour Cafe paid part of S2, 1,100.00 of 2,200.00 open.") and the engine's own sentence
 *           ("Part payment of invoice S2: less than its open balance...") is NOT painted again under it (it stays in the Why row, cap-bank-rows.js); a line not set against an invoice keeps the engine sentence as its headline,
 *           (2) BNK-new-twin: a line whose amount equals a books entry nearby asks ONE question, the pair answer first ("Yes, same payment", the primary button), then "No, it is new"; further entries after those; nothing is answered for the owner,
 *           (3) GUARD: panelHtml names the against sentence and lineNoteCore skips it on the panel (mutation: remove either and (1) fails).
 * HAND FIGURES  S2 open 2,200.00, line 1,100.00 in -> headline once; twin: 330.00 out on 3 Dec and an entry E-7 of 330.00 on 3 Dec (0 days) -> "Same amount, same day as E-7 ...".
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert'), fs = require('fs');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
let ran = 0;
const ok = (n) => console.log('ok  ' + n) || ran++;
const count = (html, text) => html.split(text).length - 1;
globalThis.esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
globalThis.CBBankEntry = { whatIsThis: () => ({ items: [] }) };
globalThis.CBBankWords = require(pub('app/bank-words.js'));
globalThis.CBBankPreview = { looksLike: () => null, sentenceOf: () => '', dateText: (d) => d, oldestDueFirst: (list) => list, invoiceLead: () => '', stepOneWords: () => 'Pick one. Nothing is chosen for you.', taxKindField: () => '', NEEDS_WORDS: {}, STATE_WORDS: {}, asWritten: () => '' };
const money = (m) => (m / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const PARTS = require(pub('app/bank-preview-ui-parts.js'));
const UI = require(pub('app/bank-preview-ui.js'));
const ENGINE = 'Part payment of invoice S2: less than its open balance. Picked for you, check it';
function panel(item) {
  const controller = { view: () => ({ items: [item], results: {} }), resolveLine: () => ({ ok: true }), answered: () => false };
  const host = { innerHTML: '', addEventListener: () => {}, querySelectorAll: () => [] };
  return UI.mount({ host, controller: () => controller, currency: 'AUD', country: 'AU', amountText: (m) => 'A$' + money(m), say: () => {}, changed: () => {} }).panel(item, undefined);
}
const base = { key: 'k1', state: 'proposed', ready: false, why: ENGINE, partyName: 'Harbour Cafe', event: { type: 'payment_received', party: 'p1' }, entry: { lines: [{ account: 'bank', dr_minor: 110000 }, { account: 'ar', cr_minor: 110000 }] }, line: { narration: 'HARBOUR CAFE PART S2', credit_minor: 110000, debit_minor: 0 } };

/* 1 - the offer once */
const part = panel(Object.assign({}, base, { against: [{ against_ref: 'r2', bill_no: 'S2', amount_minor: 110000, open_minor: 220000 }] }));
assert.strictEqual(count(part, 'paid part of S2, A$1,100.00 of A$2,200.00 open'), 1, 'the offer once: ' + part);
assert.strictEqual(count(part, 'Part payment of invoice S2'), 0, 'the engine sentence is not painted under the headline: ' + part);
assert.ok(/<b>Harbour Cafe paid part of S2/.test(part), 'it is the headline');
ok('a part-payment offer is painted once, as the headline, in CBBankWords words; the engine sentence is not repeated');
const plain = panel(Object.assign({}, base, { against: undefined, why: 'Same amount as a card sale' }));
assert.ok(/<b>Same amount as a card sale/.test(plain), 'no invoice named: the engine sentence stays the headline: ' + plain);
ok('a line not set against an invoice keeps the engine sentence as its headline');

/* 2 - the twin question */
const ctx = { cfg: { country: 'AU', accountName: () => '' }, escapeHtml: globalThis.esc, amountText: money, dataKey: (i) => ' data-key="' + i.key + '"', taxWordOf: () => 'GST' };
PARTS.build(ctx);
const near = (list) => ctx.nearBox({ key: 'k2', near: list });
const one = near([{ id: 'e7', date: '2026-12-03', entry_no: 'E-7', narration: 'RENT', gap_days: 0 }]);
assert.ok(/Same amount, same day as E-7, already in your books\. Is it the same payment\?/.test(one), one);
assert.ok(one.indexOf('Yes, same payment') < one.indexOf('No, it is new'), 'the likeliest answer first');
assert.strictEqual(count(one, 'data-act="pair"'), 1);
assert.strictEqual(count(one, 'data-act="notmatch"'), 1);
assert.ok(/class="bd-btn bd-go" data-act="pair"/.test(one), 'the guess is the primary button');
ok('twin on the same day: ONE question, "Yes, same payment" first and primary, then "No, it is new"');
const two = near([{ id: 'e7', date: '2026-12-03', entry_no: 'E-7', narration: 'RENT', gap_days: 0 }, { id: 'e9', date: '2026-12-05', entry_no: 'E-9', narration: 'RENT', gap_days: 2 }]);
assert.ok(/\(2 entries fit\.\)/.test(two) && count(two, 'data-act="pair"') === 2 && two.indexOf('No, it is new') < two.indexOf('Same payment as 2026-12-05'), two);
ok('two entries fit: the nearest is the guess, the other is offered after "No, it is new"');
assert.strictEqual(near([]), '');
ok('no entry nearby: no question');

/* 3 - guard */
const src = fs.readFileSync(pub('app/bank-preview-ui.js'), 'utf8') + fs.readFileSync(pub('app/bank-preview-ui-parts.js'), 'utf8');
assert.ok(/ctx\.againstSaid\(item\)/.test(src) && /ctx\.inPanel === 'against'/.test(src), 'GUARD: the headline reads againstSaid and the body skips it on the panel');
ok('guard: panelHtml and lineNoteCore both carry the one-offer rule');
console.log(ran + ' passed');
