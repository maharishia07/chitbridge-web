'use strict';
// @type: unit
/**
 * bank-income-state-1214.test.cjs - India money in: the Bank sheet hands the engine the shop's state and the person's pick, and the line carries its output tax by head (IN-new-4, api #1809 / #1814).
 *
 * OWNS      the proof, with the web's own adopted engines (bank-entry, bank-recon v1.148.0), that (1) 1,180.00 at 18% inside the state is 18000 = CGST 9000 + SGST 9000 and across the state IGST 18000, (2) 1,001.00 is 15270 inside
 *           (7635 + 7635) and 15269 across, (3) AU 1,100.00 is GST 10000 as before, (4) a shop whose state is not known waits (needs place_of_supply) and says what to add (no picker: a pick would not settle it), (5) the shop's own state is only ASSUMED, said in
 *           words with a picker to change it, and (6) the post body carries the heads and sends the place only when a person gave it.
 *           HAND-COMPUTED (engines #251 body): 1,180.00 intra Cr income 1,000.00 + CGST 90.00 + SGST 90.00 · inter IGST 180.00 · 1,001.00 intra 152.70 (76.35 + 76.35), inter IGST 152.69 · AU 1,100.00 GST 100.00.
 * CALLED BY ci.yml: node e2e/bank-income-state-1214.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'),
  path = require('path'),
  vm = require('vm'),
  assert = require('assert');
const WEB = path.join(__dirname, '..', 'public');
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.tx = (words) => words;
globalThis.esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); /* the page's one esc (app/helpers.js), as the page has it */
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
const { pageText } = require('./lib/page-text.cjs');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

/** one credit line of the given amount, answered as other income (sundry income, 18% / the pack's taxable kind), with the shop's state read from a profile answer and an optional person's pick */
async function income(country, shopState, amount, pick) {
  const currency = country === 'IN' ? 'INR' : 'AUD';
  await Place.warm(async () => ({ invoice_party: { state_code: shopState } }));
  const ctl = Preview.create({
    engine: { recon: globalThis.CBBankRecon, project: globalThis.CBBankProject, entry: globalThis.CBBankEntry, statementCheck: globalThis.CBBankStatementCheck },
    currency, account: '1500', ledger: () => ({ lines: [], opening_minor: 100000, posted_refs: [] }), post: async () => ({ ok: true }), paidSales: async () => [], lockedMonth: () => null, statementCurrency: () => currency,
    amountText: (value) => String(Preview.minorOf(value)), postable: Post.POSTABLE, typeOf: Post.typeOf, taxRegistered: true, place: Place.placeOf,
    suggestOpts: Object.assign({ country, learned: [], parties: [], open_items: [], own_accounts: [], card_sales: [] }, Place.shopOpt()), parseOpts: { country, currency }
  });
  ctl.answer('gst_basis', 'cash');
  await ctl.load(['Date,Description,Debit,Credit,Balance', '24/10/2026,MISC CREDIT SERVICE FEE,,' + amount + ',2000.00'].join('\n'), 'i.csv');
  const key = ctl.view().items[0].key;
  assert.strictEqual(ctl.resolveLine(key, { kind: 'other_income', account: 'sundry_income', tax_kind: country === 'IN' ? 'gst_18' : 'taxable' }).ok, true);
  if (pick) ctl.place(key, pick);
  const item = ctl.view().items[0];
  const legs = {};
  (item.entry ? item.entry.lines : []).forEach((leg) => { legs[leg.code] = (legs[leg.code] || 0) + leg.dr_minor - leg.cr_minor; });
  return { item, legs, ctl };
}
const heads = (item) => Object.assign({}, item.tax.heads, { rate: undefined });

(async () => {
  let r = await income('IN', '29', '1180.00');
  assert.strictEqual(r.item.tax.tax_minor, 18000);
  assert.deepStrictEqual([r.item.tax.heads.cgst, r.item.tax.heads.sgst, r.item.tax.supply], [90, 90, 'intra']);
  assert.strictEqual(r.item.ready, true);
  ok('IN 1,180.00 inside the state (the shop\'s own, assumed): 18000 = CGST 9000 + SGST 9000, ready');
  r = await income('IN', '29', '1180.00', '27');
  assert.strictEqual(r.item.tax.tax_minor, 18000);
  assert.deepStrictEqual([r.item.tax.heads.igst, r.item.tax.heads.cgst, r.item.tax.supply], [180, undefined, 'inter']);
  ok('IN 1,180.00 across the state (a person picked 27): IGST 18000');
  r = await income('IN', '29', '1001.00');
  assert.strictEqual(r.item.tax.tax_minor, 15270);
  assert.deepStrictEqual([r.item.tax.heads.cgst, r.item.tax.heads.sgst], [76.35, 76.35]);
  ok('IN 1,001.00 inside: 15270 = 7635 + 7635');
  r = await income('IN', '29', '1001.00', '27');
  assert.strictEqual(r.item.tax.tax_minor, 15269);
  assert.strictEqual(r.item.tax.heads.igst, 152.69);
  ok('IN 1,001.00 across: IGST 15269 (the engine\'s own rounding per head)');
  r = await income('AU', '', '1100.00');
  assert.strictEqual(r.item.tax.tax_minor, 10000);
  assert.deepStrictEqual(r.legs, { 1500: 110000, 4290: -100000, 2200: -10000 });
  ok('AU 1,100.00: GST 10000, the entry as before (no state asked, none sent)');

  r = await income('IN', '', '1180.00');
  assert.strictEqual(r.item.needs, 'place_of_supply');
  assert.strictEqual(r.item.ready, false);
  assert.ok(/Your own state is not on file/.test(Place.askHtml(r.item)) && !/bd-place-pick/.test(Place.askHtml(r.item)));
  ok('IN, the shop\'s own state not known: the line waits (needs place_of_supply) and says what to add, with no picker');
  r.ctl.place(r.item.key, '29');
  assert.strictEqual(r.ctl.view().items[0].ready, false);
  ok('a pick does not settle it: the supply is the shop\'s state against the sale\'s, so the line keeps waiting (the api refuses it too)');

  r = await income('IN', '29', '1180.00');
  const said = Place.noteHtml(r.item);
  assert.ok(/Taken as a sale in Karnataka \(your own state\)/.test(said) && /data-testid="bd-place-pick"/.test(said), said);
  ok('the assumed state is said in plain words on the line, with the picker to change it');
  r = await income('IN', '29', '1180.00', '27');
  assert.ok(/Sale in Maharashtra\./.test(Place.noteHtml(r.item)) && !/data-testid="bd-place-pick"/.test(Place.noteHtml(r.item)));
  ok('a state a person picked is said as it is, with no "assumed"');

  const REF = r.item.ref;
  const bodyOf = (item) => Post.bodyOf(item, null, null);
  const assumed = bodyOf((await income('IN', '29', '1180.00')).item);
  assert.deepStrictEqual([assumed.output_tax_minor, assumed.output_tax_heads_minor, assumed.place_of_supply], [18000, { cgst: 9000, sgst: 9000 }, undefined]);
  const given = bodyOf((await income('IN', '29', '1180.00', '27')).item);
  assert.deepStrictEqual([given.output_tax_minor, given.output_tax_heads_minor, given.place_of_supply], [18000, { igst: 18000 }, '27']);
  assert.deepStrictEqual([assumed.tax_rate, given.tax_rate, bodyOf((await income('AU', '', '1100.00')).item).tax_rate], ['18', '18', undefined]);
  /* ACC-514: an India credit nobody has answered holds no rate and cannot be added; the rate is the person's pick, never a suggestion already chosen */
  const unanswered = await (async () => {
    await Place.warm(async () => ({ invoice_party: { state_code: '29' } }));
    const ctl = Preview.create({ engine: { recon: globalThis.CBBankRecon, project: globalThis.CBBankProject, entry: globalThis.CBBankEntry, statementCheck: globalThis.CBBankStatementCheck }, currency: 'INR', account: '1500', ledger: () => ({ lines: [], opening_minor: 100000, posted_refs: [] }), post: async () => ({ ok: true }), paidSales: async () => [], lockedMonth: () => null, statementCurrency: () => 'INR', amountText: (value) => String(Preview.minorOf(value)), postable: Post.POSTABLE, typeOf: Post.typeOf, taxRegistered: true, place: Place.placeOf, suggestOpts: Object.assign({ country: 'IN', learned: [], parties: [], open_items: [], own_accounts: [], card_sales: [] }, Place.shopOpt()), parseOpts: { country: 'IN', currency: 'INR' } });
    ctl.answer('gst_basis', 'cash');
    await ctl.load(['Date,Description,Debit,Credit,Balance', '24/10/2026,MISC CREDIT SERVICE FEE,,1180.00,2000.00'].join('\n'), 'i.csv');
    return ctl.view().items[0];
  })();
  assert.ok(!unanswered.ready && !(unanswered.tax && unanswered.tax.tax_minor > 0), 'an unanswered India credit holds no tax and is not ready');
  ok('ACC-514: an India credit with no answer carries no rate and is not ready (the rate is the person\'s pick)');
  ok('the post body: the heads always, the place ONLY when a person gave it (the api tags the assumed one itself); tax_rate with the heads (api #1841), none for a one-head pack');
  assert.ok(REF);

  assert.ok(/Recorded as a sale in Karnataka \(your own state, taken because no other was given\)/.test(Place.postedHtml({ state: '29', source: 'shop', assumed: true })));
  assert.ok(/Recorded as a sale in Maharashtra\.</.test(Place.postedHtml({ state: '27', source: 'given', assumed: false })) && Place.postedHtml(null) === '');
  assert.ok(/place_of_supply: \(reply && reply\.place_of_supply\) \|\| null/.test(fs.readFileSync(path.join(WEB, 'app/cap-bank-post.js'), 'utf8')) && /place_of_supply: reply\.place_of_supply \|\| null/.test(fs.readFileSync(path.join(WEB, 'app/bank-preview-post.js'), 'utf8')));
  ok('after the post the line says the state from the api\'s own answer (assumed said in words), and the answer is carried through the adapter');

  const sheet = fs.readFileSync(path.join(WEB, 'app/cap-bank-sheet.js'), 'utf8');
  assert.ok(/\.\.\.CBBankPlace\.shopOpt\(\)/.test(sheet) && /place: CBBankPlace\.placeOf/.test(sheet) && /CBBankPlace\.warm\(api\)/.test(sheet));
  assert.ok(/bank-place\.js/.test(pageText('accounts.html')));
  ok('the sheet hands the engine the shop\'s state and the pick, and the page loads bank-place.js');
  console.log(ran + ' passed');
})().catch((failure) => {
  console.error(failure);
  process.exit(1);
});
