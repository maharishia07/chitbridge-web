'use strict';
// @type: unit
/**
 * bank-part-accept-1225.test.cjs - the two controller doors of a group Accept (25 Dec, found on a box: At least 100 then Accept kept the answer on the held 418.00, its taught rule moved 152 lines out of Needs you).
 * OWNS      the proof, with the web's adopted engines, that (1) checkpoint() gives a function that puts every answer and taught rule back, (2) resolveMany(keys, answer, true) teaches no rule and leaves the other lines of the payee as they were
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
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const text = ['Date,Description,Debit,Credit,Balance', '02/11/2026,PUMPHOUSE CARD PURCHASE,61.60,,', '03/11/2026,PUMPHOUSE CARD PURCHASE,418.00,,', '04/11/2026,PUMPHOUSE CARD PURCHASE,44.00,,', '05/11/2026,PUMPHOUSE CARD PURCHASE,55.00,,'].join('\n');
const make = async () => {
  const ctl = Preview.create({
    engine: { recon: globalThis.CBBankRecon, project: globalThis.CBBankProject, entry: globalThis.CBBankEntry, statementCheck: globalThis.CBBankStatementCheck },
    currency: 'AUD', statementCurrency: () => 'AUD', account: '1500', ledger: () => ({ lines: [], opening_minor: 0, posted_refs: [] }), post: async () => ({ ok: true }), paidSales: async () => [], lockedMonth: () => null,
    amountText: (value) => String(Preview.minorOf(value)), postable: Post.POSTABLE, typeOf: Post.typeOf, taxRegistered: true, place: Place.placeOf,
    suggestOpts: Object.assign({ country: 'AU', learned: [], parties: [], open_items: [], own_accounts: [], card_sales: [] }, Place.shopOpt()), parseOpts: { country: 'AU', currency: 'AUD' }
  });
  ctl.answer('gst_basis', 'cash');
  await ctl.load(text, 'a.csv');
  return ctl;
};
const answer = { account: 'bank_charges', tax_kind: 'gst_free' };
/** what a person sees of the lines: standing, whether ready, and what is proposed */
const standing = (ctl, keys) => JSON.stringify(ctl.view().items.filter((item) => !keys || keys.indexOf(item.key) >= 0).map((item) => [item.key, item.state, !!item.ready, item.event || null]));
const rules = (ctl) => Object.keys(ctl.view().taught || {}).filter((key) => ctl.view().taught[key]).length;
(async () => {
  const ctl = await make();
  assert.strictEqual(ctl.view().items.length, 4, 'the statement is read: ' + JSON.stringify([ctl.view().refusal, ctl.view().parsed, ctl.view().items]));
  const keys = ctl.view().items.map((item) => item.key), others = [keys[0], keys[2], keys[3]], held = [keys[1]];
  const before = standing(ctl), otherBefore = standing(ctl, others);
  const undo = ctl.checkpoint();
  ctl.resolveMany(held, answer);
  assert.ok(rules(ctl) > 0, 'a plain answer on one line teaches a rule: ' + JSON.stringify(ctl.view().items.map((item) => item.event || null)));
  assert.notStrictEqual(standing(ctl, others), otherBefore, 'the fault this guards: that rule changes the other lines of the payee: ' + standing(ctl));
  undo();
  assert.strictEqual(standing(ctl), before, 'checkpoint: the answers and what they taught are gone');
  assert.strictEqual(rules(ctl), 0);
  ok('checkpoint(): puts back every answer and taught rule');
  ctl.resolveMany(held, answer, true);
  assert.strictEqual(rules(ctl), 0, 'a part of a payee teaches nothing (so nothing is sent to the server either: bkshKeepTaught sends view().taught)');
  assert.strictEqual(standing(ctl, others), otherBefore, 'the lines not picked keep their standing');
  ok('resolveMany(..., true): the picked line is answered, no rule, the rest untouched');
  ctl.resolveLine(keys[1], answer);
  assert.ok(rules(ctl) > 0, 'a single answer outside the board teaches as it did');
  ok('a single answer still teaches');
  console.log(ran + ' checks passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
