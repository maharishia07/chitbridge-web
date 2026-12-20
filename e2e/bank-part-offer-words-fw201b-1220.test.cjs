'use strict';
// @type: unit
/**
 * bank-part-offer-words-fw201b-1220.test.cjs - FW2-01 (b): a customer's part payment is offered against the one open invoice, in words: "part of S2, 1,100.00 of 2,200.00 open".
 * OWNS      the proof that (1) CBBankWords.partOf says the offer ONCE, (2) the line's sentence for the engine's part offer (against[0].open_minor > amount_minor) reads "<customer> paid part of S2, ...",
 *           (3) a payment that settles the whole invoice (open_minor = amount) and a bill we pay keep their old sentence, (4) the real engine (adopted v1.162.0 bank-recon) makes the offer at low confidence with open_minor.
 * HAND FIGURES  S2 = 2,200.00; a customer line of 1,100.00 -> "part of S2, 1,100.00 of 2,200.00 open"; second part, same words once S2 is 2,200.00 open again in the test books.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert'), fs = require('fs'), vm = require('vm');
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
/* the engine wants the real regulation pack at load: run the adopted tax bundle in a vm sandbox as the page does (window is the global) and hand the pack over */
{
  const sandbox = { console }; sandbox.window = sandbox; vm.createContext(sandbox);
  const load = (name) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'engine', name + '.js'), 'utf8'), sandbox);
  load('tax'); globalThis.CBRegulation = sandbox.CBRegulation;
  ['units', 'money', 'chart', 'accounts-packs', 'posting-voucher', 'posting-bad-debt', 'posting-rcm-base', 'posting-depreciation', 'posting'].forEach(load); /* the page's own order */
  globalThis.CBPosting = sandbox.CBPosting;
  load('bank-entry'); globalThis.CBBankEntryRated = sandbox.CBBankEntryRated; globalThis.CBBankEntryTakings = sandbox.CBBankEntryTakings;
}
const Recon = require(app('../engine/bank-recon.js'));
const recon = (Recon && Recon.suggest) ? Recon : globalThis.CBBankRecon;
if (recon && recon.suggest) {
  const open_items = [{ ref: 'r2', bill_no: 'S2', party: 'p1', kind: 'invoice', open_minor: 220000, due: '2026-12-01' }];
  const answer = recon.suggest({ date: '2026-12-10', credit_minor: 110000, description: 'HARBOUR CAFE PART S2' }, { parties: [{ id: 'p1', name: 'Harbour Cafe', type: 'customer' }], open_items });
  assert.strictEqual(answer.rule, 'open_part');
  assert.strictEqual(answer.confidence, 'low');
  assert.strictEqual(answer.against[0].open_minor, 220000);
  ok('the adopted engine offers it: rule open_part, low, against[0].open_minor 2,200.00');
}
console.log(ran + ' passed');
