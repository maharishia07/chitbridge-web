/* tests/books-bs-page.test.cjs - the Balance sheet's one row, Month by month and the chart (books-bs-page.js), run outside the browser.
 * HAND  three months Jul-Sep 26: before the books / read / read. Bank 500000 then 550000; suppliers 0 then 3000000; liabilities above assets in Sep, so net assets are below nil and One column stands side by side.
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8').split('\r\n').join('\n');

const money = (minor) => (minor < 0 ? '-' : '') + 'A$' + (Math.abs(minor) / 100).toFixed(2);
const store = {};
const ctx = {
  tx: (s) => s, esc: String, bkMoney: money, bkFig: (minor) => (minor == null ? '' : money(minor)), bkDate: (day) => day, bkToday: () => '2026-09-27', bkYearStart: () => 7, bkBooksStart: () => '2026-08-01',
  monthNames: () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'], BK_BS: { kind: 'today' }, console,
  bkTbCsvMoney: (minor) => (minor == null ? '' : (minor / 100).toFixed(2)), bkCsvCell: (value) => String(value == null ? '' : value), bkCsvPct: (bp) => (bp == null ? '' : String(bp / 100)),
  bkBsShownDay: (reply) => reply.asOf, bkBsBalanced: (reply) => !!reply.balanced,
  cbStoreRead: (key) => store[key] || null, cbBsForm: { besideNow: () => ctx.beside }, beside: 'month', module: { exports: {} }
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(src('app/books-bs-chart.js'), ctx); /* the chart and the file, loaded first as accounts.html loads them */
vm.runInContext(src('app/books-bs-page.js'), ctx);
const page = ctx.module.exports;

const total = (minor, change) => ({ minor, change_first_minor: change });
const series = {
  currency: 'AUD',
  months: [{ month: '2026-07', as_at: '2026-07-31', before_books: true }, { month: '2026-08', as_at: '2026-08-31' }, { month: '2026-09', as_at: '2026-09-27', to_date: true }],
  balanced: [null, true, true],
  totals: { total_assets: total([null, 500000, 550000], 50000), total_liabilities: total([null, 0, 3000000], 3000000), total_equity: total([null, 500000, -2450000], -2950000), total_liab_equity: total([null, 500000, 550000], 50000), net_assets: total([null, 500000, -2450000], -2950000) },
  rows: [
    { side: 'assets', code: '1500', name: 'Bank', role: 'bank', minor: [null, 500000, 550000], change_first_minor: 50000 },
    { side: 'liabilities', code: '2100', name: 'Suppliers', role: 'creditors', minor: [null, 0, 3000000], change_first_minor: 3000000 },
    { side: 'liabilities', code: '2400', name: 'Customer deposits', role: 'customer_advance', minor: [null, 0, 50000], change_first_minor: 50000 }
  ]
};
page.hold({ series, reply: { fy_from: '2026-07-01', asOf: '2026-09-27', currency: 'AUD', balanced: true } });

/* the month table: a month before the books says so and stays blank, never nil; the change is the server's */
const table = page.monthsHTML(series, '', {});
assert.ok(table.includes('Jul 26<small> before your books</small>'), table);
assert.ok(table.includes('<td class="num"></td><td class="num">A$5000.00</td><td class="num">A$5500.00</td><td class="num">A$500.00</td>'), table);
assert.ok(table.includes('Since Aug 2026'), 'the first month with books names the change');
assert.ok(!page.monthsHTML(series, 'assets', {}).includes('Suppliers'), 'a pressed figure filters');
assert.ok(!page.monthsHTML(series, '', { assets: true }).includes('1500') && !page.monthsHTML(series, '', { assets: true }).includes('>Bank<'), 'a folded side keeps only its total');

/* a month that could not be read is said, and nothing says Balances */
const unread = JSON.parse(JSON.stringify(series));
unread.totals.total_assets.minor[1] = null;
unread.balanced[1] = null;
assert.ok(page.monthsHTML(unread, '', {}).includes('could not be read'));
page.hold({ series: unread });
assert.strictEqual(page.verdict('chart'), 'unknown');
page.hold({ series: Object.assign({}, series, { balanced: [null, true, false] }) });
assert.strictEqual(page.verdict('chart'), 'bad');
page.hold({ series });
assert.strictEqual(page.verdict('chart'), 'ok');

/* net assets below nil: the one column stands side by side */
ctx.CBDraw = { axis: { frame: (values) => ({ low: Math.min(0, ...values), high: Math.max(0, ...values), gutter: 40 }), grid: () => '' } };
assert.ok(page.columnSVG(series).includes('data-stacked="false"'));
assert.ok(page.columnSVG(Object.assign({}, series, { totals: Object.assign({}, series.totals, { net_assets: total([null, 500000, 100000], -400000) }) })).includes('data-stacked="true"'));
page.hold({ series });

/* customers: the advances are said with the server's amount */
assert.ok(page.advanceWords({ side: 'assets', role: 'debtors' }).includes('Advances of A$500.00 stand under liabilities'));
assert.strictEqual(page.advanceWords({ side: 'assets', role: 'bank' }), '');

/* which rows stand on the one-day sheet */
assert.ok(page.rowShown('bk-side-assets', '', {}) && !page.rowShown('bk-side-assets', 'equity', {}) && !page.rowShown('bk-side-assets', '', { assets: true }));
assert.ok(page.rowShown('bk-tot bk-side-assets', '', { assets: true }) && page.rowShown('bk-tot', '', {}) && !page.rowShown('bk-tot', 'assets', {}));

/* the day box: today, this year's month ends newest first, last year end, another date */
assert.strictEqual(page.days('2026-09-27', '2026-07-01').map((item) => item[0]).join(' '), 'today d:2026-08-31 d:2026-07-31 year custom');

/* the file is what is on screen: one day without a comparison has no earlier columns, the months carry their days */
store.cb_bs_view = 'day';
const reply = { asOf: '2026-09-27', currency: 'AUD', assets: [{ code: '1500', name: 'Bank', amount_minor: 550000, prior_month_minor: 500000, month_change_minor: 50000, month_change_bp: 1000 }], liabilities: [], equity: [], total_assets_minor: 550000, total_liabilities_minor: 0, total_equity_minor: 550000, total_liab_equity_minor: 550000, compare: { month: { as_at: '2026-08-27', total_assets_minor: 500000 } } };
page.hold({ reply, series: null, picked: '' });
assert.strictEqual(page.csv().split('\r\n')[0], 'code,ledger,2026-09-27,2026-08-27,change,change %');
ctx.beside = 'none';
assert.strictEqual(page.csv().split('\r\n')[0], 'code,ledger,2026-09-27');
store.cb_bs_view = 'months';
page.hold({ series });
assert.strictEqual(page.csv().split('\r\n')[0], 'code,ledger,2026-07-31,2026-08-31,2026-09-27,change since first month');
assert.ok(page.csv().includes('1500,Bank,,5000.00,5500.00,500.00'), page.csv());
console.log('books-bs-page: ok');
