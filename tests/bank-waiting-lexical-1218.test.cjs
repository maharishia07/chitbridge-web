/* tests/bank-waiting-lexical-1218.test.cjs - walk bank-fable-1217 row 17 (18 Dec 2026, found on a box): the month summary read "Not known" with all 8 lines answered and a difference of A$0.00, for ever.
 * Cause: bank-waiting.js read root.CFG and root.SESS; the pages declare them `const CFG` / `let SESS`, which are in scope for every script but are NOT properties of window, so the read threw, was remembered as unknown, and the tag could never say Matched.
 * HAND-COMPUTED: a page with lexical CFG and SESS and an empty waiting list -> state 'known' (the tag may say Matched); a page with neither -> 'unknown' (never "nothing waits").
 * OWNS the proof of CBBankWaiting.load / readOpen (bank-waiting.js).   CARD 16-finance/bank-reconciliation */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-waiting.js'), 'utf8');
const world = (declare) => {
  const ctx = { Date, Number, Object, Promise, CBBooksActing: { grantCall: (base, token) => ({ base, token }), headers: () => ({}) }, CBBooksGrantApi: { run: async (call) => ({ actions: [], total: 0, seenCall: call }) } };
  vm.createContext(ctx);
  vm.runInContext(declare + '\n' + src, ctx); /* one context, scripts share their top-level const/let: exactly a page */
  return ctx;
};
(async () => {
  let pass = 0;
  const ok = async (name, fn) => { await fn(); pass++; console.log('  ok   ' + name); };
  await ok('a page whose CFG and SESS are const/let: the list is read and the state is known', async () => {
    const ctx = world("const CFG = { API_BASE: 'https://api.example.com' }; let SESS = { token: 'tok' };");
    await vm.runInContext('CBBankWaiting.load()', ctx);
    assert.strictEqual(vm.runInContext('CBBankWaiting.state()', ctx), 'known');
  });
  await ok('a page with neither: unknown, never "nothing waits"', async () => {
    const ctx = world('');
    await vm.runInContext('CBBankWaiting.load()', ctx);
    assert.strictEqual(vm.runInContext('CBBankWaiting.state()', ctx), 'unknown');
  });
  console.log('\n' + pass + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
