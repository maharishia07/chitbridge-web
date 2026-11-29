/* tests/r8-bank-asat-signoff.test.cjs: AU R8 (29 Nov 2026), Banksia, real shape. R5 #1a: Nov cell opens cafe-q2-2026-27.csv (kept 2026-10-01..2026-11-28, lines 20 Oct and 25 Oct):
   the statement's as-at is its KEPT end (28 Nov), same for the books. R5 #1b: the signed row "as at 28 Nov Bank 21,212.50 · Books 21,212.50 · Tied" says the books changed (now 21,361.00) once the server says stale.
   R6 #12: a signed month the books have not moved since offers no "Sign off again". Fails if any of the three is undone. */
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
let pass = 0, fail = 0;
const t = async (n, f) => { try { f(); pass++; console.log('   ok   ' + n); } catch (e) { fail++; console.log('   FAIL ' + n + '\n          ' + e.message); } };
const tx = (s) => s, txf = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]);
const mk = () => { const ctx = { tx, txf, bksE: String, bkDate: (d) => d, bkCur: () => 'AUD', bkMoney: (m) => (m / 100).toFixed(2), BKB: { counts: { needs_you: 0 } }, BKST: { data: { signed_as_at: { accounts: [] } } } }; ctx.window = {}; ctx.document = { addEventListener() {} }; vm.createContext(ctx); vm.runInContext(rd('cap-bank-store.js'), ctx); return ctx; };
const SIGNED = "[{period_from:'2026-10-01',period_to:'2026-11-28',at:'2026-11-29',closing_bank_minor:2121250,closing_books_minor:2121250,tied:true,currency:'AUD',difference_minor:0}]";
t('R5 #1b: stale sign-off says the books changed, with the books figure now, never Tied', () => {
  const ctx = mk();
  vm.runInContext("bankStoreState.mode='server'; bankStoreState.view={acct:'1500'}; bankStoreState.statements=" + SIGNED + ";", ctx);
  assert.ok(/Tied/.test(vm.runInContext('bankStoreSigned()', ctx)));
  vm.runInContext("BKST.data.signed_as_at.accounts=[{code:'1500',period_to:'2026-11-28',stale:true,books_now_minor:2136100}]", ctx);
  const h = vm.runInContext('bankStoreSigned()', ctx);
  assert.ok(!/Tied/.test(h) && /the books have changed since: now 21361\.00/.test(h), h);
});
t('R6 #12: signed, nothing moved: no Sign off again; moved: offered', () => {
  const ctx = mk();
  vm.runInContext("bankStoreState.mode='server'; bankStoreState.view={brs:{ok:true},acct:'1500',from:'2026-10-01',to:'2026-11-28',file:{hash:'h'}}; bankStoreState.statements=" + SIGNED + ";", ctx);
  let h = vm.runInContext('bankStoreSignButton()', ctx);
  assert.ok(!/<button/.test(h) && !/Sign off again/.test(h), h);
  vm.runInContext("BKST.data.signed_as_at.accounts=[{code:'1500',period_to:'2026-11-28',stale:true}]", ctx);
  h = vm.runInContext('bankStoreSignButton()', ctx);
  assert.ok(/Sign off again — the books changed since/.test(h), h);
});
const takeSrc = rd('cap-bank.js'); const takeCode = (code) => code.slice(code.indexOf('async function bankTake'), code.indexOf('/** FIN-111 (B5-05): a statement'));
/** runs the REAL bankTake on the Banksia shape: kept file 2026-10-01..2026-11-28, lines 20 and 25 Oct; returns what the reader saw as the statement's days */
async function runTake(code, kept) {
  const seen = {}, BKB = { acct: '1500', kept, keptPeriod: kept ? { from: '2026-10-01', to: '2026-11-28' } : null, m: {} };
  const ctx = { BKB, tx, bkbHash: async () => 'abcdef0123456789abcdef', bkbNoCountryWords: () => '', bkbCountry: () => 'AU', bkbSave() {}, bkbLoad: () => '', bkbAcctCur: () => 'AUD', bkbStatementCurrency: () => 'AUD', bankRefused() {}, peBad() {}, typeof_BKSH: 0,
    CBBankRecon: { parse: () => ({ ok: true, currency: 'AUD', lines: [{ date: '2026-10-20' }, { date: '2026-10-25' }], closing_minor: 2121250 }) }, bankCurrencyRun: async () => { seen.from = BKB.from; seen.to = BKB.to; } };
  vm.createContext(ctx); vm.runInContext(takeCode(code) + ';this.bankTake=bankTake;', ctx); await ctx.bankTake('x', 'cafe-q2-2026-27.csv', false);
  return seen;
}
(async () => {
  const kept = await runTake(takeSrc, true), plain = await runTake(takeSrc, false);
  await t('R5 #1a: a kept file (1 Oct to 28 Nov, lines 20 and 25 Oct) is read as 1 Oct to 28 Nov: statement and books share the as-at', () => assert.deepStrictEqual(kept, { from: '2026-10-01', to: '2026-11-28' }));
  await t('a file read from the device (not kept) keeps its own first and last line', () => assert.deepStrictEqual(plain, { from: '2026-10-20', to: '2026-10-25' }));
  const undone = await runTake(takeSrc.replace('if (BKB.kept && BKB.keptPeriod) {', 'if (false) {'), true);
  await t('UNDONE (the rule removed) the same run reads 20 Oct to 25 Oct: the test is red without the rule', () => assert.deepStrictEqual(undone, { from: '2026-10-20', to: '2026-10-25' }));
  console.log(String.fromCharCode(10) + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
