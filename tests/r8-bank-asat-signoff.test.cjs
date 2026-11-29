/* tests/r8-bank-asat-signoff.test.cjs: AU R8 (29 Nov 2026), Banksia, real shape. R5 #1a: Nov cell opens cafe-q2-2026-27.csv (kept 2026-10-01..2026-11-28, lines 20 Oct and 25 Oct):
   the statement's as-at is its KEPT end (28 Nov), same for the books. R5 #1b: the signed row "as at 28 Nov Bank 21,212.50 · Books 21,212.50 · Tied" says the books changed (now 21,361.00) once the server says stale.
   R6 #12: a signed month the books have not moved since offers no "Sign off again". Fails if any of the three is undone. */
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
let pass = 0, fail = 0;
const t = (n, f) => { try { f(); pass++; console.log('   ok   ' + n); } catch (e) { fail++; console.log('   FAIL ' + n + '\n          ' + e.message); } };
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
t('R5 #1a: bankTake of a kept file sets from/to to the kept period (the source holds the rule)', () => {
  const src = rd('cap-bank.js');
  assert.ok(src.includes('BKB.kept && BKB.keptPeriod') && src.includes('keptTo > BKB.to)) BKB.to = keptTo') && src.includes('keptFrom < BKB.from)) BKB.from = keptFrom'));
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
