'use strict';
/**
 * tests/daybook-group-drcr-server.test.cjs - ONE-FIGURE per-day Dr/Cr (28 Nov 2026, drift exit): a paged Day book's group head says the SERVER's Dr and Cr for the day (week, month): GET /daybook's `drcr_by_day` covers the whole range, so a page that cuts a day never changes them.
 *  - golden (hand case): 10 Nov holds two cash sales, 1000.00 + 2000.00 (Dr 3000.00, Cr 3000.00), 11 Nov one of 500.00; the page holds ONE entry of 10 Nov (Dr and Cr 1000.00): the day head says Dr 3000.00 Cr 3000.00, the week head (Mon 9 Nov) 3500.00 each, the month 3500.00 (never the 1000.00 of the page); no drcr_by_day (an older api) = no Dr and no Cr in the head.
 *  - the scan: the head reads bkDvGroupDrCr and no line of the page is added into Dr or Cr.
 *  - MUTATION: the head put back to adding the page's lines goes red.
 * Run: node tests/daybook-group-drcr-server.test.cjs
 */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const check = (what, fn) => { try { fn(); pass++; console.log('  ok  ' + what); } catch (e) { fail++; console.log('  FAIL ' + what + '\n      ' + e.message); } };
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
const NL = String.fromCharCode(10);
const fn = (text, name) => { const i = text.indexOf(NL + 'function ' + name + '('); if (i < 0) return ''; const j = text.slice(i + 1).indexOf(NL + '}' + NL); return text.slice(i, i + 1 + j + 2); };
const scan = (text) => {
  const out = [], head = fn(text, 'bkDvGroupSummary'), reader = fn(text, 'bkDvGroupDrCr');
  if (!reader || !/drcr_by_day/.test(reader)) out.push('no bkDvGroupDrCr reading drcr_by_day');
  if (!/bkDvGroupDrCr\(mode, key, currency\)/.test(text.slice(text.indexOf('function bkDvGroup('), text.indexOf('function bkDvGroup(') + 600))) out.push('the group head does not read bkDvGroupDrCr');
  if (/dr\s*\+=|cr\s*\+=|dr_minor|cr_minor/.test(head)) out.push('the head adds Dr or Cr from the page');
  return out;
};
check('the head reads the server per-day Dr and Cr and adds none from the page', () => assert.deepStrictEqual(scan(src), []));
/* the real money engine and the page's money helper (cap-books reads its sums through CBUiMoney.wholeOp / sumMinor) */
function realMoneyUi() {
  globalThis.window = globalThis; globalThis.ui = { words: (english) => english, escape: (text) => text, style() {} }; globalThis.CBLocale = { number: () => '1' };
  globalThis.CBMoney = require('../public/engine/money.js');
  vm.runInThisContext(fs.readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'ui-field.js'), 'utf8'));
  vm.runInThisContext(fs.readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'ui-money.js'), 'utf8'));
  return vm.runInThisContext('CBUiMoney');
}
const box = { CBUiMoney: realMoneyUi(), BK: { dv: { r: { drcr_by_day: { '2026-11-10': { dr_minor: 300000, cr_minor: 300000 }, '2026-11-11': { dr_minor: 50000, cr_minor: 50000 } } } } }, tx: (x) => x, txn: (a, b, o) => (o.count === 1 ? a : b).replace('{count}', o.count), bkMoney: (v) => (v / 100).toFixed(2), bkDaySales: () => ({ tenders: [] }), bkDvFmt: (d) => d, txf: (a) => a };
vm.createContext(box);
vm.runInContext(fn(src, 'bkDvKeyOf') + fn(src, 'bkDvGroupOf') + fn(src, 'bkDvByGroup') + fn(src, 'bkDvAddDrCr') + fn(src, 'bkDvGroupDrCr') + fn(src, 'bkDvGroupSummary'), box);
const page = [{ posting_date: '2026-11-10', lines: [{ code: '4100', dr_minor: 0, cr_minor: 100000 }, { code: '1010', dr_minor: 100000, cr_minor: 0 }] }];
const head = (mode, key) => box.bkDvGroupSummary('INR', box.bkDvGroupDrCr(mode, key, 'INR'));
check('golden: the day head says Dr 3000.00 · Cr 3000.00 (the page holds 1000.00 of each)', () => assert.ok(/Dr 3000\.00 · Cr 3000\.00/.test(head('day', '2026-11-10')), head('day', '2026-11-10')));
check('golden: the week head (Mon 9 Nov) says 3500.00 each and the month head 3500.00 each', () => { assert.ok(/Dr 3500\.00 · Cr 3500\.00/.test(head('week', '2026-11-09')), head('week', '2026-11-09')); assert.ok(/Dr 3500\.00 · Cr 3500\.00/.test(head('month', '2026-11')), head('month', '2026-11')); });
check('an older api (no drcr_by_day): no Dr and no Cr in the head, never the page\'s own sum', () => { box.BK.dv.r = {}; assert.ok(!/Dr|Cr/.test(head('day', '2026-11-10')), head('day', '2026-11-10')); });
check('MUTATION: the old head (adds the page\'s lines) turns the scan red', () => {
  const A = 'function bkDvGroupSummary(c, drcr, count) {';
  const old = src.replace(A, A + '\n  var dr = 0, cr = 0;\n  entries.forEach(function (e) { (e.lines || []).forEach(function (item) { dr += Number(item.dr_minor || 0); cr += Number(item.cr_minor || 0); }); });');
  assert.notStrictEqual(old, src); assert.ok(scan(old).length > 0);
});
console.log('\n  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
