/* tests/r6bank-account-chip-signed.test.cjs: Fable walk AU R6 findings 10, 11, 12 (28 Nov 2026), real files in a vm.
 * HAND-COMPUTED: 10 label "Oct-Nov 2026" is a period, name stays "Business bank account"; label "..1234" is kept. 11 five facts (3 ok, 1 none, 1 bad) -> chip "✓ 3 · ✕ 1 · ○ 1" = the list's own marks (3+1+1=5).
 * 12 statement to 25 Sep 2026 viewed, sign-off recorded to 30 Sep 2026 from 1 Jul -> signed; button disabled; an unrelated month is not. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
let pass = 0, fail = 0;
const t = (n, fn) => { try { fn(); pass++; console.log('  ok  ' + n); } catch (e) { fail++; console.log('  FAIL ' + n + '\n      ' + e.message); } };
const tx = (s) => s, txf = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m));
t('10 the account name is the account record name; no file label (a period or a tail) joins it', () => {
  const ctx = { tx }; vm.createContext(ctx);
  const src = rd('cap-bank-statements.js'), line = src.match(/const bkstAccountName = (.*);\n/)[1];
  vm.runInContext('const bkstAccountName = ' + line + ';this.n = bkstAccountName;', ctx);
  for (const l of ['Oct-Nov 2026', 'FY27 Q1', '..1234', 'Business account']) assert.strictEqual(ctx.n({ name: 'Business bank account', label: l }), 'Business bank account', l);
  assert.strictEqual(ctx.n({}), 'Bank account');
});
t('11 the chip counts what the list shows, one counter', () => {
  const ctx = { esc: String, document: { addEventListener() {} }, module: { exports: {} } }; ctx.window = ctx; vm.createContext(ctx);
  const src = rd('bank-band.js');
  vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-signoff.js'), 'utf8'), ctx, { filename: 'cap-bank-signoff.js' }); /* BNK-new-4: the store's queue and body read this module */
  vm.runInContext(src, ctx);
  const band = ctx.CBBankBand || ctx.window.CBBankBand || (ctx.module.exports && ctx.module.exports.toggleHtml ? ctx.module.exports : null);
  assert.ok(band && band.toggleHtml, 'toggleHtml exported');
  const items = ['ok', 'ok', 'ok', 'none', 'bad'].map((s, i) => ({ id: 'f' + i, state: s, text: 'x' }));
  const h = band.toggleHtml(items, 'x');
  assert.ok(/✓ 3 · ✕ 1 · ○ 1/.test(h), h);
});
function page12() {
  const ctx = { tx, txf, bksE: String, bkDate: (d) => d, bkCur: () => 'AUD', bkMoney: String, BANK_PAGE: { counts: { needs_you: 0 } }, BKST: { data: { signed_as_at: { accounts: [] } } } };
  ctx.window = {}; ctx.document = { addEventListener() {} }; vm.createContext(ctx);
  vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-home.js'), 'utf8').match(/const bkhSignOffOrder = .*;/)[0], ctx); /* the ONE sign-off order lives in cap-bank-home.js; the store reads it at call time */
  vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-signoff.js'), 'utf8'), ctx, { filename: 'cap-bank-signoff.js' }); /* BNK-new-4: the store's queue and body read this module */
  vm.runInContext(rd('cap-bank-store.js'), ctx);
  vm.runInContext("bankStoreState.mode='server'; bankStoreState.view={brs:{ok:true},acct:'1500',from:'2026-07-01',to:'2026-09-25',file:{hash:'h'}}; bankStoreState.statements=[{period_from:'2026-07-01',period_to:'2026-09-30',at:'2026-11-28'}];", ctx);
  return ctx;
}
t('12 a month signed to 30 Sep holds the statement to 25 Sep; nothing changed since: no button at all (R8)', () => {
  const ctx = page12();
  assert.ok(vm.runInContext('bankStoreSignedNow()', ctx));
  const h = vm.runInContext('bankStoreSignButton()', ctx);
  assert.ok(!/<button/.test(h) && !/Sign off again/.test(h) && /Signed off/.test(h), h);
  vm.runInContext("bankStoreState.view.from='2026-10-01'; bankStoreState.view.to='2026-10-25';", ctx);
  assert.ok(!vm.runInContext('bankStoreSignedNow()', ctx));
});
t('12b the server says the books changed since (signed_as_at stale): re-sign offered, said why', () => {
  const ctx = page12();
  vm.runInContext("BKST.data.signed_as_at.accounts=[{code:'1500',period_to:'2026-09-30',stale:true}]", ctx);
  const h = vm.runInContext('bankStoreSignButton()', ctx);
  assert.ok(!/disabled/.test(h) && /Sign off again — the books changed since/.test(h), h);
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
