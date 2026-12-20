'use strict';
// @type: unit
/**
 * bank-receipt-allocate.test.cjs - receipt allocation, the web half (laneBankAnswers, 5 Dec 2026; engines #231: a customer receipt the owner named that is exactly ONE open invoice is pre-selected; several open invoices are carried as open_bills). No browser.
 * FINDING   the Bank sheet posted a customer receipt with allocate 'none', so on a cash-basis shop BAS 1A stayed 0.00 until the receipt was matched in Dues.
 * OWNS      the proof that (1) a receipt carrying the engine's `against` posts with that ONE allocation and NO `allocate` key, on the BANK LINE's date (the cash basis reads the allocation's date); a receipt with no `against` still waits on account; (2) the picker "Which invoice did they pay?": a pick is ONE allocation capped at the invoice's open amount, the rest stays on the customer's account (the existing excess acknowledge), money out unchanged; (3) one invoice is settled once across the lines of a statement (the running open); (4) a new answer for who it is clears the pick, and a posted receipt carries its capped allocation, never the raw pick.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const POST = require('../public/app/cap-bank-post.js');
globalThis.CBMoney = globalThis.CBMoney || require('../public/engine/money.js'); /* the page loads the money unit first (root.CBMoney) */
const Line = require('../public/app/bank-preview-line.js');
const src = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const line = { date: '2026-10-14', credit_minor: 110000, debit_minor: 0, narration: 'ACME PAYMENTS REF 8812' };
const base = { ref: 'bank:abc-1', currency: 'AUD', line, event: { type: 'payment_received', mode: 'bank', party: 'c1', date: '2026-10-14' }, ticked: true };

const withInvoice = POST.paymentBodyOf(Object.assign({}, base, { against: [{ against_ref: 'INV-1', bill_no: 'INV-1', amount_minor: 110000 }] }), 'c1', null);
assert.deepStrictEqual(withInvoice.allocations, [{ against_ref: 'INV-1', amount_minor: 110000 }], 'the ONE allocation: the invoice and the whole figure');
assert.ok(!('allocate' in withInvoice), 'a named invoice is posted against, never "allocate none"');
assert.strictEqual(withInvoice.amount_minor, 110000);
assert.strictEqual(withInvoice.received_at, '2026-10-14', "the cash basis reads the allocation's own date: the bank line's day");
assert.strictEqual(withInvoice.direction, 'in');
assert.strictEqual(withInvoice.client_ref, 'bank:abc-1', 'a second press answers the first payment');
const onAccount = POST.paymentBodyOf(base, 'c1', null);
assert.strictEqual(onAccount.allocate, 'none');
assert.ok(!('allocations' in onAccount), 'nothing is allocated by guess');
ok('a receipt carrying against posts one allocation on the line date; with none it waits on account');

const proposal = (minor, extra) => Object.assign({ event: { type: 'payment_received', mode: 'bank', party: 'c1' }, amount_minor: minor }, extra || {});
let p = Line.withBillPick(proposal(110000), { against_ref: 'INV-1', bill_no: 'INV-1', amount_minor: 80000 }, 'AUD');
assert.deepStrictEqual(p.against, [{ against_ref: 'INV-1', bill_no: 'INV-1', amount_minor: 80000 }], '1,100.00 against an open 800.00: the allocation is capped at what is open');
assert.strictEqual(p.on_account_minor, 30000, 'the 300.00 stays on the customer account');
p = Line.withBillPick(proposal(5000), { against_ref: 'INV-2', amount_minor: 12000 }, 'AUD');
assert.deepStrictEqual(p.against, [{ against_ref: 'INV-2', bill_no: null, amount_minor: 5000 }], 'a 50.00 line against an open 120.00 allocates the 50.00; the invoice stays open');
assert.strictEqual(p.on_account_minor, 0);
const out = Line.withBillPick({ event: { type: 'payment_made' }, amount_minor: 5000 }, { against_ref: 'B-1', amount_minor: 5000 }, 'AUD');
assert.deepStrictEqual(out.against, [{ against_ref: 'B-1', amount_minor: 5000 }], 'money out: the existing pick, unchanged');
/* money-std3: odd cents and each currency's decimals give the plain figures of the old subtraction; no currency is refused */
[[110001, 80007, 'AUD'], [333, 999, 'JPY'], [12345, 12344, 'KWD'], [1, 1, 'AUD']].forEach((one) => { const q = Line.withBillPick(proposal(one[0]), { against_ref: 'X', amount_minor: one[1] }, one[2]), paid = Math.min(one[1], one[0]); assert.strictEqual(q.on_account_minor, Math.max(0, one[0] - paid), 'on account as the plain subtraction, ' + one[2]); assert.strictEqual(q.against[0].amount_minor, paid); });
assert.throws(() => Line.withBillPick(proposal(5000), { against_ref: 'X', amount_minor: 100 }), /currency/i, 'no currency is refused, never taken as the shop\'s');
ok('a pick makes ONE allocation capped at the invoice open amount, the rest stays on account; money out unchanged');

const preview = { items: [{ key: 'k1', openBills: [{ ref: 'INV-1', bill_no: 'INV-1', open_minor: 80000 }] }], billPick: {} };
assert.strictEqual(Line.pickBill(preview, 'k1', 'INV-9').ok, false, 'an invoice that is not offered is no pick');
assert.deepStrictEqual(Line.pickBill(preview, 'k1', 'INV-1'), { ok: true });
assert.deepStrictEqual(preview.billPick.k1, { against_ref: 'INV-1', bill_no: 'INV-1', amount_minor: 80000 });
ok('pickBill keeps only an invoice the line offered');

const opts = { currency: 'AUD', suggestOpts: { open_items: [{ ref: 'INV-1', open_minor: 12000 }] } }, run = { billUsed: {} };
const first = Line.billsUsed(run, opts, proposal(12000, { against: [{ against_ref: 'INV-1', amount_minor: 12000 }] }));
assert.strictEqual(first.against.length, 1);
const second = Line.billsUsed(run, opts, proposal(12000, { against: [{ against_ref: 'INV-1', amount_minor: 12000 }] }));
assert.ok(!second.against, 'the invoice is used up: the second receipt stays on account (no refusal at Add)');
const left = Line.billsUsed(run, opts, proposal(5000, { open_bills: [{ ref: 'INV-1', open_minor: 12000 }, { ref: 'INV-2', open_minor: 3000 }] }));
assert.deepStrictEqual(left.open_bills.map((b) => b.ref), ['INV-2'], 'the invoice the earlier line used up is no longer offered');
ok('one invoice is settled once across the lines of a statement (running open)');

assert.ok(src('app/bank-preview.js').includes('credit_minor > 0) delete preview.billPick[key]'), 'a new answer for who it is clears the invoice picked for the old answer');
assert.ok(src('app/bank-preview-post.js').includes("!(item.event && item.event.type === 'payment_received')"), 'the posted receipt carries its capped allocation, never the raw pick');
const asks = src('app/bank-preview-ui-asks.js'), ui = src('app/bank-preview-ui.js');
const words = src('app/bank-words.js');
assert.ok(asks.includes('BKS017-S13') && asks.includes('BKS017-B42') && asks.includes("say('whichInvoice')") && asks.includes('Use this invoice'), 'the picker codes and its words from the one catalogue');
assert.ok(words.includes('Which invoice did they pay?') && words.includes('Choose an invoice first.'), 'the question and the refusal are written once (bank-words.js)');
assert.ok(ui.includes('invoicepick: function') && ui.includes('ctx.invoiceBox(item)'), 'the picker is wired to the row panel and the press');
assert.ok(src('app/bank-preview-ui-parts.js').includes('ctx.invoiceBox ? ctx.invoiceBox(item)'), "the sheet's OPEN ROW shows the picker too (signed-in walk 5 Dec: a Ready receipt row had no picker)");
ok('a party change clears the pick; a posted receipt carries the capped allocation; the picker is coded and wired');
console.log(ran + ' passed');
