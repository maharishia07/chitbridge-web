/* tests/bank-suspense-caveat.test.cjs: a month signed with items parked in Suspense says so (suspense lane, 29 Nov 2026). Runs the real cap-bank-store.js and bank-tb-line.js in a vm with a stub page.
 * HAND CASE (business run L8): A$75.00 parked on 2 Oct (1500 21,491.00, 2900 75.00 Cr, difference 0). The api answers suspense_caveat { words: "Includes A$75.00 of unreconciled items in suspense (2900): 1 item, oldest 2026-10-02. ...", items: [{ date: 2026-10-02, amount_minor: 7500 }] }.
 * The signed line draws "Reconciled with exceptions" and the SERVER's words, wearing BKS014-N30; with no caveat (null) nothing is drawn; the sign-off reply and the log both feed it; the words are escaped.
 * November (view from 2026-11-01): the October park reads "A$75.00 brought forward from October"; a park of this month is not "brought forward"; October itself brings nothing forward.
 * The trial balance's bank line draws the same words under BKS004-P02. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const src = app('cap-bank-store.js');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m));
const money = (n) => 'A$' + (n / 100).toFixed(2);
const ctx = { esc: (s) => String(s).replace(/</g, '&lt;'), tx: (s) => s, txf: fill, bkbE: (s) => String(s).replace(/</g, '&lt;'), bkDate: (d) => d, bkCur: () => 'AUD', bkMoney: money, bkbFig: (n) => String(n), BANK_PAGE: { counts: { needs_you: 0 } } };
ctx.window = { CBShopTime: { month: (i) => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][i] } }; ctx.document = { addEventListener() {} };
vm.createContext(ctx);
vm.runInContext(app('bank-tb-line.js'), ctx, { filename: 'bank-tb-line.js' });
ctx.CBBankTbLine = ctx.window.CBBankTbLine;
vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-signoff.js'), 'utf8'), ctx, { filename: 'cap-bank-signoff.js' }); /* BNK-new-4: the store's queue and body read this module */
vm.runInContext(src, ctx, { filename: 'cap-bank-store.js' });
const WORDS = 'Includes A$75.00 of unreconciled items in suspense (2900): 1 item, oldest 2026-10-02. Not yet classified; GST/tax treatment not determined; results may change on classification.';
const set = (caveat, from) => { ctx.caveat = caveat; ctx.from = from; vm.runInContext('bankStoreState.caveat = caveat; bankStoreState.view = Object.assign(bankStoreState.view || {}, { from: from })', ctx); };
const draw = () => vm.runInContext('bankStoreCaveatHtml()', ctx);
t('no caveat: nothing is drawn', () => assert.strictEqual(draw(), ''));
t('a caveat: "Reconciled with exceptions" and the server words, wearing BKS014-N30', () => {
  set({ words: WORDS, currency: 'AUD', items: [{ date: '2026-10-02', amount_minor: 7500, side: 'cr' }] }, '2026-10-01');
  const h = draw();
  assert.ok(/data-cbsid="BKS014-N30"/.test(h) && /data-testid="bank-signoff-caveat"/.test(h) && /Reconciled with exceptions/.test(h) && h.indexOf(WORDS) > 0, h);
  assert.ok(!/brought forward/.test(h), 'October itself brings nothing forward');
});
t('the words are escaped', () => {
  set({ words: '<img onerror=x>', items: [] }, '2026-10-01');
  const h = draw();
  assert.ok(!/<img/.test(h), h);
});
t('November: the October park reads brought forward from October; a park of this month does not', () => {
  set({ words: WORDS, currency: 'AUD', items: [{ date: '2026-10-02', amount_minor: 7500, side: 'cr' }, { date: '2026-11-04', amount_minor: 1000, side: 'cr' }], brought_forward: [{ month: '2026-10', amount_minor: 7500, side: 'cr' }] }, '2026-11-01');
  const h = draw();
  assert.ok(h.indexOf('data-testid="bank-caveat-forward">A$75.00 brought forward from October<') > 0 && h.indexOf('A$10.00') < 0, h);
});
t('the trial balance line draws the same words and the same brought-forward line, under its own code', () => {
  const caveat = { words: WORDS, items: [{ date: '2026-10-02', amount_minor: 7500, side: 'cr' }], brought_forward: [{ month: '2026-10', amount_minor: 7500, side: 'cr' }] };
  const line = { account_id: 'u2', code: '1500', name: 'Bank', currency: 'AUD', state: 'reconciled', period_to: '2026-11-30', statement_minor: 100, suspense_caveat: caveat };
  const opts = { money: (n) => money(n), day: (d) => d, tx: (s) => s, txf: fill, codes: { note: 'N', open: 'O', at: 'A', caveat: 'BKS004-P02' }, ids: 'x_' };
  const h = ctx.CBBankTbLine.html([line], opts);
  assert.ok(h.indexOf('data-cbsid="BKS004-P02"') > 0 && h.indexOf('brought forward from October') > 0 && h.indexOf(WORDS) > 0, h);
  assert.ok(ctx.CBBankTbLine.html([Object.assign({}, line, { suspense_caveat: null })], opts).indexOf('bk-caveat') < 0, 'no caveat, nothing drawn');
});
t('the page never adds: old items with brought_forward null (or absent) draw no brought-forward line, never A$0.00', () => {
  [null, undefined].forEach((bf) => { set({ words: WORDS, items: [{ date: '2026-10-02', amount_minor: 7500, side: 'cr' }], brought_forward: bf }, '2026-11-01'); const h = draw(); assert.ok(!/brought forward|A\$0\.00/.test(h) && h.indexOf(WORDS) > 0, h); });
  set({ words: WORDS, items: [], brought_forward: [{ month: '2026-09', amount_minor: 3000, side: 'cr' }, { month: '2026-10', amount_minor: 7500, side: 'cr' }] }, '2026-11-01');
  const h = draw(); assert.ok(h.indexOf('A$30.00 brought forward from September · A$75.00 brought forward from October') > 0, h);
});
t('null clears it again', () => { set(null, '2026-10-01'); assert.strictEqual(draw(), ''); });
t('the log and the sign-off reply both feed it (source check)', () => assert.ok(/bankStoreState\.caveat = log\.suspense_caveat/.test(src) && /bankStoreState\.caveat = \(reply && reply\.suspense_caveat\)/.test(src)));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
