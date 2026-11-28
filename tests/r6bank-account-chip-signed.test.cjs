/* tests/r6bank-account-chip-signed.test.cjs: Fable walk AU R6 findings 10, 11, 12 (28 Nov 2026), real files in a vm.
 * HAND-COMPUTED: 10 label "Oct-Nov 2026" is a period, name stays "Business bank account"; label "..1234" is kept. 11 five facts (3 ok, 1 none, 1 bad) -> chip "✓ 3 · ✕ 1 · ○ 1" = the list's own marks (3+1+1=5).
 * 12 statement to 25 Sep 2026 viewed, sign-off recorded to 30 Sep 2026 from 1 Jul -> signed; button disabled; an unrelated month is not. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
let pass = 0, fail = 0;
const t = (n, fn) => { try { fn(); pass++; console.log('  ok  ' + n); } catch (e) { fail++; console.log('  FAIL ' + n + '\n      ' + e.message); } };
const tx = (s) => s, txf = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m));
t('10 a period typed as the label is not the account name; an account tail is', () => {
  const ctx = { tx, txf, BKST: { banks: [], data: {} } }; vm.createContext(ctx);
  const src = rd('cap-bank-statements.js'), a = src.indexOf('const bkstWords'), b = src.indexOf('const bkstAccountOf');
  vm.runInContext(src.slice(a, b), ctx);
  const nm = (label) => vm.runInContext('bkstAccountName(' + JSON.stringify({ name: 'Business bank account', label }) + ')', ctx);
  for (const l of ['Oct-Nov 2026', 'FY27 Q1', 'September', '2026']) assert.strictEqual(nm(l), 'Business bank account', l);
  assert.strictEqual(nm('..1234'), 'Business bank account ..1234');
});
t('11 the chip counts what the list shows, one counter', () => {
  const ctx = { esc: String, document: { addEventListener() {} }, module: { exports: {} } }; ctx.window = ctx; vm.createContext(ctx);
  const src = rd('bank-band.js');
  vm.runInContext(src, ctx);
  const band = ctx.CBBankBand || ctx.window.CBBankBand || (ctx.module.exports && ctx.module.exports.toggleHtml ? ctx.module.exports : null);
  assert.ok(band && band.toggleHtml, 'toggleHtml exported');
  const items = ['ok', 'ok', 'ok', 'none', 'bad'].map((s, i) => ({ id: 'f' + i, state: s, text: 'x' }));
  const h = band.toggleHtml(items, 'x');
  assert.ok(/✓ 3 · ✕ 1 · ○ 1/.test(h), h);
});
t('12 a month signed to 30 Sep holds the statement to 25 Sep; the button is greyed', () => {
  const ctx = { tx, txf, bksE: String, bkDate: (d) => d, bkCur: () => 'AUD', bkMoney: String, BKB: { counts: { needs_you: 0 } } };
  ctx.window = {}; ctx.document = { addEventListener() {} }; vm.createContext(ctx); vm.runInContext(rd('cap-bank-store.js'), ctx);
  vm.runInContext("bankStoreState.mode='server'; bankStoreState.view={brs:{ok:true},from:'2026-07-01',to:'2026-09-25',file:{hash:'h'}}; bankStoreState.statements=[{period_from:'2026-07-01',period_to:'2026-09-30',at:'2026-11-28'}];", ctx);
  assert.ok(vm.runInContext('bankStoreSignedNow()', ctx));
  assert.ok(/data-testid="bank-signoff" disabled title="This month is already signed off"/.test(vm.runInContext('bankStoreSignButton()', ctx)));
  vm.runInContext("bankStoreState.view.from='2026-10-01'; bankStoreState.view.to='2026-10-25';", ctx);
  assert.ok(!vm.runInContext('bankStoreSignedNow()', ctx));
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
