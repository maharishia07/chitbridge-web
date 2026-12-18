'use strict';
// @type: unit
/**
 * bank-no-guessed-party-1218.test.cjs - bank redesign 1218, FW-05 (Fable walk 18 Dec): answering a line by account only makes no supplier. A payee the bank's words guessed is a RULE (payee memory), never a party; only a party the owner named or picked is made.
 * OWNS      the proof, with the web's adopted engines, that (1) a money-out line the bank's words name a payee for carries a guessed new party before any answer, (2) answered by account only the line carries NO party, so Add makes no supplier and takes no P-number,
 *           (3) after the owner names the party ("Add as supplier" with their own name) and answers, the line carries exactly that party, with the owner's name.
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
const text = ['Date,Description,Debit,Credit,Balance', '04/11/2026,PAYMENT TO BRIGHTGRID ENERGY,120.00,,'].join('\n');
const make = async (api) => {
  const ctl = Preview.create({
    engine: { recon: globalThis.CBBankRecon, project: globalThis.CBBankProject, entry: globalThis.CBBankEntry, statementCheck: globalThis.CBBankStatementCheck },
    currency: 'AUD', account: '1500', ledger: () => ({ lines: [], opening_minor: 0, posted_refs: [] }), post: api ? Post.adapter({ api, who: { role: 'owner' } }) : async () => ({ ok: true }), paidSales: async () => [], lockedMonth: () => null, statementCurrency: () => 'AUD',
    amountText: (value) => String(Preview.minorOf(value)), postable: Post.POSTABLE, typeOf: Post.typeOf, taxRegistered: true, place: Place.placeOf,
    suggestOpts: Object.assign({ country: 'AU', learned: [], parties: [], open_items: [], own_accounts: [], card_sales: [] }, Place.shopOpt()), parseOpts: { country: 'AU', currency: 'AUD' }
  });
  ctl.answer('gst_basis', 'cash');
  await ctl.load(text, 'a.csv');
  return ctl;
};
const first = (ctl) => ctl.view().items[0];
(async () => {
  const one = await make();
  const before = first(one).party;
  assert.ok(before && before.status === 'new', 'the bank words guess a new payee before any answer: ' + JSON.stringify(before));
  ok('a guessed payee is carried as a new party before the owner answers');
  assert.strictEqual(one.resolveLine(first(one).key, { account: 'bank_charges', tax_kind: 'gst_free' }).ok, true);
  assert.ok(!first(one).party, 'answered by account only: no party, so no supplier is made: ' + JSON.stringify(first(one).party));
  ok('answered by account only: no party on the line (no supplier, no P-number)');
  const two = await make();
  assert.strictEqual(two.editParty(first(two).key, { status: 'new', name: 'Brightgrid Energy Pty', kind: 'supplier' }).ok, true);
  assert.strictEqual(two.resolveLine(first(two).key, { account: 'bank_charges', tax_kind: 'gst_free' }).ok, true);
  const named = first(two).party;
  assert.ok(named && named.status === 'new' && named.name === 'Brightgrid Energy Pty', 'the named party stays: ' + JSON.stringify(named));
  ok('a party the owner named is kept, with the owner\'s own name');
  /* the same two ways through the post: the supplier door (POST a new party) is knocked on once for a named party and never for an account-only answer */
  const posted = async (name) => {
    const calls = [], api = async (key, o) => (calls.push([key, o && o.body]), key === 'supAdd' ? { supplier: { party_id: 'p-new', name: o.body.name } } : { entry_no: 'MJ-1', id: 'e1' });
    const ctl = await make(api), line = () => ctl.view().items[0];
    if (name) assert.strictEqual(ctl.editParty(line().key, { status: 'new', name, kind: 'supplier' }).ok, true);
    assert.strictEqual(ctl.resolveLine(line().key, { account: 'bank_charges', tax_kind: 'gst_free' }).ok, true);
    if (ctl.tick) ctl.tick(line().key);
    const done = await ctl.postReady(() => {});
    return { calls, done };
  };
  const plain = await posted('');
  assert.strictEqual(plain.calls.filter((one) => one[0] === 'supAdd').length, 0, 'account only: the supplier door is never knocked on: ' + JSON.stringify(plain.calls.map((one) => one[0])) + ' ' + JSON.stringify(plain.done));
  ok('account only, posted: no supplier is made');
  const named2 = await posted('Brightgrid Energy Pty');
  const doors = named2.calls.filter((one) => one[0] === 'supAdd');
  assert.strictEqual(doors.length, 1, 'a named party: exactly one supplier made: ' + JSON.stringify(named2.calls.map((one) => one[0])) + ' ' + JSON.stringify(named2.done));
  assert.strictEqual(doors[0][1].name, 'Brightgrid Energy Pty');
  ok('a named party, posted: exactly one supplier, with the owner\'s name');
  console.log(ran + ' passed');
})().catch((error) => { console.log('XX ' + (error && error.stack || error)); process.exit(1); });
