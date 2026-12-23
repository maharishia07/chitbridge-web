'use strict';
// @type: unit
/**
 * bank-flow-ready-ask-fin1211.test.cjs - IN circle walk run 6 (11 Dec 2026): the fee line "ACCOUNT SERVICING FEE 59.00" answered Something else > Bank charges > GST 18% said "Ready to add ... It is ready. Press the Add button below"
 *           while the top Add stayed disabled, and no supplier-number question was drawn (ACC-518 class: a line says ready while Add is refused).
 * FINDING   the flow's step 3 (flowStepThree) labelled every answered line "Ready to add" and drew no ask, so a rated (India) line still waiting on the supplier number (needs supplier_gstin / tax_heads) looked finished.
 * OWNS      the proof, at the ONE place the flow says "ready": (1) a line waiting on the supplier number shows the supplierBox ask (Use this number / No number) and is not "Ready to add"; (2) once the number is given and the books
 *           have split the tax (needs gone) the same step says "Ready to add" with the books' two halves and no ask; (3) "No number" is ready with the whole figure (no tax) and no ask.
 *           HAND FIGURES: fee 59.00 at 18% inclusive = 50.00 + 9.00 tax = 4.50 CGST + 4.50 SGST (the books split it; this file only paints); with no number: 59.00, no credit.
 * CALLED BY ci.yml (the unit checks): the file named in this header
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
globalThis.CBBankPreview = { NEEDS_WORDS: { zz_unboxed: 'ENGINE WORDS: one more thing is needed' } };
globalThis.CBBankWords = require(path.join(__dirname, '..', 'public', 'app', 'bank-words.js'));
const Parts = require(path.join(__dirname, '..', 'public', 'app', 'bank-preview-ui-parts.js'));
const ctx = { cfg: { country: 'IN', controller: () => ({}) }, escapeHtml: (s) => s, amountText: (m) => (m / 100).toFixed(2), opened: {}, says: {}, tag: () => '', dataKey: () => '' };
Parts.build(ctx);
let ran = 0;
const ok = (n) => console.log('ok  ' + n) || ran++;

const entry = (gross) => ({ lines: [{ account: 'bank_charges', dr_minor: gross }, { account: 'bank', cr_minor: gross }] });
const fee = (extra) => Object.assign({ key: 'k1', state: 'needs_you', line: { debit_minor: 5900 }, entry: entry(5900) }, extra);
const step3 = (item) => { const state = ctx.flowState(item.key); state.seen = true; state.done = true; return ctx.flowHtml(item, null); };

const waiting = step3(fee({ needs: 'supplier_gstin', tax: { door: 'bill', kind: 'gst_18', rate: 18, tax_minor: 0, supplier_answer: null, heads: null } }));
assert.ok(/data-act="supplier"/.test(waiting) && /data-act="nosupplier"/.test(waiting) && /data-act="supplierfield"/.test(waiting), 'the supplier-number ask (box, Use this number, No number) is drawn on step 3');
assert.ok(!/Ready to add/.test(waiting) && !/It is ready/.test(waiting), 'a line waiting on the number is never labelled ready');
assert.ok(!/No tax|No GST/.test(waiting), 'and does not say "no tax" while it waits');
ok('a rated fee waiting on the supplier number shows the ask and is not "Ready to add"');

const splitting = step3(fee({ needs: 'tax_heads', tax: { door: 'bill', kind: 'gst_18', rate: 18, tax_minor: 0, supplier_answer: 'gstin', supplier_gstin: '27AABCK1234F1ZZ', heads: null } }));
assert.ok(!/Ready to add/.test(splitting), 'number given, the books still splitting: not ready yet');
ok('number given, split pending: still not ready');

const split = step3(fee({ tax: { door: 'bill', kind: 'gst_18', rate: 18, tax_minor: 900, supplier_answer: 'gstin', supplier_gstin: '27AABCK1234F1ZZ', heads: { rate: 18, cgst: 4.5, sgst: 4.5 } } }));
assert.ok(/Ready to add/.test(split) && !/data-act="supplier"/.test(split) && /It is ready/.test(split), 'split done: ready, no ask');
assert.ok(/tax 9\.00 \(gst 18\)/.test(split), 'the books\' 9.00 (4.50 + 4.50) shows: ' + split);
ok('answered "Use this number" and split by the books: Ready to add, tax 9.00 = 4.50 + 4.50, no ask');

const none = step3(fee({ tax: { door: 'bill', kind: 'gst_18', rate: 18, tax_minor: 0, supplier_answer: 'none', heads: null } }));
assert.ok(/Ready to add/.test(none) && !/data-act="supplier"/.test(none) && /No tax credit: no number/.test(none) && /Bank charges 59\.00 · paid from Bank 59\.00/.test(none), 'No number: ready with the whole 59.00 and no credit');
ok('answered "No number": Ready to add, 59.00, no credit, no ask');

const unboxed = step3(fee({ needs: 'zz_unboxed' }));
assert.ok(!/Ready to add/.test(unboxed) && !/It is ready/.test(unboxed) && /ENGINE WORDS/.test(unboxed), 'a held line whose need draws no box still says what it needs, never ready');
ok('hostile: a need with no box is not "Ready to add"; it shows the engine words');

assert.strictEqual(ctx.stateKeyOf({ state: 'proposed', ready: true, needs: 'supplier_gstin' }, null), 'check', 'the row chip and step 3 read ONE held test');
assert.strictEqual(ctx.stateKeyOf({ state: 'proposed', ready: true }, null), 'proposed');
ok('the row chip says Needs you for a line with an open need, ready for one with none (one lineHeld)');

const basis = step3(fee({ needs: 'gst_basis', tax: { door: 'bill', kind: 'gst_18', rate: 18, tax_minor: 900, supplier_answer: 'gstin', supplier_gstin: '27AABCK1234F1ZZ', heads: { rate: 18, cgst: 4.5, sgst: 4.5 }, basis: null } }));
assert.ok(/data-act="gst" data-v="cash"/.test(basis) && /data-act="gst" data-v="accrual"/.test(basis), 'a line held for the GST basis draws the Cash / Accrual question itself');
assert.ok(!/asked above/.test(basis) && !/Ready to add/.test(basis), 'never "asked above" with nothing above (a dead end), never ready');
ok('IN run: after the number, the line waits on the GST basis: step 3 asks it inline (Cash / Accrual), no "asked above" dead end');

ctx.basisAbove = '<p>the sheet drew the basis question above the list</p>';
const sheet = step3(fee({ needs: 'gst_basis', tax: { door: 'bill', kind: 'gst_18', rate: 18, tax_minor: 900, supplier_answer: 'gstin', heads: { rate: 18 }, basis: null } }));
assert.ok(/asked above/.test(sheet) && !/data-act="gst"/.test(sheet), 'the sheet (box drawn above the list) keeps ONE question: the line points up, never a second Cash / Accrual pair');
ctx.basisAbove = undefined;
ok('hostile: where the box is drawn above (the sheet) the line does not draw a second one');

const plain = step3(fee({ tax: null }));
assert.ok(/Ready to add/.test(plain) && /It is ready/.test(plain), 'a line with nothing to ask is ready as before');
ok('a line with no open ask reads Ready to add as before (both directions)');
console.log(ran + ' passed');
