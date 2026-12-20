'use strict';
// @type: unit
/**
 * bank-part-offer-words-fw201b-1220.test.cjs - FW2-01 (b): a customer's part payment is offered against the one open invoice, in words: "part of S2, 1,100.00 of 2,200.00 open".
 * OWNS      the proof that (1) CBBankWords.partOf says the offer ONCE, (2) the line's sentence for the engine's part offer (against[0].open_minor > amount_minor) reads "<customer> paid part of S2, ...",
 *           (3) a payment that settles the whole invoice (open_minor = amount) and a bill we pay keep their old sentence, (the engine's own offer is proved by engines tests/bank-recon-part-payment.test.js and the SIT business run).
 * HAND FIGURES  S2 = 2,200.00; a customer line of 1,100.00 -> "part of S2, 1,100.00 of 2,200.00 open"; second part, same words once S2 is 2,200.00 open again in the test books.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const app = (f) => path.join(__dirname, '..', 'public', 'app', f);
globalThis.CBBankEntry = { whatIsThis: () => ({ items: [] }) };
globalThis.CBBankWords = require(app('bank-words.js'));
const Parts = require(app('bank-preview-ui-parts.js'));
const money = (m) => (m / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ctx = { cfg: { country: 'AU', accountName: () => '' }, escapeHtml: (s) => s, amountText: money };
Parts.build(ctx);
let ran = 0;
const ok = (n) => console.log('ok  ' + n) || ran++;
assert.strictEqual(CBBankWords.partOf('S2', '1,100.00', '2,200.00'), 'part of S2, 1,100.00 of 2,200.00 open');
ok('the helper says "part of S2, 1,100.00 of 2,200.00 open"');
const item = (against, type) => ({ event: { type: type || 'payment_received', party: 'p1' }, partyName: 'Harbour Cafe', against: [against] });
assert.strictEqual(ctx.againstSaid(item({ against_ref: 'r2', bill_no: 'S2', amount_minor: 110000, open_minor: 220000 })), 'Harbour Cafe paid part of S2, 1,100.00 of 2,200.00 open.');
ok('the part offer reads by name, with both figures');
assert.strictEqual(ctx.againstSaid(item({ against_ref: 'r2', bill_no: 'S2', amount_minor: 110000, open_minor: 110000 })), 'Harbour Cafe paid invoice S2: 1,100.00.');
assert.strictEqual(ctx.againstSaid(item({ against_ref: 'r2', bill_no: 'S2', amount_minor: 110000 })), 'Harbour Cafe paid invoice S2: 1,100.00.');
ok('a payment that settles the invoice (or carries no open_minor) keeps its old sentence');
assert.ok(!/part of/.test(ctx.againstSaid(item({ against_ref: 'b1', bill_no: 'B9', amount_minor: 100, open_minor: 500 }, 'payment_made'))));
ok('a bill we pay is not worded as a part offer');
console.log(ran + ' passed');
