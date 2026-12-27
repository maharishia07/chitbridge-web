'use strict';
// @type: unit
/**
 * books-pl-months.test.cjs — the new Profit and loss (public/app/place-plmonths.js, switch word plmonths) and the month table it widens.
 * OWNS      the proof that the month table is as it was without the new page's look, and carries "% of income" from the server's shares with it; the day and month words; what is asked for on a phone
 * CALLED BY ci.yml (the unit checks)
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const page = require('../public/app/place-plmonths.js');
let ran = 0;
const ok = (name) => { ran++; console.log('ok  ' + name); };

global.monthNames = () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
global.shopDay = (day, form) => form + ' ' + day;
assert.strictEqual(page.longDay('2027-01-02'), 'full 2027-01-02'); /* the one date helper, in its long form (titles, paper) */
assert.strictEqual(page.heading({ from: '2026-07-01', to: '2026-07-31' }, 'month'), 'Jul 26');
assert.strictEqual(page.heading({ from: '2026-07-01', to: '2026-09-30' }, 'quarter'), 'Jul – Sep 26');
ok('days and months in the page\'s words');

global.innerWidth = 390;
assert.strictEqual(page.wanted(), 'whole');
global.innerWidth = 1366;
assert.strictEqual(page.wanted(), 'month', 'never chosen: month by month');
global.cbStoreRead = () => 'quarter';
assert.strictEqual(page.wanted(), 'quarter');
global.cbStoreRead = () => 'nonsense';
assert.strictEqual(page.wanted(), 'month');
ok('a phone reads the whole period; a wide screen the last choice, else month by month');

/* HAND FIGURES: one sales ledger, 100.00 and 300.00 in two months, 400.00 together; rent 40.00 each, 80.00; profit 320.00, 80% of income */
const ctx = { esc: String, escJs: String, tx: (s) => s, bkFig: (m) => String(m), bkSharePct: (bp) => bp / 100 + '%', bkProfitWord: () => 'Profit', bkProfitShown: (m) => m, bkMountAttribute: () => '', monthNames: global.monthNames, window: {} };
vm.createContext(ctx);
vm.runInContext(read('cap-books-plcols.js') + '\nthis.table = plcTable;', ctx);
const line = (code, name, months, share) => ({ label: name, amount_minor: months[0] + months[1], share_bp: share, columns_minor: months, accounts: [{ code, name, amount_minor: months[0] + months[1], share_bp: share, columns_minor: months }] });
const reply = { by: 'month', total_income_minor: 40000, total_expense_minor: 8000, profit_minor: 32000, profit_share_bp: 8000, total_income_share_bp: 10000, total_expense_share_bp: 2000,
  by_line: { income: [line('4000', 'Sales', [10000, 30000], 10000)], expense: [line('6010', 'Rent', [4000, 4000], 2000)] } };
const columns = [{ from: '2026-07-01', to: '2026-07-31', total_income_minor: 10000, total_expense_minor: 4000, profit_minor: 6000 }, { from: '2026-08-01', to: '2026-08-31', total_income_minor: 30000, total_expense_minor: 4000, profit_minor: 26000 }];
const cells = (html) => (html.match(/<t[dh]\b/g) || []).length;
const before = ctx.table(reply, columns, 'AUD');
assert.ok(!before.includes('% of income') && !before.includes('bk-profit') && before.includes('Jul 2026'), 'as it was without the new look');
const after = ctx.table(reply, columns, 'AUD', { heading: page.heading });
assert.ok(after.includes('>Jul 26<') && after.includes('% of income') && after.includes('bk-profit'));
['10000', '30000', '40000', '6000', '26000', '32000', '100%', '20%', '80%'].forEach((figure) => assert.ok(after.includes('>' + figure + '<'), figure));
assert.strictEqual(6000 + 26000, 32000, 'the months make the total');
assert.strictEqual(cells(after), cells(before) + 6, 'one more cell on the head, each ledger, each total and the profit row');
ok('the month table gains "% of income" from the server\'s shares, and only with the new look');

/* THE ONE ROW (drawing of 27 Dec): the period list, what is asked, what each view offers, the three figures, what a press shows */
const periods = (global.tx = (s) => s, page.periods('2026-12-27', '2026-07-01'));
assert.deepStrictEqual(periods.map((item) => item[0]), ['ytd:0', 'quarter:0', 'quarter:-1', 'mtd:0', 'mtd:-1', 'mtd:-2', 'mtd:-3', 'mtd:-4', 'mtd:-5', 'year:0', 'custom']);
assert.strictEqual(periods[3][1], 'Dec 2026');
assert.strictEqual(periods[8][1], 'Jul 2026');
assert.deepStrictEqual(page.periods('2026-12-27', '2026-07-01', '2023-08-15').slice(9), [['year:0', 'Last year'], ['year:-1', 'Jul 2024 – Jun 2025'], ['year:-2', 'Jul 2023 – Jun 2024'], ['custom', 'Other dates']], 'each older year the books hold');
global.BK_PL = { preset: 'ytd', step: 0, compare: 'year' };
global.bkPlQuery = () => ({ compare: global.BK_PL.compare, preset: global.BK_PL.preset, step: global.BK_PL.step });
assert.deepStrictEqual(page.queryFor('month'), { query: { compare: 'none', preset: 'ytd', step: 0 }, by: 'month' }, 'months are never compared');
assert.strictEqual(page.queryFor('whole').query.compare, 'year');
assert.strictEqual(page.queryFor('chart').by, 'month');
global.BK_PL = { preset: 'mtd', step: -1, compare: 'period' };
assert.strictEqual(page.queryFor('month').query.compare, 'period', 'one month reads as a whole period');
assert.strictEqual(page.queryFor('chart').query.compare, 'none');
global.bkToday = () => '2026-12-27';
global.bkFyFrom = () => '2026-07-01';
global.bkBooksStart = () => '';
global.cbStoreRead = () => null;
assert.deepStrictEqual(page.menus('month').map((menu) => menu.key), ['period', 'view', 'download']);
assert.deepStrictEqual(page.menus('chart').map((menu) => menu.key), ['period', 'view', 'type', 'download']);
assert.strictEqual(page.menus('month')[0].value, 'mtd:-1');
Object.assign(global, { esc: String, bkSharePct: (bp) => bp / 100 + '%', bkProfitWord: () => 'Profit', bkProfitShown: (m) => m, bkMoney: (m) => 'A$' + m });
const tiles = page.tilesHTML(Object.assign({ currency: 'AUD', compare: { profit_minor: 100, total_income_minor: 200, total_expense_minor: 100 } }, reply));
['plm-income', 'plm-expense', 'plm-profit', 'plm-was', 'A$40000', 'A$8000', 'A$32000', '20% of income', 'before income tax', 'was A$100'].forEach((mark) => assert.ok(tiles.includes(mark), mark));
const kinds = ['income', 'group', 'line', 'total', 'expense', 'group', 'line', 'group', 'line', 'total', 'result'];
assert.deepStrictEqual(page.rowsShown(kinds, '', {}), [true, false, true, true, true, true, true, true, true, true, true], 'a lone subgroup says no name of its own');
assert.deepStrictEqual(page.rowsShown(kinds, 'income', {}), [true, false, true, true, false, false, false, false, false, false, false]);
assert.deepStrictEqual(page.rowsShown(kinds, 'profit', { expense: true }), [true, false, true, true, true, false, false, false, false, true, true]);
ok('one row, three figures and the rows a press leaves');
console.log(ran + ' checks passed');
