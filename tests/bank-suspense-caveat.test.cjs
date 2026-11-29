/* tests/bank-suspense-caveat.test.cjs: a month signed with items parked in Suspense says so (suspense lane, 29 Nov 2026). Runs the real cap-bank-store.js in a vm with a stub page.
 * HAND CASE (business run L8): A$75.00 parked on 2 Oct (1500 21,491.00, 2900 75.00 Cr, difference 0). The api answers suspense_caveat { words: "Includes A$75.00 of unreconciled items in suspense (2900): 1 item, oldest 2026-10-02. ..." }.
 * The signed line draws "Reconciled with exceptions" and the SERVER's words, wearing BKS014-N30; with no caveat (null) nothing is drawn; the sign-off reply and the log both feed it; the words are escaped. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-store.js'), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const ctx = { tx: (s) => s, txf: (s) => s, bkbE: (s) => String(s).replace(/</g, '&lt;'), bkDate: (d) => d, bkCur: () => 'AUD', bkMoney: (n) => String(n), bkbFig: (n) => String(n), BKB: { counts: { needs_you: 0 } } };
ctx.window = {}; ctx.document = { addEventListener() {} };
vm.createContext(ctx);
vm.runInContext(src, ctx, { filename: 'cap-bank-store.js' });
const WORDS = 'Includes A$75.00 of unreconciled items in suspense (2900): 1 item, oldest 2026-10-02. Not yet classified; GST/tax treatment not determined; results may change on classification.';
t('no caveat: nothing is drawn', () => assert.strictEqual(vm.runInContext('bankStoreCaveatHtml()', ctx), ''));
t('a caveat: "Reconciled with exceptions" and the server words, wearing BKS014-N30', () => {
  ctx.caveat = { words: WORDS };
  vm.runInContext('bankStoreState.caveat = caveat', ctx);
  const h = vm.runInContext('bankStoreCaveatHtml()', ctx);
  assert.ok(/data-cbsid="BKS014-N30"/.test(h) && /data-testid="bank-signoff-caveat"/.test(h) && /Reconciled with exceptions/.test(h) && h.indexOf(WORDS) > 0, h);
});
t('the words are escaped', () => {
  ctx.caveat = { words: '<img onerror=x>' };
  vm.runInContext('bankStoreState.caveat = caveat', ctx);
  { const h = vm.runInContext('bankStoreCaveatHtml()', ctx); assert.ok(!/<img/.test(h), h); };
});
t('null clears it again', () => { vm.runInContext('bankStoreState.caveat = null', ctx); assert.strictEqual(vm.runInContext('bankStoreCaveatHtml()', ctx), ''); });
t('the log and the sign-off reply both feed it (source check)', () => assert.ok(/bankStoreState\.caveat = log\.suspense_caveat/.test(src) && /bankStoreState\.caveat = \(reply && reply\.suspense_caveat\)/.test(src)));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
