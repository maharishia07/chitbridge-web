'use strict';
// @type: unit
/**
 * bank-refusal-way-1218.test.cjs - bank redesign 1218 (FW-02): an answer for the other side is still refused (the check stays in the engine), and the refusal now names the way out.
 * OWNS      the proof, with the web's adopted engines, that (1) an expense answer on a line of money in is refused with "This is money in. Pick an income account, or Something else.", (2) an income answer on money out is refused with
 *           "This is money out. Pick an expense account, or Something else.", (3) every such refusal names an action (Pick ... or Something else), (4) the right side is still accepted, (5) a refusal of another kind is passed on as the engine said it.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const WEB = path.join(__dirname, '..', 'public');
globalThis.window = globalThis; globalThis.self = globalThis;
globalThis.tx = (words) => words;
globalThis.esc = (value) => String(value == null ? '' : value);
const engine = (name) => vm.runInThisContext(fs.readFileSync(path.join(WEB, 'engine', name + '.js'), 'utf8'), { filename: name });
require(path.join(WEB, 'app/shop-time.js'));
['money', 'locale', 'govcontext', 'tax', 'profilemap', 'jurisdiction', 'chart', 'accounts-packs', 'posting-voucher', 'posting-bad-debt', 'posting-rcm-base', 'posting', 'bank-files', 'bank-json', 'bank-recon-match', 'bank-brs', 'bank-recon', 'bank-project', 'bank-entry'].forEach(engine);
globalThis.CBProfileMap = globalThis.CBProfileMap || require(path.join(WEB, 'engine/profilemap.js'));
globalThis.CBStatePick = require(path.join(WEB, 'app/state-pick.js'));
globalThis.CBBankWords = require(path.join(WEB, 'app/bank-words.js'));
globalThis.CBBankPreviewCheck = require(path.join(WEB, 'app/bank-preview-check.js'));
const Place = require(path.join(WEB, 'app/bank-place.js'));
const Preview = require(path.join(WEB, 'app/bank-preview.js'));
const Post = require(path.join(WEB, 'app/cap-bank-post.js'));
const Line = require(path.join(WEB, 'app/bank-preview-line.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const text = ['Date,Description,Debit,Credit,Balance', '04/11/2026,CARD PURCHASE ZZ ONE,50.00,,', '05/11/2026,PAYMENT FROM ZZ TWO,,70.00,'].join('\n');
(async () => {
  const ctl = Preview.create({
    engine: { recon: globalThis.CBBankRecon, project: globalThis.CBBankProject, entry: globalThis.CBBankEntry, statementCheck: globalThis.CBBankStatementCheck },
    currency: 'AUD', account: '1500', ledger: () => ({ lines: [], opening_minor: 0, posted_refs: [] }), post: async () => ({ ok: true }), paidSales: async () => [], lockedMonth: () => null, statementCurrency: () => 'AUD',
    amountText: (value) => String(Preview.minorOf(value)), postable: Post.POSTABLE, typeOf: Post.typeOf, taxRegistered: true, place: Place.placeOf,
    suggestOpts: Object.assign({ country: 'AU', learned: [], parties: [], open_items: [], own_accounts: [], card_sales: [] }, Place.shopOpt()), parseOpts: { country: 'AU', currency: 'AUD' }
  });
  ctl.answer('gst_basis', 'cash');
  await ctl.load(text, 'a.csv');
  const items = ctl.view().items, out = items.filter((one) => one.line.debit_minor > 0)[0], moneyIn = items.filter((one) => one.line.credit_minor > 0)[0];
  const expense = { kind: 'expense', account: 'bank_charges', tax_kind: 'gst_free' }, income = { kind: 'other_income', account: 'sundry_income', tax_kind: 'taxable' };
  const inRefused = ctl.resolveLine(moneyIn.key, expense);
  assert.strictEqual(inRefused.ok, false);
  assert.strictEqual(inRefused.why, 'This is money in. Pick an income account, or Something else.');
  const outRefused = ctl.resolveLine(out.key, income);
  assert.strictEqual(outRefused.ok, false);
  assert.strictEqual(outRefused.why, 'This is money out. Pick an expense account, or Something else.');
  ok('the other side is refused and the words name the way out, both ways');
  [inRefused.why, outRefused.why].forEach((why) => assert.ok(/\bPick\b.*\baccount\b.*\bor Something else\.$/.test(why), 'names an action: ' + why));
  ok('every side refusal names an action (Pick ... or Something else)');
  assert.strictEqual(ctl.resolveLine(out.key, expense).ok, true);
  assert.strictEqual(ctl.resolveLine(moneyIn.key, income).ok, true);
  ok('the right side is still accepted');
  assert.strictEqual(Line.wayOut('Pick an account from the list first.'), 'Pick an account from the list first.');
  assert.strictEqual(Line.wayOut(undefined), undefined);
  ok('a refusal of another kind passes through as the engine said it');
  console.log(ran + ' passed');
})().catch((error) => { console.log('XX ' + (error && error.stack || error)); process.exit(1); });
