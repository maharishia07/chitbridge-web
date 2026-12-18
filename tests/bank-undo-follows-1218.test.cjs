/* tests/bank-undo-follows-1218.test.cjs - walk bank-fable-1217 row 23 (18 Dec 2026): after the line Undo the line still read "in your books" because the pairing took the posted refs from the server log and the session, never asking the ledger whether the entry was since reversed.
 * RULE (critic 18 Dec): a posted ref is dropped ONLY when the loaded ledger positively shows its entry reversed (row.ref === entry_no and row.reversed_by set); absent from the ledger, or no ledger loaded, keeps it (an entry posted into the next open month lies outside the statement window: dropping it would let the line be added twice).
 * HAND-COMPUTED fixtures below. OWNS the proof of bankEntryReversed, bankForgetUndone (cap-bank-line-undo.js) and their use in bkshPostedFeed / bkshPairing (cap-bank-sheet.js).   CARD 16-finance/bank-reconciliation */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const undo = app('cap-bank-line-undo.js'), sheet = app('cap-bank-sheet.js');
const slice = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
const code = slice(undo, 'function bankEntryReversed', '/** the live books entries') + ';' + slice(sheet, 'function bkshPostedFeed', '/** a line stored before') + ';' + slice(sheet, 'function bkshPairing', '/** the ONE account key');
const world = (ledgerLines, log, local, made) => {
  const book = { postedLocal: local || {}, acct: '1500' };
  const ctx = { BANK_PAGE: { ledgerRaw: ledgerLines === null ? null : { lines: ledgerLines } }, BKSH: { added: {}, ctl: { pairsMade: () => made || {} } }, bankStoreState: { posted: log || [] }, bankStoreMadeBy: () => 'x', bkshBook: () => book,
    bkshEngine: () => ({ project: { refsOf: (lines) => lines.map((l, i) => 'bank:fp-' + i) } }), bkshPairOldRefs: () => {}, bkshRefAccount: () => '1500' };
  vm.createContext(ctx);
  vm.runInContext(code + ';this.api = { bankEntryReversed, bankForgetUndone, bkshPostedFeed, bkshPairing };', ctx);
  return ctx;
};
const orig = { ref: 'MJ/3', entry_id: 'e3', reversed_by: 'e5' }, reversal = { ref: 'MJ/5', entry_id: 'e5', reverses_entry_id: 'e3' }, live = { ref: 'MJ/4', entry_id: 'e4' };
const log = [{ ref: 'bank:fp-0', entry_no: 'MJ/3', made_at: 't' }, { ref: 'bank:fp-1', entry_no: 'MJ/4', made_at: 't' }];
const lines = [{ date: '2026-10-28' }, { date: '2026-10-28' }];
const js = (value) => JSON.parse(JSON.stringify(value)); /* objects made inside the vm context have another prototype */
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
ok('a reversed entry (original with reversed_by, its reversal beside it) is dropped; the live twin on the same day stays posted', () => {
  const ctx = world([orig, reversal, live], log);
  assert.deepStrictEqual(js(Object.keys(ctx.api.bkshPostedFeed())), ['bank:fp-1']);
  assert.deepStrictEqual(js(ctx.api.bkshPairing(lines).posted), { 'bank:fp-1': 'MJ/4' });
});
ok('absent from a windowed ledger: KEPT (posted into the next open month, outside the window)', () => {
  const ctx = world([live], log);
  assert.deepStrictEqual(js(Object.keys(ctx.api.bkshPostedFeed()).sort()), ['bank:fp-0', 'bank:fp-1']);
});
ok('no ledger loaded yet: everything kept', () => assert.strictEqual(Object.keys(world(null, log).api.bkshPostedFeed()).length, 2));
ok('only the reversal row present (the original lies outside the page): nothing is judged reversed', () => assert.strictEqual(world([reversal], log).api.bankEntryReversed('MJ/3'), false));
ok('a reversal of a reversal: the reversal itself carries reversed_by, the first entry is not reversed', () => {
  const ctx = world([{ ref: 'MJ/3', reversed_by: 'e5' }, { ref: 'MJ/5', reversed_by: 'e7', reverses_entry_id: 'e3' }, { ref: 'MJ/7', reverses_entry_id: 'e5' }], log);
  assert.strictEqual(ctx.api.bankEntryReversed('MJ/5'), true);
  assert.strictEqual(ctx.api.bankEntryReversed('MJ/7'), false);
});
ok('this session\'s own post and a "Same payment" pair whose entry is reversed are dropped; a re-add under a new entry_no wins over the stale log row', () => {
  const ctx = world([orig, reversal, { ref: 'MJ/9', entry_id: 'e9' }], log, { 'bank:fp-0': 'MJ/9' }, { 'bank:fp-1': 'MJ/3#1' });
  const posted = ctx.api.bkshPairing(lines).posted;
  assert.strictEqual(posted['bank:fp-0'], 'MJ/9');
  assert.strictEqual(posted['bank:fp-1'], 'MJ/4', 'the pair to the reversed MJ/3 is dropped, the live log row stays');
});
ok('bankForgetUndone clears the session\'s refs of reversed entries (postedLocal and BKSH.added) and keeps the live ones', () => {
  const ctx = world([orig, reversal, live], log, { 'bank:fp-0': 'MJ/3', 'bank:fp-1': 'MJ/4' });
  ctx.BKSH.added = { 'bank:fp-0': true, 'bank:fp-1': true };
  ctx.api.bankForgetUndone();
  assert.deepStrictEqual(js(Object.keys(ctx.bkshBook().postedLocal)), ['bank:fp-1']);
  assert.deepStrictEqual(js(Object.keys(ctx.BKSH.added)), ['bank:fp-1']);
});
ok('the sign-off outcome repaints the whole page (summary and title-row button), not only the signed line (row 15)', () => {
  const store = app('cap-bank-store.js'), calls = [];
  const ctx = { bkbBound: () => true, bankStoreState: { view: { brs: { ok: true }, acct: '1500' }, mode: 'server', statements: [], caveat: null }, bankStoreLinesUnread: () => false, bankStoreDifferenceWords: () => '', bankStoreBody: () => ({ account: '1500', period_to: '2026-10-31' }), bankStoreAsk: () => 'ask',
    api: () => 0, tx: (t) => t, toast: () => {}, bankStorePaintLine: () => calls.push('line'), bankPaint: () => calls.push('page'), CBAction: { run: (btn, fn, opts) => opts.outcome({ statement: { id: 's1' } }) } };
  vm.createContext(ctx);
  vm.runInContext(slice(store, 'function bankStoreSignOff', '/* ── what is drawn') + ';this.f = bankStoreSignOff;', ctx);
  ctx.f({});
  assert.deepStrictEqual(js(calls), ['line', 'page']);
  assert.strictEqual(ctx.bankStoreState.statements[0].id, 's1');
});
console.log('\n' + pass + ' passed');
