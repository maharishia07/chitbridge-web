/* tests/money-std-bank-bills-used.test.cjs: billsUsed (public/app/bank-preview-line.js) keeps ONE invoice settled once across a statement through the money value type (CBMoney.addMinor / diffMinor / compareMinor in the account's currency), same figures as the bare + and - gave.
 * CALLED BY ci.yml (web check). Pure: no page, no network. Hand figures, made up. */
'use strict';
const assert = require('assert');
globalThis.CBMoney = require('../public/engine/money.js');
const Line = require('../public/app/bank-preview-line.js');
const opts = (open) => ({ currency: 'AUD', suggestOpts: { open_items: open } });
const receipt = (against, bills) => ({ event: { type: 'payment_received' }, against, on_account_minor: 0, open_bills: bills });
const preview = { billUsed: {} };
const open = [{ ref: 'INV-1', open_minor: 10000 }];
const first = Line.billsUsed(preview, opts(open), receipt([{ against_ref: 'INV-1', amount_minor: 6000 }], [{ ref: 'INV-1', open_minor: 10000 }, { ref: 'INV-2', open_minor: 500 }]));
assert.deepStrictEqual(first.against, [{ against_ref: 'INV-1', amount_minor: 6000 }]);
assert.deepStrictEqual(first.open_bills.map((bill) => [bill.ref, bill.open_minor]), [['INV-1', 4000], ['INV-2', 500]], 'the open bill shows what is left after the first receipt');
assert.strictEqual(preview.billUsed['INV-1'], 6000);
const second = Line.billsUsed(preview, opts(open), receipt([{ against_ref: 'INV-1', amount_minor: 5000 }], null));
assert.strictEqual(second.against, null, 'a second receipt that would pass the open amount (6000 + 5000 > 10000) is dropped');
assert.strictEqual(preview.billUsed['INV-1'], 6000);
const third = Line.billsUsed(preview, opts(open), receipt([{ against_ref: 'INV-1', amount_minor: 4000 }], [{ ref: 'INV-1', open_minor: 4000 }]));
assert.deepStrictEqual(third.against, [{ against_ref: 'INV-1', amount_minor: 4000 }], '6000 + 4000 = the whole 10000 still fits');
assert.deepStrictEqual(third.open_bills, [], 'a bill with nothing left is not offered');
console.log('money-std-bank-bills-used: 6 ok');
