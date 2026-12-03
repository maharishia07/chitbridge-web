'use strict';
/**
 * tests/daybook-group-sales-server.test.cjs - ONE-FIGURE per-day sales (28 Nov 2026, drift exit): a paged Day book's group head says the SERVER's Sales for the day (week, month): GET /daybook's `sales_by_day` covers the whole range, so a page that cuts a day never changes it.
 *  - golden (hand case): 10 Nov holds 1000.00 + 2000.00 of Sales, 11 Nov 500.00; the page holds ONE entry of 10 Nov (1000.00): the day head says 3000.00, the week head 3500.00, the month 3500.00 (never the 1000.00 of the page); no sales_by_day (an older api) = no Sales figure.
 *  - the scan: the head reads bkDvGroupSales and no line or entry of the page is added into Sales.
 *  - MUTATION: the head put back to adding the page's lines goes red.
 * Run: node tests/daybook-group-sales-server.test.cjs
 */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const check = (what, fn) => { try { fn(); pass++; console.log('  ok  ' + what); } catch (e) { fail++; console.log('  FAIL ' + what + '\n      ' + e.message); } };
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
const NL = String.fromCharCode(10);
const fn = (text, name) => { const i = text.indexOf(NL + 'function ' + name + '('); if (i < 0) return ''; const j = text.slice(i + 1).indexOf(NL + '}' + NL); return text.slice(i, i + 1 + j + 2); };
const scan = (text) => {
  const out = [], head = fn(text, 'bkDvGroupSummary'), reader = fn(text, 'bkDvGroupSales');
  if (!reader || !/sales_by_day/.test(reader)) out.push('no bkDvGroupSales reading sales_by_day');
  if (!/bkDvGroupSales\(mode, key\)/.test(text.slice(text.indexOf('group: {'), text.indexOf('group: {') + 600))) out.push('the group head does not read bkDvGroupSales');
  if (/sales\s*\+=|cr_minor[^;]*sales|dayBookKind\(e\) === 'Sales'|\^4/.test(head)) out.push('the head adds Sales from the page');
  return out;
};
check('the head reads the server per-day Sales and adds none from the page', () => assert.deepStrictEqual(scan(src), []));
const box = { BK: { dv: { r: { sales_by_day: { '2026-11-10': 300000, '2026-11-11': 50000 } } } }, tx: (x) => x, txn: (a, b, o) => (o.count === 1 ? a : b).replace('{count}', o.count), bkMoney: (v) => (v / 100).toFixed(2), dayBookKind: () => 'Sales', bkDaySales: () => ({ tenders: [] }), bkDvFmt: (d) => d, txf: (a) => a };
vm.createContext(box);
vm.runInContext(fn(src, 'bkDvGroupOf') + fn(src, 'bkDvGroupSales') + fn(src, 'bkDvGroupSummary'), box);
const page = [{ posting_date: '2026-11-10', lines: [{ code: '4100', dr_minor: 0, cr_minor: 100000 }, { code: '1010', dr_minor: 100000, cr_minor: 0 }] }];
const sales = (mode, key) => box.bkDvGroupSummary(page, 'INR', box.bkDvGroupSales(mode, key));
check('golden: the day head says 3000.00 (the page holds 1000.00 of it)', () => assert.ok(/Sales 3000\.00/.test(sales('day', '2026-11-10')), sales('day', '2026-11-10')));
check('golden: the week head (Mon 9 Nov) says 3500.00 and the month head 3500.00', () => { assert.ok(/Sales 3500\.00/.test(sales('week', '2026-11-09'))); assert.ok(/Sales 3500\.00/.test(sales('month', '2026-11'))); });
check('an older api (no sales_by_day): no Sales in the head, never the page\'s own sum', () => { box.BK.dv.r = {}; assert.ok(!/Sales/.test(sales('day', '2026-11-10'))); });
check('MUTATION: the old head (adds the page\'s lines) turns the scan red', () => {
  const old = src.replace("function bkDvGroupSummary(entries, c, sales, drcr, count) {\n  var list = bkDaySales(entries, null).tenders;", "function bkDvGroupSummary(entries, c, sales, drcr) {\n  var list = bkDaySales(entries, null).tenders;\n  sales = 0;\n  entries.forEach(function (e) { (e.lines || []).forEach(function (item) { if (/^4/.test(String(item.code))) sales += Number(item.cr_minor || 0); }); });");
  assert.notStrictEqual(old, src); assert.ok(scan(old).length > 0);
});
console.log(`\n  ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
