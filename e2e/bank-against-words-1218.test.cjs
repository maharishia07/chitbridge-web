'use strict';
// @type: unit
/**
 * bank-against-words-1218.test.cjs - FW-02 (c): a bank line set against an open invoice or bill says who and which, in the owner's words, never Dr and Cr.
 *
 * OWNS      the proof that againstWords (bank-preview-ui-parts.js) (1) names the customer and the invoice number for a payment received ("Harbour Cafe paid invoice S1: A$1,100.00."),
 *           (2) names the supplier and the bill for a payment made, (3) says "towards an open invoice" when the invoice has no number, (4) says nothing when the line is not set against
 *           anything, has no party, or is another kind of line (so the legs are shown as before).
 * HAND FIGURES  made-up customer Harbour Cafe, invoice S1 of 1,100.00; made-up supplier Bean Co, bill B7 of 330.00.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
globalThis.CBBankEntry = { whatIsThis: () => ({ items: [] }) };
const Parts = require(pub('app/bank-preview-ui-parts.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const money = (minor) => 'A$' + (minor / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const received = { event: { type: 'payment_received' }, party: { name: 'Harbour Cafe' }, against: [{ against_ref: 'inv-1', bill_no: 'S1', amount_minor: 110000 }] };
assert.strictEqual(Parts.againstWords(received, money), 'Harbour Cafe paid invoice S1: A$1,100.00.');
ok('a payment received names the customer and the invoice');
const made = { event: { type: 'payment_made' }, party: { name: 'Bean Co' }, against: [{ against_ref: 'bill-7', bill_no: 'B7', amount_minor: 33000 }] };
assert.strictEqual(Parts.againstWords(made, money), 'You paid Bean Co bill B7: A$330.00.');
ok('a payment made names the supplier and the bill');
const unnumbered = Object.assign({}, received, { against: [{ against_ref: 'inv-2', bill_no: null, amount_minor: 110000 }] });
assert.strictEqual(Parts.againstWords(unnumbered, money), 'Harbour Cafe paid A$1,100.00 towards an open invoice.');
ok('an invoice with no number says "towards an open invoice"');
assert.strictEqual(Parts.againstWords(Object.assign({}, received, { against: [] }), money), '');
assert.strictEqual(Parts.againstWords(Object.assign({}, received, { party: null }), money), '');
assert.strictEqual(Parts.againstWords(Object.assign({}, received, { party: null, partyName: 'Harbour Cafe' }), money), 'Harbour Cafe paid invoice S1: A$1,100.00.', 'a party carried only as partyName is named too');
assert.strictEqual(Parts.againstWords(Object.assign({}, received, { event: { type: 'expense' } }), money), '');
ok('no invoice, no party or another kind of line: nothing is said (the legs show as before)');
console.log(ran + ' passed');
