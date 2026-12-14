/* tests/bank-signoff-difference-ruleq4.test.cjs: RULEQ-4 (Athi 29 Nov 2026) SUPERSEDES RW2-02 "a month may be signed with a difference". Runs the real cap-bank-store.js in a vm with a stub page.
 * HAND-COMPUTED (business run L8): bank closing 21,491.00 (2,149,100), books 21,416.00 (2,141,600): difference 75.00 (7,500). The Sign off button is disabled, wears BKS014-B08, and says
 * "75.00 unexplained: explain the lines before signing off" beside it. With the line explained (books 21,491.00, difference 0) the button is live and no why is drawn. Fails if the greying is removed. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-store.js'), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
function page(books) {
  const ctx = { tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m)), bksE: (s) => String(s), bkDate: (d) => d, bkCur: () => 'AUD', bkMoney: (n) => String(n),
    bkbFig: (n) => (n / 100).toFixed(2), BANK_PAGE: { counts: { needs_you: 0 } } };
  ctx.window = {}; ctx.document = { addEventListener() {} };
  vm.createContext(ctx);
  vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-home.js'), 'utf8').match(/const bkhSignOffOrder = .*;/)[0], ctx); /* the ONE sign-off order lives in cap-bank-home.js; the store reads it at call time */
  vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-signoff.js'), 'utf8'), ctx, { filename: 'cap-bank-signoff.js' }); /* BNK-new-4: the store's queue and body read this module */
  vm.runInContext(src, ctx, { filename: 'cap-bank-store.js' });
  vm.runInContext("bankStoreState.view = { brs: { ok: true, bank_balance_minor: 2149100, book_balance_minor: " + books + ", computed_bank_minor: 2149100, difference_minor: " + (2149100 - books) + " }, ledgerRaw: { opening_minor: 2082250, currency: 'AUD' }, from: '2026-10-01', to: '2026-10-31', acct: '1500', file: { hash: 'h1' }, tab: 'statement' }; bankStoreState.mode = 'server';", ctx);
  return ctx;
}
t('difference 75.00: the words name the amount', () => assert.strictEqual(vm.runInContext('bankStoreDifferenceWords()', page(2141600)), '75.00 unexplained: explain the lines before signing off'));
t('difference 75.00: Sign off is disabled, titled with why, and wears BKS014-B08', () => {
  const h = vm.runInContext('bankStoreSignButton()', page(2141600));
  assert.ok(/data-cbsid="BKS014-B08"/.test(h) && /disabled aria-disabled="true" title="75.00 unexplained/.test(h), h);
  assert.ok(/data-testid="bank-signoff-why">75.00 unexplained/.test(h), h);
});
t('difference 0 (the line explained): Sign off is live and no why is drawn', () => {
  const h = vm.runInContext('bankStoreSignButton()', page(2149100));
  assert.ok(!/disabled/.test(h) && !/bank-signoff-why/.test(h), h);
});
t('a difference the other way (books above bank) is greyed too', () => assert.ok(/disabled/.test(vm.runInContext('bankStoreSignButton()', page(2149100 + 500)))));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
