/* tests/r8-01-sheet-unsigned-open-line.test.cjs: 14 Dec 2026, circle path check on a fresh AU shop (sit-grund): the October statement was never signed off (no record) and its
   L8 deposit (75.00) is still open, yet the sign-off sheet said "Nothing is unexplained: every difference is a named line below" to an auditor. The sheet's verdict reads the SAME
   open-lines answer the Bank page counts (bankStoreOpenLines = BANK_PAGE.counts.needs_you): with a line open and no record it says how many lines still need you; with none open the
   old tied words stand; a legacy sign-off still wears the legacy words. Run: node tests/r8-01-sheet-unsigned-open-line.test.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
const tx = (s) => s, txf = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]);
const code = () => { const c = rd('cap-bank.js'), h = rd('cap-bank-home.js'), at = h.indexOf('const bkhLegacyWords'); return h.slice(at, h.indexOf(String.fromCharCode(10), at)) + ';' + c.slice(c.indexOf('function bkbSheetGap'), c.indexOf('/** the page when there is no reconciliation')); };
const brsCode = () => { const b = rd('cap-bank-brs.js'), cut = (name) => b.slice(b.indexOf('function ' + name + '('), b.indexOf('\n}\n', b.indexOf('function ' + name + '(')) + 3); return cut('bankSoKinds') + cut('bankSoKindWords') + cut('bankSoNotInBooks') + cut('bankSoSheetWords') + b.slice(b.indexOf('const bankSoSheetOpen ='), b.indexOf('\n', b.indexOf('const bankSoSheetOpen =')) + 1); }; /* the sign-off gate's own count and words (cap-bank-brs.js), read, never retyped */
const verdict = (rec, open, fig, unread, counts) => {
  const ctx = { tx, txf, bkbE: String, bkMoney: (m) => (m / 100).toFixed(2), bankStoreSignedNow: () => rec, bankFigures: () => fig, BANK_PAGE: { counts: counts || { needs_you: open || 0 }, rows: [] } }; if (open !== undefined || counts) vm.runInContext(brsCode(), vm.createContext(ctx)); if (unread !== undefined) ctx.bankStoreLinesUnread = () => unread;
  ctx.CBBankTbLine = (require('../public/app/bank-tb-line.js'), globalThis.CBBankTbLine);
  vm.runInContext(code() + ';this.run=bkbBrsVerdict;', vm.isContext(ctx) ? ctx : vm.createContext(ctx)); return ctx.run({ tied: true });
};
let fail = 0;
/* 14 Dec (Athi's rule: not known is not zero): the lines of the month were not read on this page, or no counting function is here: never the green tick */
const t = (n, f) => { try { f(); console.log('   ok   ' + n); } catch (e) { fail++; console.log('   FAIL ' + n + '\n          ' + e.message); } };
t('R8-01 unsigned month, one line open: the sheet says it, never Nothing is unexplained', () => { const h = verdict(null, 1, { nil: false }); assert.ok(/1 statement lines still need you/.test(h) && !/Nothing is unexplained/.test(h), h); });
t('R8-01 unsigned month, no line open: the old tied words stand', () => assert.ok(/Nothing is unexplained/.test(verdict(null, 0, { nil: false }))));
t('R8-01 legacy sign-off keeps the legacy words', () => { const h = verdict({ difference_minor: 7500, legacy_difference_minor: 7500, open_lines: 1, currency: 'AUD' }, 1, { nil: false }); assert.ok(/before the rule/.test(h) && !/Nothing is unexplained/.test(h), h); });
t('R8-01 lines not read on this page (counts missing): the warning, never the tick', () => { const h = verdict(null, 0, { nil: false }, true); assert.ok(/not read yet/.test(h) && !/Nothing is unexplained|pe-ok/.test(h), h); });
t('R8-01 no counting function at all: the warning, never the tick', () => { const h = verdict(null, undefined, { nil: false }); assert.ok(/not read yet/.test(h) && !/pe-ok/.test(h), h); });
t('R8-01 lines read and none open: the tick stands', () => assert.ok(/pe-ok/.test(verdict(null, 0, { nil: false }, false))));
t('R8-01 a line only ASKED still stops the tick, and the sentence names the kind with its count', () => { const h = verdict(null, undefined, { nil: false }, false, { needs_you: 0, told: 0, asked: 1 }); assert.ok(/pe-warn/.test(h) && !/pe-ok|Nothing is unexplained/.test(h) && /1 asked/.test(h) && !/need you/.test(h.replace(/not explained or not in your books yet: /, '')), h); });
t('R8-01 a line only TOLD, and a line WAITING for the owner, each stop the tick with their own kind', () => {
  const told = verdict(null, undefined, { nil: false }, false, { needs_you: 0, told: 2, asked: 0 }); assert.ok(/2 told/.test(told) && !/pe-ok/.test(told), told);
  const waiting = (() => { const ctx = { tx, txf, bkbE: String, bkMoney: String, bankStoreSignedNow: () => null, bankFigures: () => ({ nil: false }), BANK_PAGE: { counts: { needs_you: 1, told: 0, asked: 0 }, rows: [{ status: 'bank-only', waiting: true }] } }; vm.createContext(ctx); vm.runInContext(brsCode(), ctx); ctx.CBBankTbLine = (require('../public/app/bank-tb-line.js'), globalThis.CBBankTbLine); vm.runInContext(code() + ';this.run=bkbBrsVerdict;', ctx); return ctx.run({ tied: true }); })();
  assert.ok(/1 waits for the owner to accept/.test(waiting) && !/pe-ok/.test(waiting), waiting);
});
if (fail) process.exitCode = 1;
console.log('r8-01-sheet-unsigned-open-line: ok');
