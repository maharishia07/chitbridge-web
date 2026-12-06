/* tests/bank-chart-ties.test.cjs: ACC-459 (Bank home, FROZEN 6 Dec 2026): the figure "In your books today" and every month-end point of the Bank chart tie to the books' OTHER carried total.
 * HAND-COMPUTED (A$, AUD, bank ledger 1500): 1,000.00 at 30 Sep (carried in) · +500.00 on 5 Oct · -200.00 on 20 Oct · +100.00 on 3 Nov · -50.00 on 10 Nov; today 16 Nov 2026.
 *   Month-ends: Sep 1,000.00 · Oct 1,300.00 · Nov (today) 1,350.00.
 *   The Trial balance carries the SAME account as two totals, read on its own: Dr 1,600.00 (1,000.00 + 500.00 + 100.00) · Cr 250.00 (200.00 + 50.00) -> net 1,350.00, which is also the Balance sheet's bank line.
 * The figure is the ledger's own running balance cut by the page's ONE reader (bkbAsAt, cap-bank.js), never a sum made here; this test sets the figure beside the trial-balance bank line (two carried totals, compared, not computed twice)
 * and FAILS when the chart's reader stops tying (a sum of the lines, the opening dropped, the month's first day used as its end, a later day's balance).
 * Runs the REAL cap-bank-chart.js and the REAL bkbAsAt in a vm with a stub page. Run: node tests/bank-chart-ties.test.cjs (CI). */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };

const cap = app('cap-bank.js'), at = cap.indexOf('function bkbAsAt'), end = cap.indexOf('\n}\n', at) + 3;
assert(at > 0 && end > at, 'bkbAsAt exists');
const sb = { tx: (text) => text, txf: (text) => text, bkhPad: (n) => (n < 10 ? '0' : '') + n, bkhE: String, window: {}, document: {} };
vm.createContext(sb);
vm.runInContext(cap.slice(at, end) + '\n' + app('cap-bank-chart.js'), sb, { filename: 'cap-bank-chart.js' });

const line = (date, dr, cr, running) => ({ date, dr_minor: dr, cr_minor: cr, running_minor: running });
/* the ledger reply of 1 Oct to 16 Nov: opening = the books at the end of 30 Sep */
const reply = { currency: 'AUD', opening_minor: 100000, next: null, lines: [line('2026-10-05', 50000, 0, 150000), line('2026-10-20', 0, 20000, 130000), line('2026-11-03', 10000, 0, 140000), line('2026-11-10', 0, 5000, 135000)] };
/* the trial balance's bank line as at 16 Nov, as the api carries it: two totals */
const trialBalance = { asOf: '2026-11-16', rows: [{ code: '1500', dr_minor: 160000, cr_minor: 25000 }, { code: '2000', dr_minor: 0, cr_minor: 135000 }] };
const bankLine = trialBalance.rows.filter((row) => row.code === '1500')[0];
const TODAY = '2026-11-16';

t('the figure "In your books today" equals the Trial balance bank line (Dr 1,600.00 less Cr 250.00 = 1,350.00)', () => {
  const figure = sb.bkcBalanceAt(reply, '2026-10-01', TODAY);
  assert.strictEqual(figure, bankLine.dr_minor - bankLine.cr_minor);
  assert.strictEqual(figure, 135000);
});
t('the month-end points: Oct 1,300.00 (its last day), Nov 1,350.00 (today, the same figure as above), Sep 1,000.00 (the carried-in opening)', () => {
  const values = sb.bkcMonthEnds(reply, ['2026-10', '2026-11', '2026-12'], TODAY);
  assert.strictEqual(values['2026-10'], 130000);
  assert.strictEqual(values['2026-11'], 135000);
  assert.strictEqual(values['2026-11'], bankLine.dr_minor - bankLine.cr_minor, 'this month IS the trial-balance figure');
  assert.strictEqual(values['2026-12'], undefined, 'a month that has not begun carries nothing');
  assert.strictEqual(sb.bkcBalanceAt(reply, '2026-10-01', '2026-09-30'), 100000);
});
t('the month-end is its LAST day: 3 Nov (140,000) is not November, 10 Nov (135,000) is the figure on 16 Nov', () => {
  assert.strictEqual(sb.bkcBalanceAt(reply, '2026-10-01', '2026-11-03'), 140000);
  assert.strictEqual(vm.runInContext("bkcMonthEnd('2026-10')", sb), '2026-10-31');
  assert.strictEqual(vm.runInContext("bkcMonthEnd('2026-02')", sb), '2026-02-28');
});
t('a reply the reader cannot answer (paged, a line with no running balance) gives null, never a guessed figure', () => {
  assert.strictEqual(sb.bkcBalanceAt(Object.assign({}, reply, { next: 'x' }), '2026-10-01', TODAY), null);
  assert.strictEqual(sb.bkcBalanceAt({ opening_minor: 1, lines: [{ date: '2026-10-05', running_minor: null }] }, '2026-10-01', TODAY), null);
});
t('a month where the reader fails is a blank point (null), not 0', () => {
  const values = sb.bkcMonthEnds(Object.assign({}, reply, { next: 'x' }), ['2026-10'], TODAY);
  assert.strictEqual(values['2026-10'], null);
});
t('NO SECOND SUM: the chart file adds no money (no reduce, no dr/cr arithmetic, no opening plus lines): every figure is bkbAsAt', () => {
  const source = app('cap-bank-chart.js');
  assert.ok(!/\.reduce\(|dr_minor|cr_minor|running_minor/.test(source), 'the chart reads the ONE reader only');
  assert.ok(/bkbAsAt\(reply, from, day\)/.test(source) && /bkcBalanceAt\(nowReply/.test(source), 'the figure above the chart is read through it');
});
t('the figure above the chart and this month\'s point are ONE value (the point is overwritten by the figure)', () => {
  const source = app('cap-bank-chart.js');
  assert.ok(/values\[today\.slice\(0, 7\)\] = now/.test(source), 'this month\'s point IS the figure');
});
t('the year starts where the shop\'s own setting says: the chart takes bkhStartMonth, no month number is written in it', () => {
  const source = app('cap-bank-chart.js');
  assert.ok(/fyStartMonth: bkhStartMonth\(\)/.test(source) && !/fyStartMonth: \d/.test(source) && !/fyStart:\s*\d/.test(source));
});
console.log(pass + ' ok, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
