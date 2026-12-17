'use strict';
// @type: unit
/**
 * bank-income-place-of-supply-1213.test.cjs - the body a taxed money-in bank line sends in a pack whose output tax goes by head (India), as the api's door reads it (api lib/books-bank-tax.js ratedOutputTaxOf, api #1809 + #1814).
 *
 * OWNS      the proof that cap-bank-post.js (1) sends output_tax_minor + output_tax_heads_minor ({ cgst, sgst } or { igst }, minor units), read from the engine's tax record, never the engine's own output_tax, (2) sends place_of_supply
 *           (the state code) when it was given and leaves it out when the engine only assumed it (the api stores any state it is sent as given), (3) sends every other pack's income body as before (one figure), (4) decides by the
 *           record's door ('supply'), never by the country; that bank-preview-line.js carries the currency the minor units need; and that state-pick.js lists a code. The split is the engine's: the records below are what
 *           engines #251 (src/bank-entry-rated.js outputTax) returned for these lines on 14 Dec 2026.
 * CALLED BY ci.yml: node e2e/bank-income-place-of-supply-1213.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'),
  fs = require('fs'),
  assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
const POST = require(pub('app/cap-bank-post.js'));
const PICK = require(pub('app/state-pick.js'));
const REF = 'bank:' + 'a'.repeat(23) + '0-1';
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const GIVEN = { state: '29', source: 'customer', assumed: false };
const ASSUMED = { state: '33', source: 'shop', assumed: true };
/** one engine proposal as the sheet's item carries it: the NET, the tax record (heads in major units), the place the engine settled */
const rated = (net, taxMinor, heads, place) => ({
  ref: REF,
  currency: 'INR',
  event: { type: 'other_income', class: 'sundry_income', date: '2026-10-05', amount: net, narration: 'n', into: 'bank', output_tax: Object.assign({ rate: 18 }, heads) },
  tax: { kind: 'gst_18', rate: 18, direction: 'output', door: 'supply', tax_minor: taxMinor, heads: Object.assign({ rate: 18 }, heads), place_of_supply: place }
});
/** the whole body expected, so an extra or missing key fails */
const body = (net, keys) => Object.assign({ kind: 'other_income', date: '2026-10-05', amount: net, narration: 'n', client_ref: REF, class: 'sundry_income', into: 'bank' }, keys.output_tax_heads_minor ? { tax_rate: '18' } : {}, keys);
const sent = (item) => POST.bodyOf(item, null, null);

assert.deepStrictEqual(sent(rated(1000, 18000, { cgst: 90, sgst: 90 }, ASSUMED)), body(1000, { output_tax_minor: 18000, output_tax_heads_minor: { cgst: 9000, sgst: 9000 } }));
ok('1,180.00, the shop state only assumed: 18000 = CGST 9000 + SGST 9000, and NO place_of_supply (the api fills it in and tags it assumed)');
assert.deepStrictEqual(sent(rated(1000, 18000, { cgst: 90, sgst: 90 }, { state: '33', source: 'given', assumed: false })), body(1000, { output_tax_minor: 18000, output_tax_heads_minor: { cgst: 9000, sgst: 9000 }, place_of_supply: '33' }));
ok('1,180.00, the same state picked by a person: place 33 is sent');
assert.deepStrictEqual(sent(rated(1000, 18000, { igst: 180 }, GIVEN)), body(1000, { output_tax_minor: 18000, output_tax_heads_minor: { igst: 18000 }, place_of_supply: '29' }));
ok("1,180.00 across the state, from the customer's record: IGST 18000, place 29 is sent (the api knows no customer here)");
assert.deepStrictEqual(sent(rated(848.3, 15270, { cgst: 76.35, sgst: 76.35 }, ASSUMED)), body(848.3, { output_tax_minor: 15270, output_tax_heads_minor: { cgst: 7635, sgst: 7635 } }));
assert.deepStrictEqual(sent(rated(848.31, 15269, { igst: 152.69 }, GIVEN)), body(848.31, { output_tax_minor: 15269, output_tax_heads_minor: { igst: 15269 }, place_of_supply: '29' }));
ok("1,001.00: the odd paisa stays the engine's (15270 inside, 15269 across) and the heads add up to the tax");

// the other direction: a one-head pack sends the body it always did
const single = { ref: REF, currency: 'AUD', event: { type: 'other_income', class: 'sundry_income', date: '2026-10-05', amount: 1000, narration: 'n', into: 'bank', output_tax: { rate: 10, gst: 100 } }, tax: { kind: 'taxable', rate: 10, direction: 'output', tax_minor: 10000 } };
assert.deepStrictEqual(sent(single), body(1000, { output_tax_minor: 10000 }));
ok('a one-head pack (AU, NZ, AE): output_tax_minor alone, no heads and no place');

assert.ok(/currency: proposalField_\(proposal, 'currency'\)/.test(fs.readFileSync(pub('app/bank-preview-line.js'), 'utf8')));
ok('the sheet line carries the currency the engine worked in');
assert.strictEqual(PICK.listed([{ value: '33' }], '33'), true);
assert.strictEqual(PICK.listed([{ value: '33' }], '29'), false);
ok('state-pick: a code is listed or not');
console.log(ran + ' passed');
