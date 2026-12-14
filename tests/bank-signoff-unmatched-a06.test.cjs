/* tests/bank-signoff-unmatched-a06.test.cjs: Fable walk A06 (28 Nov 2026): a month with unmatched statement lines is never signed off clean. Runs the real cap-bank-store.js in a vm with a stub page.
 * HAND-COMPUTED: Sept statement, 2 lines under "Needs you" (EFT 600.00 10 Sep, CASH DEPOSIT 600.00 12 Sep) -> the sign-off body carries unmatched_lines 2, the button is disabled with the count, a signed line says "2 lines still unmatched" and has no tick; with 0 open lines the body says 0, the button is live and the line keeps its tick. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-store.js'), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
function page(open) {
  const ctx = { tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m)), bksE: (s) => String(s), bkDate: (d) => d, bkCur: () => 'AUD', bkMoney: (n) => String(n),
    BKB: { counts: { needs_you: open } } };
  ctx.window = {}; ctx.document = { addEventListener() {} };
  vm.createContext(ctx);
  vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-home.js'), 'utf8').match(/const bkhSignOffOrder = .*;/)[0], ctx); /* the ONE sign-off order lives in cap-bank-home.js; the store reads it at call time */
  vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-signoff.js'), 'utf8'), ctx, { filename: 'cap-bank-signoff.js' }); /* BNK-new-4: the store's queue and body read this module */
  vm.runInContext(src, ctx, { filename: 'cap-bank-store.js' });
  vm.runInContext("bankStoreState.view = { brs: { ok: true, bank_balance_minor: 2082250, book_balance_minor: 2082250, computed_bank_minor: 2082250, difference_minor: 0 }, ledgerRaw: { opening_minor: 0, currency: 'AUD' }, from: '2026-07-01', to: '2026-09-30', acct: '1500', file: { hash: 'h1' }, tab: 'statement' }; bankStoreState.mode = 'server';", ctx);
  return ctx;
}
t('the sign-off body carries the open-line count (2)', () => assert.strictEqual(vm.runInContext('bankStoreBody().unmatched_lines', page(2)), 2));
t('0 open lines: the body says 0', () => assert.strictEqual(vm.runInContext('bankStoreBody().unmatched_lines', page(0)), 0));
t('2 open lines: the Sign off button is disabled and says how many', () => {
  const h = vm.runInContext('bankStoreSignButton()', page(2));
  assert.ok(/data-testid="bank-signoff"[^>]*disabled/.test(h) || /disabled[^>]*data-testid="bank-signoff"/.test(h) || /disabled title="2 statement lines/.test(h), h);
});
t('0 open lines: the Sign off button is live', () => assert.ok(!/disabled/.test(vm.runInContext('bankStoreSignButton()', page(0)))));
t('a signed line over 2 open lines says "2 lines still unmatched" and has no tick; with 0 it keeps the tick', () => {
  const some = vm.runInContext("bankStoreSignedLine('Signed off on 28 Nov')", page(2)), none = vm.runInContext("bankStoreSignedLine('Signed off on 28 Nov')", page(0));
  assert.ok(/2 lines still unmatched/.test(some) && !/✓/.test(some), some);
  assert.ok(/✓ Signed off on 28 Nov/.test(none) && !/unmatched/.test(none), none);
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
