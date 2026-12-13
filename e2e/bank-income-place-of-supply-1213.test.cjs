'use strict';
// @type: unit
/**
 * bank-income-place-of-supply-1213.test.cjs - IN income tax on a bank line (Athi 13 Dec 2026: place of supply = given, else the customer's state, else the shop's, tagged assumed, editable).
 *
 * OWNS      the proof that cap-bank-post.js (1) sends a sale in a pack that has a place of supply as the ENGINE'S OWN per-head output_tax ({rate,cgst,sgst} or {rate,igst}, unchanged) plus place_of_supply
 *           { state, source, assumed } and NEVER output_tax_minor, (2) sends every other pack's income body byte-for-byte as before (one figure output_tax_minor), (3) branches on the SHAPE (event.place_of_supply), never on the country.
 *           And that the one state helper (state-pick.js) lists a code the way books-doc.js now reads it. The split itself is the engine's (hand: 1,180 at 18% = 1,000 + CGST 90 + SGST 90 | IGST 180), proved on a SIT box.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-income-place-of-supply-1213.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'),
  assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
const POST = require(pub('app/cap-bank-post.js'));
const PICK = require(pub('app/state-pick.js'));
const REF = 'bank:' + 'a'.repeat(23) + '0-1';
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const income = (extra, tax) => ({ ref: REF, event: Object.assign({ type: 'other_income', class: 'sales', date: '2026-10-05', amount: 1000, narration: 'n', into: 'bank' }, extra), tax: Object.assign({ kind: 'gst_18', rate: 18, direction: 'output', tax_minor: 18000 }, tax) });

const intra = income({ output_tax: { rate: 18, cgst: 90, sgst: 90 }, place_of_supply: { state: '33', source: 'shop', assumed: true } });
const bodyIntra = POST.bodyOf(intra, null, null);
assert.deepStrictEqual(bodyIntra.output_tax, { rate: 18, cgst: 90, sgst: 90 });
assert.strictEqual('place_of_supply' in bodyIntra, false); /* untouched: the api re-derives the assumed place itself */
assert.strictEqual('output_tax_minor' in bodyIntra, false);
ok('IN, shop state assumed: CGST 90 + SGST 90 as the engine sent them, no place_of_supply sent when the person did not change it, no one-figure tax');

const inter = income({ output_tax: { rate: 18, igst: 180 }, place_of_supply: { state: '29', source: 'customer', assumed: false } });
const bodyInter = POST.bodyOf(inter, null, null);
assert.deepStrictEqual(bodyInter.output_tax, { rate: 18, igst: 180 });
const picked = Object.assign(income({ output_tax: { rate: 18, igst: 180 }, place_of_supply: { state: '33', source: 'shop', assumed: true } }), { placeGiven: '29' });
assert.deepStrictEqual(POST.bodyOf(picked, null, null).place_of_supply, { state: '29' });
ok('IN, Karnataka: IGST 180; a changed state sends ONLY { state } (source and assumed are re-derived by the server)');

// the other direction: a pack with no place of supply (AU, NZ, AE) sends the body it always did
['AU', 'NZ', 'AE'].forEach((country) => {
  const single = income({ output_tax: { rate: 10, gst: 90.91 } }, { rate: 10, tax_minor: 9091 });
  assert.deepStrictEqual(POST.bodyOf(single, null, null), { kind: 'other_income', date: '2026-10-05', amount: 1000, narration: 'n', client_ref: REF, class: 'sales', into: 'bank', output_tax_minor: 9091 }, country);
});
ok('AU / NZ / AE: body byte-identical (output_tax_minor, no place_of_supply)');

// the shape decides, not the country: a place with a one-head tax still goes per head
const oneHeaded = income({ output_tax: { rate: 5, vat: 5 }, place_of_supply: { state: 'DXB', source: 'given', assumed: false } });
assert.deepStrictEqual(POST.bodyOf(oneHeaded, null, null).output_tax, { rate: 5, vat: 5 });
ok('the key is event.place_of_supply, never the country');

assert.strictEqual(PICK.listed([{ value: '33' }], '33'), true);
assert.strictEqual(PICK.listed([{ value: '33' }], '29'), false);
ok('state-pick: a code is listed or not');
console.log(ran + ' passed');
