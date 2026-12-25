/* tests/reopen-signoff-1129.test.cjs: RE-OPEN A BANK SIGN-OFF on the Bank page + the before-the-rule words (lane reopen, 29 Nov 2026; api PR #1503).
 * HAND-COMPUTED: Banksia October signed 2026-10-31 with 7500 minor = A$75.00 difference (before rule 4). The owner sees the Re-open press on October (the newest sign-off), a reason is REQUIRED
 * (the one reason dialog), the dialog carries the one-way caution, the press sends POST /bank/statements/:seq/reopen {account, reason}, the grid is read again and October is no longer signed.
 * The auditor and an adviser firm are never offered the press. The legacy words appear on the grid, the trial balance bank line and the signed list. Runs the REAL cap-bank-home.js, bank-tb-line.js,
 * cap-bank-statements.js (the rest-words function) in a vm with a stub page. Every assertion fails when its fix is undone. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'];
const ACCOUNT = { account_id: 'a1', code: '1020', name: 'Business bank account' };
const SIGNED = { seq: 7, period_from: '2026-10-01', period_to: '2026-10-31', difference_minor: 7500, currency: 'AUD', at: '2026-11-29', legacy_difference_minor: 7500 };
const MONEY = (m) => 'A$' + (m / 100).toFixed(2);

function page(seat) {
  const calls = { api: [], dialog: null, paint: 0, ok: [], bad: [] };
  const data = { today: '2026-11-29', months, accounts: [ACCOUNT], cells: [{ account_id: 'a1', month: '2026-10', missing: false, file_ids: ['f1'] }], files: [{ id: 'f1', account_id: 'a1', period_from: '2026-10-01', period_to: '2026-10-31' }] /* FW3-02: signed is said per kept file, so the file is on the page */ };
  let signedNow = [Object.assign({}, SIGNED)];
  const ctx = {
    BKST: { data, fy: 2027, cur: 2027 }, calls,
    tx: (s) => s, txn: (one, many, count) => (count === 1 ? one : many).replace('{count}', count), txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m)),
    bkstMonth: (m) => ({ '10': 'Oct' }[m.slice(5)] || m), bkstAccountName: (a) => a.name, bkMoney: MONEY, esc: (s) => String(s), bkhE: undefined,
    bkYearStart: () => 7, /* ACC-468: the one year helper (cap-books.js); the fixture's year runs Jul-Jun, bankHomeSigned asks the sign-offs of it */
    bkbMayAct: () => seat !== 'auditor', bkbActing: () => seat === 'adviser',
    bkReasonDialog: (options) => { calls.dialog = options; },
    bkOnce: (key, btn, fn) => fn(),
    api: async (name, options) => { calls.api.push({ name, options }); if (name === 'booksBankLog') return { statements: signedNow }; if (name === 'booksBankReopen') { signedNow = []; return { reopened: {} }; } return {}; },
    bkcSlotsHtml: () => '', bankStmtPaint: () => { calls.paint++; }, peOk: (id, html) => calls.ok.push(html), peBad: (id, e) => calls.bad.push(e),
    window: { addEventListener() {} }, document: { addEventListener() {} }, console
  };
  vm.createContext(ctx);
  vm.runInContext(app('cap-bank-home.js'), ctx, { filename: 'cap-bank-home.js' });
  vm.runInContext("BANK_HOME.known = true; BANK_HOME.signed = { a1: " + JSON.stringify([SIGNED]) + " };", ctx);
  return ctx;
}
const grid = (ctx) => vm.runInContext('bankHomeGridHtml()', ctx);

(async () => {
  await t('the owner is offered Re-open on the month the newest sign-off ends in (BKS014-B66), and on no other month', () => {
    const h = grid(page('owner'));
    assert.ok(/data-cbsid="BKS014-B66"/.test(h) && /data-testid="bank-home-reopen-a1-2026-10"/.test(h) && /data-seq="7"/.test(h), h.slice(0, 600));
    assert.strictEqual((h.match(/BKS014-B66/g) || []).length, 1, 'one press only');
  });
  await t('the auditor is never offered Re-open (and still sees the sign-off)', () => {
    const h = grid(page('auditor'));
    assert.ok(!/bank-home-reopen|BKS014-B66/.test(h), 'no press for the auditor');
    assert.ok(/Monthly sign-offs/.test(h) && /Oct: Signed with a difference/.test(h), 'the sign-off is still said');
  });
  await t('an adviser firm is not offered Re-open either (the api door is out: owner and in-house accountant only)', () => {
    assert.ok(!/bank-home-reopen/.test(grid(page('adviser'))));
  });
  await t('legacy: the signed month says "Signed with a difference of A$75.00 (before the rule)", never hidden', () => {
    const h = grid(page('owner'));
    assert.ok(/Signed with a difference of A\$75\.00 \(before the rule\)/.test(h), h.slice(0, 900));
  });
  await t('the press opens the ONE reason dialog with the one-way caution; a reason is sent, with the account and the sign-off number', async () => {
    const ctx = page('owner');
    ctx.__btn = { getAttribute: (n) => ({ 'data-acct': 'a1', 'data-seq': '7', 'data-month': '2026-10' }[n]) };
    vm.runInContext('bankHomeReopen(__btn)', ctx);
    const d = ctx.calls.dialog;
    assert.ok(d && /Re-open/.test(d.title) && /cannot be signed again with that difference/.test(d.caution) && /not signed off until you sign it again/.test(d.caution), JSON.stringify(d));
    assert.strictEqual(typeof d.go, 'function');
    await d.go('signed before rule 4 with a 75.00 difference');
    const sent = ctx.calls.api.filter((c) => c.name === 'booksBankReopen')[0];
    assert.ok(sent && sent.options.params.seq === '7' && sent.options.body.account === '1020' && sent.options.body.reason === 'signed before rule 4 with a 75.00 difference', JSON.stringify(sent));
    assert.ok(ctx.calls.paint === 1 && ctx.calls.ok.length === 1 && ctx.calls.bad.length === 0, 'the grid is repainted and says so');
  });
  await t('after the re-open the grid reads the sign-offs again: October is no longer signed (open ●, no Re-open press, no legacy words)', async () => {
    const ctx = page('owner');
    ctx.__btn = { getAttribute: (n) => ({ 'data-acct': 'a1', 'data-seq': '7', 'data-month': '2026-10' }[n]) };
    vm.runInContext('bankHomeReopen(__btn)', ctx);
    await ctx.calls.dialog.go('needed to correct October');
    const h = grid(ctx);
    assert.ok(!/bank-home-reopen/.test(h) && !/before the rule/.test(h), h.slice(0, 700));
    /* 25 Dec: the home says sign-offs in a line only for a warning, so October is proven no longer signed where it IS said: the home's month chip and the Months tab */
    assert.ok(ctx.calls.api.some((c) => c.name === 'booksBankLog'), 'the sign-offs are read again');
    assert.strictEqual(vm.runInContext('(BANK_HOME.signed.a1 || []).length', ctx), 0, 'and October is no longer among them');
    for (const name of ['bank-hub-next.js', 'bank-hub-card.js', 'bank-hub-tabs.js']) vm.runInContext(app(name), ctx, { filename: name });
    ctx.bkstE = (s) => String(s);
    const row = "({ month: '2026-10', state: bankHomeStateOf(BKST.data, BKST.data.accounts[0], '2026-10'), lapsed: false })";
    const chip = vm.runInContext('bhcChipHtml(BKST.data.accounts[0], bhcRuns(BKST.data, bhnStrip([' + row + '], tx))[0])', ctx);
    assert.ok(/t-due/.test(chip) && /Not signed off/.test(chip), chip);
    const tab = vm.runInContext('bhtMonthRow(BKST.data.accounts[0], ' + row + ')', ctx);
    assert.ok(/Not signed/.test(tab) && !/bank-home-reopen|BKS014-B66/.test(tab), tab);
  });
  await t('a refused re-open (409 later month signed) is shown in words by the page, nothing repainted', async () => {
    const ctx = page('owner');
    ctx.api = async (name) => { if (name === 'booksBankReopen') throw new Error('A later month is still signed off'); return { statements: [] }; };
    ctx.__btn = { getAttribute: (n) => ({ 'data-acct': 'a1', 'data-seq': '7', 'data-month': '2026-10' }[n]) };
    vm.runInContext('bankHomeReopen(__btn)', ctx);
    await ctx.calls.dialog.go('try it');
    assert.ok(ctx.calls.bad.length === 1 && ctx.calls.paint === 0);
  });
  await t('the trial balance bank line says it too (bank-tb-line.js)', () => {
    const root = {};
    vm.runInContext(app('bank-tb-line.js'), vm.createContext({ globalThis: root, window: undefined }));
    const mod = root.CBBankTbLine || vm.runInContext('CBBankTbLine', Object.assign(vm.createContext({}), {}));
    const words = mod.wordsOf({ state: 'unexplained', currency: 'AUD', period_to: '2026-10-31', statement_minor: 100000, unexplained_minor: 7500, legacy_difference_minor: 7500, books_signed_minor: 92500 }, { tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]), day: (d) => d, money: MONEY });
    assert.ok(/Signed with a difference of A\$75\.00 \(before the rule\)/.test(words), words);
    const plain = mod.wordsOf({ state: 'unexplained', currency: 'AUD', period_to: '2026-10-31', statement_minor: 100000, unexplained_minor: 7500, books_signed_minor: 92500 }, { tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]), day: (d) => d, money: MONEY });
    assert.ok(/unexplained A\$75\.00/.test(plain) && !/before the rule/.test(plain), 'a row without legacy_difference_minor reads as before: ' + plain);
  });
  await t('the signed list line says it (cap-bank-statements.js bkstRestWords)', () => {
    const src = app('cap-bank-statements.js');
    const from = src.indexOf('function bkstRestWords'), to = src.indexOf('/** the bank balance at the period end');
    const ctx = vm.createContext({ tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]), bkMoney: MONEY });
    vm.runInContext(src.slice(from, to), ctx);
    assert.ok(/Signed with a difference of A\$75\.00 \(before the rule\)/.test(vm.runInContext("bkstRestWords({ unexplained_minor: 7500, legacy_difference_minor: 7500 }, 'AUD')", ctx)));
    assert.ok(/unexplained A\$75\.00/.test(vm.runInContext("bkstRestWords({ unexplained_minor: 7500 }, 'AUD')", ctx)));
  });
  await t('the endpoint and the new element code are registered where the guards read them', () => {
    assert.ok(/booksBankReopen: \{ m: 'POST', p: '\/api\/books\/bank\/statements\/:seq\/reopen' \}/.test(app('cap-bank-store.js')));
    assert.ok(/BKS014-B66/.test(fs.readFileSync(path.join(__dirname, '..', 'e2e', 'ui-codes-accounts.test.cjs'), 'utf8')), 'ui-codes-accounts lists BKS014-B66');
    assert.ok(/ask\)? ?\|\| 'Why are you opening it again\?'|options\.ask/.test(app('cap-books-lock.js')), 'the one reason dialog takes the question and the caution');
  });
  console.log(pass + ' ok, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
