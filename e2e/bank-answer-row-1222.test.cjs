'use strict';
// @type: unit
/**
 * bank-answer-row-1222.test.cjs - FW3-01 (walk 22 Dec 2026): answering a bank line is remembered once and asked in the row.
 *
 * OWNS      the proof that (1) the owner's answer is copied BEFORE the post, so the rule is kept after it (bkshPostReady), (2) the inline Add posts only its own line, reads the books again, then opens the next line,
 *           (3) the tax invoice word travels with the rule and comes back (bkrServerRule / bkrEngineRule), and the rule is re-read with it (withRuleInvoice), (4) the books' counted guess stands aside for an owner's rule on the same payee (a longer books phrase never beats it),
 *           (5) a Yes re-check sees a changed tax kind or amount, (6) a line carrying a guess counts under Guessed, (7) a party is named, never shown by its id (BANK-YES-UUID-1)
 * HAND FIGURES  made-up lines: BRIGHTGRID ENERGY A$110.00 (11000 minor) answered Electricity, taxable supply, tax invoice held; the same words at A$220.00 are another amount
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const load = (files, extra) => {
  const ctx = vm.createContext(Object.assign({ console, String, Number, Object, Array, Math, RegExp, JSON, Set, Promise, tx: (t) => t, txf: (t, b) => t.replace(/\{(\w+)\}/g, (_, k) => b[k]), bkstE: String, bkbE: String, bkQuiet() {} }, extra));
  files.forEach((f) => vm.runInContext(app(f), ctx, { filename: f }));
  return ctx;
};

(async () => {
  /* (1) the answer is copied before the post */
  const BK1 = { ctl: { view: () => ({ taught: { l1: { id: 'out:BRIGHTGRID_ENERGY' } } }), postReady: async () => { BK1.ctl.view = () => ({ taught: {} }); return { added: 1 }; }, only: () => '' } };
  await vm.runInContext('bkshPostReady()', load(['cap-bank-sheet-lock.js'], { BKSH: BK1 }));
  assert.strictEqual(JSON.stringify(BK1.taughtBefore), JSON.stringify({ l1: { id: 'out:BRIGHTGRID_ENERGY' } })); ok('the taught rule is copied before the post and survives the controller forgetting it');
  const sheet = app('cap-bank-sheet.js');
  assert(/Object\.assign\(\{\}, BKSH\.taughtBefore \|\| \{\}, /.test(sheet) && /await bkshPostReady\(\)/.test(sheet)); ok('bkshKeepTaught reads the copy and bkshAdd posts through bkshPostReady');

  const kept = [], BK2 = { taughtBefore: { l1: { id: 'out:BRIGHTGRID_ENERGY' }, l2: { id: 'out:CRUSTY_LOAF' } }, ctl: { view: () => ({ taught: {} }) } };
  const fn = /\nfunction bkshKeepTaught[\s\S]*?\n\}\n/.exec(app('cap-bank-sheet.js'))[0]; /* the one function alone: the file declares its own BKSH */
  const ctxK = vm.createContext({ BKSH: BK2, bkbKeepRule: (r) => kept.push(r.id), Object, Array }); vm.runInContext(fn, ctxK);
  ctxK.items = []; ctxK.results = { l1: { ok: true }, l2: { ok: true } };
  vm.runInContext('bkshKeepTaught(items, results)', ctxK); vm.runInContext('bkshKeepTaught(items, results)', ctxK);
  assert.deepStrictEqual(kept, ['out:BRIGHTGRID_ENERGY', 'out:CRUSTY_LOAF']); ok('every posted line keeps its rule once, though the lines read back no longer hold it (power and bread were lost this way)');

  /* (2) the inline Add posts only its own line, then the books are read, then the next line opens */
  const log = [], BKSH = { ctl: { only: (k) => { if (k !== undefined) log.push('only:' + k); return ''; }, readyCount: () => 1, view: () => ({}) }, posting: false };
  const ctx = load(['bank-guess-row.js'], { BKSH, bhtAccount: () => ({ code: '1010' }), bghPrimed: () => true, bghLater: () => ({ has: () => false }), bghGroups: () => ({ needs: [{ items: [{ key: 'a', ref: 'ra' }, { key: 'b', ref: 'rb' }] }] }),
    bkshPostLine: async (k) => { log.push('post:' + k); return { added: 1 }; }, bkshNothingSent: () => false, bkshAfterPost: async () => { log.push('read'); }, bhtPlace: () => ({ acct: null }), bghReadSettled: async () => {}, bankHomeShow() {}, toast() {}, bkshAddedWords: () => 'added', bkshSayAddFailed() {}, bankStmtPaint() { log.push('paint'); }, document: { getElementById: () => null } });
  vm.runInContext("BANK_ROW.key = 'a'", ctx);
  await vm.runInContext('bgrAdd()', ctx);
  assert.deepStrictEqual(log.filter((x) => /^(post|read)/.test(x)), ['post:a', 'read']); ok('Add posts only line a, then the books are read again');
  assert.strictEqual(vm.runInContext('BANK_ROW.key', ctx), 'b'); assert(log.includes('only:b')); ok('the next line that needs you opens (b)');
  const code = app('bank-guess-row.js').split('\n').filter((l) => !/^\s*(\/\*|\*|\/\/)/.test(l)).join('\n');
  assert(!/bkshAdd\(|\.postReady\(/.test(code)); ok('the row never calls the all-lines bkshAdd or postReady itself');

  /* (3) the tax invoice word travels with the rule */
  const rctx = load(['cap-bank-rules.js'], { EP: {}, bankStoreDayOf: (at) => String(at).slice(0, 10) });
  const rule = { id: 'out:BRIGHTGRID_ENERGY', has: 'BRIGHTGRID ENERGY', side: 'out', max_minor: 11000, event: { type: 'expense', class: 'electricity', paid_from: 'bank', tax_kind: 'gst' }, tax_invoice: 'held' };
  const up = vm.runInContext('bkrServerRule(' + JSON.stringify(rule) + ', "AU@1")', rctx);
  assert.strictEqual(up.answer.tax_invoice, 'held'); assert.strictEqual(up.answer.tax_kind, 'gst'); ok('the rule goes up with its tax kind and the tax invoice word');
  const back = vm.runInContext('bkrEngineRule(' + JSON.stringify({ side: 'out', key: 'BRIGHTGRID ENERGY', max_minor: 11000, at: '2026-11-18T01:00:00Z', answer: up.answer }) + ')', rctx);
  assert.strictEqual(back.tax_invoice, 'held'); assert.strictEqual(back.event.tax_kind, 'gst'); assert.strictEqual(back.event.tax_invoice, undefined); ok('read back: the rule holds the word, the event stays the event');
  const lineKit = require('../public/app/bank-preview-line.js');
  const recon = { suggest: (line, opts) => ({ needs: opts.tax_invoice ? null : 'tax_invoice', learned_id: 'r1', asked: opts.tax_invoice || null }) };
  const first = recon.suggest({}, { learned: [{ id: 'r1', tax_invoice: 'held' }] });
  const again = lineKit.withRuleInvoice(first, recon, {}, { learned: [{ id: 'r1', tax_invoice: 'held' }] }, undefined);
  assert.strictEqual(first.needs, 'tax_invoice'); assert.strictEqual(again.needs, null); assert.strictEqual(again.asked, 'held'); ok('a rule with the word is read again with it: the line is not asked the tax invoice again');
  const preview = app('bank-preview.js');
  assert(/Reach\.teach\(preview, ref, resolved\.taught && Line\.taughtWith\(resolved\.taught, preview\.invoice\[ref\]\)\)/.test(preview)); assert.deepStrictEqual(lineKit.taughtWith({ id: 'r' }, 'held'), { id: 'r', tax_invoice: 'held' }); assert.deepStrictEqual(lineKit.taughtWith({ id: 'r' }, undefined), { id: 'r' }); ok('the taught rule is made with the owner\'s word on the invoice');

  /* (4) the owner's rule beats a longer books phrase */
  const A = require('../public/app/bank-answers.js');
  assert(A.bkaCovered({ has: 'BRIGHTGRID ENERGY', side: 'out' }, { phrase: 'BRIGHTGRID ENERGY RETAIL', side: 'out' })); ok('hostile: books phrase "BRIGHTGRID ENERGY RETAIL" is covered by the taught key "BRIGHTGRID ENERGY"');
  assert(!A.bkaCovered({ has: 'BRIGHTGRID ENERGY', side: 'in' }, { phrase: 'BRIGHTGRID ENERGY', side: 'out' })); assert(!A.bkaCovered({ has: 'ENERGY', side: 'out' }, { phrase: 'BRIGHTGRID ENERGY', side: 'out' })); ok('other side or other first word: not covered');

  /* (5) a Yes re-check sees a changed tax kind or amount; (6) Guessed counts a guess whose only open thing is the tick */
  const T = require('../public/app/bank-guess-tiers.js');
  const item = (kind, minor) => ({ key: 'k', event: { type: 'expense', class: 'electricity', tax_kind: kind }, line: { debit_minor: minor } });
  assert.notStrictEqual(T.bgtSignOf(item('gst', 11000)), T.bgtSignOf(item('gst_free', 11000))); assert.notStrictEqual(T.bgtSignOf(item('gst', 11000)), T.bgtSignOf(item('gst', 22000))); assert.strictEqual(T.bgtSignOf(item('gst', 11000)), T.bgtSignOf(item('gst', 11000))); ok('the Yes signature moves with the tax kind and the amount');
  const guess = { key: 'g', state: 'proposed', entry: {}, blockers: ['needs_tick'], line: { debit_minor: 11000, narration: 'BRIGHTGRID ENERGY' }, event: { type: 'expense', class: 'electricity' } };
  const groups = T.bgtGroupsOf([guess], {}, (w) => w, null, null);
  assert.strictEqual(T.bgtCountsOf(groups).guessed, 1); assert.strictEqual(T.bgtCountsOf(groups).needs, 0); ok('a remembered line with only the tick open counts as Guessed 1, Needs you 0');

  /* (7) a party is named by the helper, not by its id (BANK-YES-UUID-1) */
  const nctx = load(['bank-guess-tiers.js', 'bank-guess-tabs.js'], { BANK_PAGE: { accts: [] }, bkshParties: () => [{ id: '7f3a1c2e-1111-4222-8333-444455556666', name: 'Harbour Cafe Pty Ltd' }], partyNameOf: (p) => p.name, BANK_ROW: { key: '' }, bgrOpenHtml: () => '', bkDate: String, bkbFig: String, packWord: () => 'GST', window: { localStorage: {} } });
  assert.strictEqual(vm.runInContext('bghLedgerName("party:7f3a1c2e-1111-4222-8333-444455556666")', nctx), 'Harbour Cafe Pty Ltd');
  assert(!/9999a1c2/.test(vm.runInContext('bghLedgerName("party:9999a1c2-1111-4222-8333-444455556666")', nctx))); ok('the Yes sentence names the customer, never the id');
  /* (8) critic: a kind that left the pack is dropped; a one-press Yes only for the owner's own rule */
  Object.assign(global, { bkbCountry: () => 'AU', CBRegulation: { resolve: () => ({}) }, CBBankEntry: { taxKinds: () => [{ id: 'gst' }, { id: 'gst_free' }] } });
  assert.strictEqual(A.bkaKindLive('gst'), true); assert.strictEqual(A.bkaKindLive('old_kind'), false); assert.strictEqual(A.bkaKindLive(''), true); ok('a tax kind that left the pack is dropped (the line is asked again), a live one stays');
  const Y = require('../public/app/bank-guess-yes.js');
  assert.strictEqual(Y.bghOwnRule({ rule: 'learned', learned_id: 'out:BRIGHTGRID_ENERGY' }), true); assert.strictEqual(Y.bghOwnRule({ rule: 'learned', learned_id: 'out:books:FUEL_STOP' }), false); assert.strictEqual(Y.bghOwnRule({ rule: 'words' }), false); ok('one-press Yes only for a rule the owner taught, never the books\' counted guess');
  console.log(ran + ' ok');
})().catch((e) => { console.error(e); process.exit(1); });
