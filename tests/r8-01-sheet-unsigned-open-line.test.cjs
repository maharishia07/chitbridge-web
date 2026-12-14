/* tests/r8-01-sheet-unsigned-open-line.test.cjs: 14 Dec 2026, circle path check on a fresh AU shop (sit-grund): the October statement was never signed off (no record) and its
   L8 deposit (75.00) is still open, yet the sign-off sheet said "Nothing is unexplained: every difference is a named line below" to an auditor. The sheet's verdict reads the SAME
   open-lines answer the Bank page counts (bankStoreOpenLines = BANK_PAGE.counts.needs_you): with a line open and no record it says how many lines still need you; with none open the
   old tied words stand; a legacy sign-off still wears the legacy words. Run: node tests/r8-01-sheet-unsigned-open-line.test.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
const tx = (s) => s, txf = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]);
const code = () => { const c = rd('cap-bank.js'), h = rd('cap-bank-home.js'), at = h.indexOf('const bkhLegacyWords'); return h.slice(at, h.indexOf(String.fromCharCode(10), at)) + ';' + c.slice(c.indexOf('function bkbSheetGap'), c.indexOf('/** the page when there is no reconciliation')); };
const verdict = (rec, open, fig, gate) => {
  const ctx = { tx, txf, bkbE: String, bkMoney: (m) => (m / 100).toFixed(2), bankStoreSignedNow: () => rec, bankStoreOpenLines: () => open, bankFigures: () => fig }; if (gate !== undefined) ctx.bankSoNotInBooks = () => gate;
  vm.createContext(ctx); ctx.CBBankTbLine = (require('../public/app/bank-tb-line.js'), globalThis.CBBankTbLine);
  vm.runInContext(code() + ';this.run=bkbBrsVerdict;', ctx); return ctx.run({ tied: true });
};
let fail = 0;
const t = (n, f) => { try { f(); console.log('   ok   ' + n); } catch (e) { fail++; console.log('   FAIL ' + n + '\n          ' + e.message); } };
t('R8-01 unsigned month, one line open: the sheet says it, never Nothing is unexplained', () => { const h = verdict(null, 1, { nil: false }); assert.ok(/1 statement lines still need you/.test(h) && !/Nothing is unexplained/.test(h), h); });
t('R8-01 unsigned month, no line open: the old tied words stand', () => assert.ok(/Nothing is unexplained/.test(verdict(null, 0, { nil: false }))));
t('R8-01 a line only ASKED (not counted by needs you) still stops "nothing unexplained": the sign-off gate\'s own list (needs you + told + asked) wins when it is there', () => { const h = verdict(null, 0, { nil: false }, 2); assert.ok(/2 statement lines still need you/.test(h) && !/Nothing is unexplained/.test(h), h); });
t('R8-01 legacy sign-off keeps the legacy words', () => { const h = verdict({ difference_minor: 7500, legacy_difference_minor: 7500, open_lines: 1, currency: 'AUD' }, 1, { nil: false }); assert.ok(/before the rule/.test(h) && !/Nothing is unexplained/.test(h), h); });
if (fail) process.exit(1);
console.log('r8-01-sheet-unsigned-open-line: ok');
