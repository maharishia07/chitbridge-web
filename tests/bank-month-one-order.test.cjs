/* tests/bank-month-one-order.test.cjs: cold walk 2026-11-29 finding 1 (sit-au, Banksia Corner Cafe, account 1500). Runs the real cap-bank-home.js in a vm.
 * THE BOX'S OWN SIGN-OFFS: seq 292 Jul 1–Sep 30 diff 0 (made 28 Nov 13:06) · seq 295 Oct 1–Nov 28 diff 0, overtaken (made 28 Nov 13:12) · seq 303 Oct 1–Oct 31 diff 7,500 before the rule, overtaken (made 29 Nov 03:14).
 * HAND-COMPUTED: the api's ONE order (lib/bank-rec-log LATEST_SQL: latest period end, then the latest seq) answers October and November with seq 295, tied → nothing unexplained, "the books have changed since";
 * the api's unexplained_minor is 0 and Home says "Nothing unexplained". The grid used to sort by when a sign-off was MADE and read seq 303 → "Oct: A$75.00 unexplained". Fails if the made-at sort comes back. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-home.js'), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const account = { account_id: 'acct-1500', code: '1500' };
const signOffs = [
  { seq: '303', period_from: '2026-10-01', period_to: '2026-10-31', difference_minor: 7500, legacy_difference_minor: 7500, currency: 'AUD', overtaken: true, at: '2026-11-29T03:14:51.493Z' },
  { seq: '295', period_from: '2026-10-01', period_to: '2026-11-28', difference_minor: 0, legacy_difference_minor: null, currency: 'AUD', overtaken: true, at: '2026-11-28T13:12:52.548Z' },
  { seq: '292', period_from: '2026-07-01', period_to: '2026-09-30', difference_minor: 0, legacy_difference_minor: null, currency: 'AUD', overtaken: false, at: '2026-11-28T13:06:20.421Z' }
];
const ctx = { tx: (s) => s, txf: (s) => s, window: { addEventListener() {} }, document: { addEventListener() {} } };
vm.createContext(ctx);
vm.runInContext(src, ctx, { filename: 'cap-bank-home.js' });
ctx.window.BKH.signed = { [account.account_id]: signOffs };
const run = (call) => vm.runInContext(call, Object.assign(ctx, { ACCOUNT: account }));
t('October: the tied Oct–Nov statement answers (api order), nothing unexplained', () => assert.strictEqual(run("bkhUnexplainedIn(ACCOUNT, '2026-10')"), null));
t('November: nothing unexplained', () => assert.strictEqual(run("bkhUnexplainedIn(ACCOUNT, '2026-11')"), null));
t('October still says the books changed since (seq 295 is overtaken)', () => assert.strictEqual(run("bkhOvertakenIn(ACCOUNT, '2026-10')"), true));
t('September: its own sign-off, not overtaken', () => assert.strictEqual(run("bkhOvertakenIn(ACCOUNT, '2026-09')"), false));
t('a later re-sign of the SAME period end wins (seq), whenever it was made', () => {
  ctx.window.BKH.signed = { [account.account_id]: [{ seq: '10', period_from: '2026-10-01', period_to: '2026-10-31', difference_minor: 0, currency: 'AUD', at: '2026-11-30T00:00:00Z' }, { seq: '11', period_from: '2026-10-01', period_to: '2026-10-31', difference_minor: 500, legacy_difference_minor: 500, currency: 'AUD', at: '2026-11-01T00:00:00Z' }] };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(run("bkhUnexplainedIn(ACCOUNT, '2026-10')"))), { minor: 500, currency: 'AUD', why: 'unexplained', legacy: true, legacy_minor: 500 });
  ctx.window.BKH.signed = { [account.account_id]: signOffs };
});
t('ONE order: no sign-off sort in the file reads when it was made (.at)', () => assert.ok(!/localeCompare\(String\(a\.at/.test(src) && (src.match(/\.sort\(bkhSignOffOrder\)/g) || []).length >= 2, 'every covering read goes through bkhSignOffOrder'));
/* BANK HARD (29 Nov): the SAME box rows through the Bank page's two other pickers. The api lists statements seq DESC, so the first match was seq 303 (Oct only, A$75): the page said "signed, A$75" beside a grid that says tied. */
const storeSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-store.js'), 'utf8');
const store = { window: {}, document: { addEventListener() {} }, tx: (x) => x, txf: (x) => x };
vm.createContext(store);
vm.runInContext(src.match(/const bkhSignOffOrder = .*;/)[0], store);
vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-signoff.js'), 'utf8'), store, { filename: 'cap-bank-signoff.js' }); /* BNK-new-4: the store's queue and body read this module */
vm.runInContext(storeSrc, store, { filename: 'cap-bank-store.js' });
store.rows = signOffs.map((item) => Object.assign({ file_hash: 'h-' + item.seq }, item)); /* the api's answer order: seq 303, 295, 292 */
store.run = (call) => vm.runInContext(call, store);
t('the Bank page shows October through THE ONE ORDER: seq 295 (Oct-Nov 28, ties), not the later Oct-only seq 303', () => {
  store.run("bankStoreState.mode = 'server'; bankStoreState.view = { acct: '1500', from: '2026-10-01', to: '2026-10-31', file: { hash: 'none' } }; bankStoreState.statements = rows;");
  assert.strictEqual(store.run('bankStoreSignedNow().seq'), '295');
});
t('previous statement: two sign-offs of one period end, the later seq answers', () => {
  const capSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank.js'), 'utf8');
  assert.ok(capSrc.includes('.sort(bkhSignOffOrder)[0]') && !capSrc.includes('first.period_to < second.period_to'), 'bkbPreviousStatement sorts through bkhSignOffOrder');
  assert.ok(storeSrc.includes('.sort(bkhSignOffOrder)[0]'), 'bankStoreSignedNow sorts through bkhSignOffOrder');
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
