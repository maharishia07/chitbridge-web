'use strict';
// @type: unit
/**
 * bank-drawings-answer.test.cjs - the web half of the Bank "drawings" answer (laneBankAnswers 5 Dec 2026, BKS-ACC-1; engines whatIsThis `drawings`). No browser.
 * FINDING   a line the owner answers "I took money out for myself" was refused: the engine's proposal is its existing manual event flagged drawings, and the adapter knew the api kinds by event type only.
 * OWNS      the proof that the flagged manual event posts as the api's drawings kind (kind drawings, the amount, paid_from bank), the sheet may post it, and an unflagged manual event is not postable.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const assert = require('assert');
const POST = require('../public/app/cap-bank-post.js');
const drawing = { type: 'manual', owner: true, drawings: true, voucher_type: 'Payment', date: '2026-11-20', amount: 500, narration: 'Bank statement 2026-11-20: OWNER TAKE', lines: [{ account: 'drawings', dr: 500, cr: 0 }, { account: 'bank', dr: 0, cr: 500 }] };
const body = POST.bodyOf({ event: drawing, ref: 'bank:abc-0', line: { debit_minor: 50000 } }, null, null);
assert.deepStrictEqual({ kind: body.kind, amount: body.amount, paid_from: body.paid_from, client_ref: body.client_ref, date: body.date }, { kind: 'drawings', amount: 500, paid_from: 'bank', client_ref: 'bank:abc-0', date: '2026-11-20' });
assert.ok(!('lines' in body) && !('owner' in body) && !('drawings' in body) && !('voucher_type' in body), 'only keys POST /events reads: the api composes its own entry');
assert.strictEqual(POST.bodyOf({ event: Object.assign({}, drawing, { drawings: undefined }), ref: 'r', line: {} }, null, null).kind, 'manual', 'an unflagged manual event is not drawings');
assert.ok(POST.POSTABLE.indexOf('manual') < 0 && POST.POSTABLE.indexOf('drawings') >= 0, 'drawings is postable, a bare manual event is not');
/* the preview's own postable test reads the same name: without opts.typeOf the line stayed not_here (circle drawing case, 5 Dec) */
const src = (rel) => require('fs').readFileSync(require('path').join(__dirname, '..', 'public', rel), 'utf8');
assert.ok(src('app/bank-preview.js').includes('opts.typeOf ? opts.typeOf(proposal.event)'), 'holdProposal_ names the event through the host typeOf');
assert.ok(src('app/cap-bank-sheet.js').includes('typeOf: CBBankPost.typeOf'), 'the sheet hands the preview the adapter typeOf');
assert.strictEqual(POST.typeOf(drawing), 'drawings');
/* B2: a customer sale from a bank line is a counter bill through the send door: the figure the bank shows, tax included, no invoice and no number built here */
const sale = POST.saleBillBody({ ref: 'bank:abc-1', currency: 'AUD', line: { credit_minor: 110000, date: '2026-10-14' }, event: { type: 'sale_bill', date: '2026-10-14' }, tax: { rate: 10 }, party: { name: 'Harbour Cafe' } }, 'c1', null);
assert.strictEqual(sale.purpose, 'order');
assert.strictEqual(sale.client_ref, 'bank:abc-1');
assert.strictEqual(sale.business_json.bank_line, 'bank:abc-1');
assert.strictEqual(sale.business_json.customer.party_id, 'c1');
assert.ok(!('invoice' in sale.business_json) && !('bill_no' in sale.business_json), 'the server stamps the invoice and numbers the bill');
assert.deepStrictEqual(sale.line_items, [{ particulars: 'Sale', quantity: 1, unit: 'piece', price: 1100, total: 1100, gst_rate: 10 }]);
assert.deepStrictEqual(sale.business_json.payment.parts, [{ how: 'bank', amount: 1100 }]);
assert.ok(POST.POSTABLE.indexOf('sale_bill') >= 0);
console.log('14 passed');
