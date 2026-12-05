'use strict';
// @type: unit
/**
 * bank-receipt-allocate.test.cjs - receipt allocation, the web half (laneBankAnswers, 5 Dec 2026; engines: a customer receipt the owner named that is exactly ONE open invoice is pre-selected against it). No browser.
 * FINDING   the Bank sheet posted a customer receipt with allocate 'none', so on a cash-basis shop BAS 1A stayed 0.00 until the receipt was matched in Dues.
 * OWNS      the proof that a receipt line carrying the engine's `against` posts with that ONE allocation (the invoice, the line's whole figure) and NO `allocate` key; that the receipt's date is the BANK LINE's (the cash basis reads the allocation's own date); and that a receipt with no `against` still waits on account (allocate none), so nothing is allocated by guess.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const assert = require('assert');
const POST = require('../public/app/cap-bank-post.js');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const line = { date: '2026-10-14', credit_minor: 110000, debit_minor: 0, narration: 'ACME PAYMENTS REF 8812' };
const base = { ref: 'bank:abc-1', line, event: { type: 'payment_received', mode: 'bank', party: 'c1', date: '2026-10-14' }, ticked: true };

const withInvoice = POST.paymentBodyOf(Object.assign({}, base, { against: [{ against_ref: 'INV-1', bill_no: 'INV-1', amount_minor: 110000 }] }), 'c1', null);
assert.deepStrictEqual(withInvoice.allocations, [{ against_ref: 'INV-1', amount_minor: 110000 }], 'the ONE allocation: the invoice and the whole figure');
assert.ok(!('allocate' in withInvoice), 'a named invoice is posted against, never "allocate none"');
assert.strictEqual(withInvoice.amount_minor, 110000);
assert.strictEqual(withInvoice.received_at, '2026-10-14', 'the cash basis reads the allocation\'s own date: the bank line\'s day');
assert.strictEqual(withInvoice.direction, 'in');
assert.strictEqual(withInvoice.client_ref, 'bank:abc-1', 'a second press answers the first payment');
ok('a receipt carrying the engine\'s against posts with that one allocation, no allocate key, the bank line\'s date');

const onAccount = POST.paymentBodyOf(base, 'c1', null);
assert.strictEqual(onAccount.allocate, 'none');
assert.ok(!('allocations' in onAccount), 'nothing is allocated by guess');
ok('a receipt with no against still waits on account (allocate none)');
console.log(ran + ' passed');
