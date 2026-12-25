/* 25 Dec 2026: big and small numbers. ONE rule for every change percent (app/ui-money.js) and ONE way to show a tax number (app/helpers.js). Guards: no second copy of either. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const scripts = (dir) => fs.readdirSync(path.join(__dirname, '..', dir)).filter((name) => name.endsWith('.js')).map((name) => dir + '/' + name);
const files = scripts('public/app').concat(scripts('public/engine'));

/* the rule */
const context = vm.createContext({});
vm.runInContext(read('public/app/ui-money.js'), context);
const money = context.CBUiMoney;
assert.strictEqual(money.changePercent(1250, true, 50000, 'AUD'), '+12.5%');
assert.strictEqual(money.changePercent(999999999998000, true, 1, 'AUD'), '', 'a base under 1.00 has no percent');
assert.strictEqual(money.changePercent(1000, true, 0, 'AUD'), '', 'a base of zero has no percent');
assert.strictEqual(money.changePercent(1000, true, -99, 'AUD'), '', 'a small credit base too');
assert.strictEqual(money.changePercent(1000, true, 100, 'AUD'), '+10.0%', 'a base of exactly 1.00 counts');
assert.strictEqual(money.changePercent(99900, true, 100000, 'AUD'), '+999.0%');
assert.strictEqual(money.changePercent(15150826, true, 660030, 'AUD'), 'over 999%');
assert.strictEqual(money.changePercent(-150000, true, 660030, 'AUD'), 'down over 999%');
assert.strictEqual(money.sharePercent(2000), '20.0%', 'a share needs no base');

assert.strictEqual(money.sharePercent(-500000), '-5000.0%', 'a share past 999% stays exact: a loss of 5,000 on income of 100');
assert.strictEqual(money.changePercent(-500000, true, 660030, 'AUD'), 'down over 999%');
assert.ok(!('percentText' in money), 'one name for a change, one for a share');

/* no second rule: a change percent is never built by hand */
const own = /(change|yoy|growth|delta)[A-Za-z_]*[^;\n]{0,80}(toFixed\(\d\)\s*\+\s*'%'|\+\s*'%')|\/\s*100\s*\+\s*'%'[^\n]*change/i;
const allowed = { 'public/app/ui-money.js': true, 'public/app/cap-mis-trend.js': true, 'public/engine/chart-draw-rows.js': true };
for (const file of files) {
  const text = read(file);
  text.split('\n').forEach((line, at) => {
    if (!allowed[file] && own.test(line) && !/rule\.pct_bp/.test(line)) assert.fail(file + ':' + (at + 1) + ' builds a change percent itself; use CBUiMoney.changePercent');
    assert.ok(!/\bbkPct\(|percentText\(/.test(line), file + ':' + (at + 1) + ' says neither change nor share');
    assert.ok(!/bkChangePct\([^()]*share|bkSharePct\([^()]*change/i.test(line), file + ':' + (at + 1) + ' mixes a change and a share');
    for (const call of line.match(/bkChangePct\([^()]*change[^()]*\)/gi) || []) assert.ok(call.split(',').length >= 3, file + ':' + (at + 1) + ' a change percent is drawn without its base: ' + call);
  });
}
for (const file of ['public/app/cap-mis-trend.js', 'public/engine/chart-draw-rows.js']) assert.ok(read(file).includes('percentOutside('), file + ' keeps the one no-percent rule');

/* the tax number: one formatter */
for (const file of files) {
  if (file === 'public/app/helpers.js' || file.startsWith('public/app/country-lab') || file.startsWith('public/engine/')) continue;
  assert.ok(!/(verdict|abn|trn|gstin)[^\n;]*\.formatted\b/.test(read(file)), file + ' formats a tax number itself; use taxNumberShown (app/helpers.js)');
}
for (const file of ['public/app/tax-registration.js', 'public/app/cap-country-tax.js', 'public/app/cap-suppliers.js']) assert.ok(read(file).includes('taxNumberShown('), file + ' shows a tax number through the one helper');

/* the P&L file, month by month: the columns are written and the last one is the whole period */
const tbline = read('public/app/cap-books-tbline.js');
const csvBox = vm.createContext({ bkTbCsvMoney: (minor) => (minor == null ? '' : String(minor)), bkCsvCell: String, plcHeading: (column) => column.from.slice(0, 7) });
vm.runInContext(tbline.slice(tbline.indexOf('function bkCsvPct'), tbline.indexOf('/** the balance sheet on screen as CSV')), csvBox);
const byMonth = csvBox.bkPlCsv({
  currency: 'AUD', by: 'month', total_income_minor: 300, total_expense_minor: 500, profit_minor: -200,
  columns: [{ from: '2026-07-01', income_minor: 100, expense_minor: 200, profit_minor: -100 }, { from: '2026-08-01', income_minor: 200, expense_minor: 300, profit_minor: -100 }],
  by_line: { income: [{ accounts: [{ code: '4000', name: 'Sales', columns_minor: [100, 200], amount_minor: 300 }] }], expense: [{ accounts: [{ code: '5000', name: 'Rent', columns_minor: [200, 300], amount_minor: 500 }] }] }
}).trim().split('\r\n').map((line) => line.split(','));
assert.deepStrictEqual(byMonth[0], ['code', 'ledger', '2026-07', '2026-08', 'total']);
assert.strictEqual(byMonth.length, 6, 'the heads, two ledgers, two totals and the profit');
for (const line of byMonth.slice(1)) assert.strictEqual(Number(line[2]) + Number(line[3]), Number(line[4]), line[1] + ': the columns add to the whole period');

/* Print and Export come from a file read on demand: the P&L and the balance sheet wait for it, whichever page is opened first */
for (const name of ['async function bkPL(body)', 'async function bkBS(body)']) {
  const text = read('public/app/cap-books.js'), body = text.slice(text.indexOf(name));
  assert.ok(body.indexOf('await bkTbLineLoaded()') > 0 && body.indexOf('await bkTbLineLoaded()') < body.indexOf('bkStmtFootHTML('), name + ' draws the statement tools before their file is read');
}

console.log('change percent and tax number: ok');
