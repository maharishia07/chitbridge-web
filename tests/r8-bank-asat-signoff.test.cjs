/* tests/r8-bank-asat-signoff.test.cjs: AU R8 (29 Nov 2026), Banksia, real shape. R5 #1a: Nov cell opens cafe-q2-2026-27.csv (kept 2026-10-01..2026-11-28, lines 20 Oct and 25 Oct):
   the statement's as-at is its KEPT end (28 Nov), same for the books. R5 #1b: the signed row "as at 28 Nov Bank 21,212.50 · Books 21,212.50 · Tied" says the books changed (now 21,361.00) once the server says stale.
   R6 #12: a signed month the books have not moved since offers no "Sign off again". Fails if any of the three is undone. */
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
let pass = 0, fail = 0;
const t = async (n, f) => { try { f(); pass++; console.log('   ok   ' + n); } catch (e) { fail++; console.log('   FAIL ' + n + '\n          ' + e.message); } };
const tx = (s) => s, txf = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]);
const mk = () => { const ctx = { tx, txf, bksE: String, bkDate: (d) => d, bkCur: () => 'AUD', bkMoney: (m) => (m / 100).toFixed(2), BANK_PAGE: { counts: { needs_you: 0 } }, BKST: { data: { signed_as_at: { accounts: [] } } } }; ctx.window = {}; ctx.document = { addEventListener() {} }; ctx.CBBankTbLine = (require('../public/app/bank-tb-line.js'), globalThis.CBBankTbLine); vm.createContext(ctx); vm.runInContext(rd('cap-bank-store.js'), ctx); ctx.bkhSignOffOrder = new Function('return ' + /const bkhSignOffOrder = (\([^;]*);/.exec(rd('cap-bank-home.js'))[1])(); /* the ONE order lives in cap-bank-home (bank hard, #915); read, never retyped */ return ctx; };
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
const takeSrc = rd('cap-bank.js'); const takeCode = (code) => code.slice(code.indexOf('function bkbKeptSpan'), code.indexOf('/** the digits of an account number or name'));
/** runs the REAL bankTake on the Banksia shape: kept file 2026-10-01..2026-11-28, lines 20 and 25 Oct; returns what the reader saw as the statement's days */
async function runTake(code, kept) {
  const seen = {}, BANK_PAGE = { acct: '1500', kept, keptPeriod: kept ? { from: '2026-10-01', to: '2026-11-28' } : null, m: {} };
  const ctx = { BANK_PAGE, tx, bkbHash: async () => 'abcdef0123456789abcdef', bkbNoCountryWords: () => '', bkbCountry: () => 'AU', bkbSave() {}, bkbLoad: () => '', bkbAcctCur: () => 'AUD', bkbStatementCurrency: () => 'AUD', bankRefused() {}, peBad() {}, typeof_BKSH: 0,
    CBBankRecon: { parse: () => ({ ok: true, currency: 'AUD', lines: [{ date: '2026-10-20', credit_minor: 7500, debit_minor: 0 }, { date: '2026-10-25', credit_minor: 0, debit_minor: 7500 }], closing_minor: 2121250 }) }, bankCurrencyRun: async () => { seen.from = BANK_PAGE.from; seen.to = BANK_PAGE.to; } };
  ctx.CBBankPreviewCheck = require('../public/app/bank-preview-check.js'); /* the page reads a file through the statement check */
  ctx.CBBankTbLine = (require('../public/app/bank-tb-line.js'), globalThis.CBBankTbLine); vm.createContext(ctx); vm.runInContext(takeCode(code) + ';this.bankTake=bankTake;', ctx); await ctx.bankTake('x', 'cafe-q2-2026-27.csv', false);
  return seen;
}
(async () => {
  const kept = await runTake(takeSrc, true), plain = await runTake(takeSrc, false);
  await t('R5 #1a: a kept file (1 Oct to 28 Nov, lines 20 and 25 Oct) is read as 1 Oct to 28 Nov: statement and books share the as-at', () => assert.deepStrictEqual(kept, { from: '2026-10-01', to: '2026-11-28' }));
  await t('a file read from the device (not kept) keeps its own first and last line', () => assert.deepStrictEqual(plain, { from: '2026-10-20', to: '2026-10-25' }));
  const undone = await runTake(takeSrc.replace('if (!(BANK_PAGE.kept && BANK_PAGE.keptPeriod)) return;', 'return;'), true);
  await t('UNDONE (the rule removed) the same run reads 20 Oct to 25 Oct: the test is red without the rule', () => assert.deepStrictEqual(undone, { from: '2026-10-20', to: '2026-10-25' }));

  /* R8-01 / R8-05 / R8-07, Banksia October: signed 29 Nov with a 75.00 difference (bank 21,491.00, books 21,416.00), the 31 Oct 75.00 deposit still open, books now 21,361.00 */
  const rowsCode = (() => { const c = rd('cap-bank-rows.js'); return c.slice(c.indexOf('function bkbRowStanding'), c.indexOf('/** what opens under a line')); })();
  const rowsOf = (record) => { const ctx = { BANK_PAGE: { rows: [{ id: 'l1', status: 'unmatched', date: '2026-10-31', in: true, amount_minor: 7500, narration: 'CASH DEPOSIT REF 77241' }] }, bkbGroupOf: () => 'need', bkbRowGroup: () => 'need', bkshItemOf: () => null, bankStoreSignedNow: () => record, CBBankLines: { markLookAlikes() {} }, CBBankPreview: {} }; ctx.CBBankTbLine = (require('../public/app/bank-tb-line.js'), globalThis.CBBankTbLine); vm.createContext(ctx); vm.runInContext(rowsCode + ';this.run=bkbLineRows;', ctx); return ctx.run(); };
  await t('R8-05: a month signed with an open line keeps it under Needs you (not in no tab)', () => { assert.strictEqual(rowsOf({ open_lines: 1, difference_minor: 7500 })[0].status, 'need'); assert.strictEqual(rowsOf({ open_lines: null })[0].status, 'need'); });
  await t('R8-05: a month signed clean still shows no open line', () => assert.strictEqual(rowsOf({ open_lines: 0 })[0].status, 'signed'));
  const verdictCode = (() => { const c = rd('cap-bank.js'), h = rd('cap-bank-home.js'), at = h.indexOf('const bkhLegacyWords'); return h.slice(at, h.indexOf(String.fromCharCode(10), at)) + ';' + c.slice(c.indexOf('function bkbSheetGap'), c.indexOf('/** the page when there is no reconciliation')); })();
  const verdict = (rec, open, fig) => { const ctx = { tx, txf, bkbE: String, bkMoney: (m) => (m / 100).toFixed(2), bankStoreSignedNow: () => rec, bankStoreOpenLines: () => open, bankFigures: () => fig }; ctx.CBBankTbLine = (require('../public/app/bank-tb-line.js'), globalThis.CBBankTbLine); vm.createContext(ctx); vm.runInContext(verdictCode + ';this.run=bkbBrsVerdict;', ctx); return ctx.run({ tied: true }); };
  await t('R8-01: the sheet words the legacy sign-off with #873 legacy words (bkhLegacyWords, from legacy_difference_minor), never Nothing is unexplained', () => { const h = verdict({ difference_minor: 7500, legacy_difference_minor: 7500, open_lines: 1, currency: 'AUD' }, 1, { nil: false }); assert.ok(h.includes('Signed with a difference of 75.00 (before the rule)') && !h.includes('Nothing is unexplained'), h); });
  await t('R8-01: no record gap and no open line: the old tied words stand', () => assert.ok(/Nothing is unexplained/.test(verdict(null, 0, { nil: false }))));
  await t('R8-07: the signed sentence on the sheet says the books changed (21,361.00 now), not only the grid', () => {
    const ctx = mk();
    vm.runInContext("bankStoreState.mode='server'; bankStoreState.view={brs:{ok:true},acct:'1500',to:'2026-10-31'}; bankStoreState.statements=[{period_from:'2026-10-08',period_to:'2026-10-31',at:'2026-11-29',open_lines:1,difference_minor:7500,currency:'AUD'}]; BKST.data.signed_as_at.accounts=[{code:'1500',period_to:'2026-10-31',stale:true,books_now_minor:2136100}]", ctx);
    assert.ok(/the books have changed since: now 21361.00/.test(vm.runInContext('bankStoreSignedWords()', ctx)));
  });

  await t('bankStoreStaleNow: no account on the page means no stale line is its own', () => {
    const ctx = mk();
    vm.runInContext("bankStoreState.view={}; BKST.data.signed_as_at.accounts=[{code:'1500',period_to:'2026-10-31',stale:true,books_now_minor:2136100}]", ctx);
    assert.strictEqual(vm.runInContext("bankStoreStaleNow({ period_to: '2026-10-31' })", ctx), null);
    vm.runInContext("bankStoreState.view={ acct: '1500' }", ctx);
    assert.ok(vm.runInContext("bankStoreStaleNow({ period_to: '2026-10-31' })", ctx));
  });
  await t('GUARD: the legacy sign-off is worded in the three files that already own it (TB line, grid, statement list) and the sheet calls bkhLegacyWords: no second place', () => {
    const dir = path.join(__dirname, '..', 'public', 'app'), owners = ['bank-tb-line.js', 'cap-bank-home.js', 'cap-bank-statements.js'];
    const words = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && rd(f).includes('(before the rule)'));
    assert.deepStrictEqual(words.filter((f) => !owners.includes(f)), [], 'a second place words a legacy sign-off: ' + words.join(', '));
    assert.ok(rd('cap-bank.js').includes('bkhLegacyWords('));
  });
  console.log(String.fromCharCode(10) + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
