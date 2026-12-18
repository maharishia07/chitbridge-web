'use strict';
// @type: box
/**
 * bank-reguess-real-1218.cjs - re-guess measured on a real-shaped AU statement: 60 lines SHAPED on a real anonymised AU ANZ statement (the pack stays on the laptop; this file keeps its repeat pattern, with invented payees, dates and amounts).
 * OWNS     the number that decides "done" for re-guess: how many lines a person must answer by hand, one after another in statement order, BEFORE (taught rules are not handed to the engine for other lines) and AFTER (the shipped path).
 * CALLED BY a box run, not CI
 * CARD     16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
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
const text = fs.readFileSync(path.join(__dirname, 'fixtures/bank-anz-shape-60.csv'), 'utf8').trim();
async function run(label, reguess) {
  const realLearned = Line.learnedWith;
  if (!reguess) Line.learnedWith = (opts) => opts && opts.suggestOpts && opts.suggestOpts.learned;
  const ctl = Preview.create({
    engine: { recon: globalThis.CBBankRecon, project: globalThis.CBBankProject, entry: globalThis.CBBankEntry, statementCheck: globalThis.CBBankStatementCheck },
    currency: 'AUD', account: '1500', ledger: () => ({ lines: [], opening_minor: 0, posted_refs: [] }), post: async () => ({ ok: true }), paidSales: async () => [], lockedMonth: () => null, statementCurrency: () => 'AUD',
    amountText: (value) => String(Preview.minorOf(value)), postable: Post.POSTABLE, typeOf: Post.typeOf, taxRegistered: true, place: Place.placeOf,
    suggestOpts: Object.assign({ country: 'AU', learned: [], parties: [], open_items: [], own_accounts: [], card_sales: [] }, Place.shopOpt()), parseOpts: { country: 'AU', currency: 'AUD' }
  });
  ctl.answer('gst_basis', 'cash');
  const loaded = await ctl.load(text, 'anz.csv');
  const open = () => ctl.view().items.filter((item) => item.state === 'needs_you');
  const total = ctl.view().items.length, start = open().length;
  if (start && !global.__shown) { global.__shown = 1; console.log('item keys: ' + Object.keys(open()[0]).join(',')); }
  let hand = 0, refused = 0; const seen = new Set();
  for (let guard = 0; guard < total + 5; guard++) {
    const next = open().filter((item) => !seen.has(item.key))[0];
    if (!next) break;
    seen.add(next.key);
    const credit = !!(next.line && next.line.credit_minor > 0); /* the side of the money, read from the line as the engine parsed it */
    const r = ctl.resolveLine(next.key, credit ? { kind: 'other_income', account: 'sundry_income', tax_kind: 'taxable' } : { kind: 'expense', account: 'bank_charges', tax_kind: 'gst_free' });
    if (r && r.ok === false) { refused++; if (reguess) console.log('  REFUSED "' + String(next.line && next.line.narration).slice(0, 48) + '" -> ' + String(r.why).slice(0, 160)); } else hand++;
  }
  Line.learnedWith = realLearned;
  const left = open().length;
  console.log(label + ': lines=' + total + ' open-at-start=' + start + ' answered-by-hand=' + hand + ' refused=' + refused + ' still-open=' + left + ' load.ok=' + (loaded && loaded.ok));
  return { total, start, hand, left };
}
(async () => {
  const before = await run('BEFORE (no re-guess)', false);
  const after = await run('AFTER  (re-guess)   ', true);
  console.log('RESULT hand-left before=' + before.hand + ' after=' + after.hand + ' of ' + after.total + ' lines (' + (before.hand - after.hand) + ' fewer)');
  process.exit(after.hand < before.hand ? 0 : 1);
})().catch((error) => { console.log('XX ' + (error && error.stack || error)); process.exit(2); });
