'use strict';
/* ACC-470 (W6-16..18, 7 Dec 2026): the Ledgers page. The tree row says the ledger's number and lets a long name wrap; a Chart button opens ONE month-end chart (the shared CBDraw period + type pickers);
   a month's figure is the api's own band closing (a month with no line carries the one before; never added here); income and cost ledgers are read from their financial year's first day, so they start each year at nil;
   the year's first month is bkYearStart (ACC-468), never a month written here; the entries and the tree follow the chart's period through the page's ONE ledger period (BK.lgp).
   Run: node tests/ledger-chart.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const read = (file) => fs.readFileSync(__dirname + '/../public/app/' + file, 'utf8');
const chartSrc = fs.readFileSync(__dirname + '/../public/app/cap-books-lgchart.js', 'utf8'); /* public/app/cap-books-lgchart.js */
const reads = [];
const ctx = {
  Date, window: {}, BK: { lt: { sel: { code: '4010' } }, lk: {} }, bkYearStart: () => 4, bkToday: () => '2026-12-07', esc: String, tx: (v) => v, bkMountAttribute: () => '', bkQuiet() {},
  api: async (name, o) => { reads.push(o); return { currency: 'NZD', opening_minor: 0, months: [{ month: '2026-04', closing_minor: 100 }, { month: '2026-07', closing_minor: 400 }] }; }
};
vm.createContext(ctx);
vm.runInContext(chartSrc.replace(/^'use strict';/m, '').replace(/\bconst (LGCHART|LGCHART_KEY|lgc\w+) =/g, 'var $1 =') + '\nthis.LGCHART = LGCHART;', ctx);

assert.deepStrictEqual(Object.assign({}, ctx.lgcFigures({ opening_minor: 50, months: [{ month: '2026-05', closing_minor: 120 }] }, ['2026-04', '2026-05', '2026-06', '2026-07'], '2026-06')), { '2026-04': 50, '2026-05': 120, '2026-06': 120 }, 'a month with no band carries the one before (the opening first); a month after this one is not read');
assert.strictEqual(ctx.lgcFyOf('2027-02'), 2026, 'Feb 2027 is in the year that started Apr 2026 (the shop\'s own start month)');
assert.strictEqual(ctx.lgcFyFirstDay(2026), '2026-04-01', 'a year starts on the first day of the shop\'s month');
assert(!/Apr|April/.test(chartSrc.replace(/ACC-4\d\d|BKS028|ACC-468/g, '')), 'no month of its own in the chart module');

(async () => {
  const keys = ['2026-03', '2026-04', '2026-05'];
  const got = await ctx.lgcMonths('4010', keys, '2026-12-07');
  assert.strictEqual(reads.length, 2, 'one read per financial year the period touches');
  const from = reads.map((o) => o.query.from).sort();
  assert.deepStrictEqual(from, ['2025-04-01', '2026-04-01'], 'each read starts on its year\'s first day: an income ledger starts each year at nil');
  assert(reads.every((o) => o.query.limit === 1), 'the bands only: no lines are read for the chart');
  assert.strictEqual(got.values['2026-05'], 100, 'the figure is the band\'s own closing');
  assert.strictEqual(got.currency, 'NZD', 'the currency is the reply\'s');
  console.log('  ok  Ledgers chart: bands carried not summed, one read per year from its first day, year start from bkYearStart');
})().catch((e) => { console.error(e); process.exit(1); });

/* the tree and the head, read from source (the words they must carry) */
const books = read('cap-books.js'), start = read('accounts-start.js');
const numbered = (/function bkLtNumbered[\s\S]*?\n}/.exec(books) || [''])[0];
assert(/return code \+ ' ' \+ String\(item\.name/.test(numbered), 'a ledger row says its number, then its WHOLE name (the short form cuts it)');
assert((books.match(/short: bkLtNumbered\(code, item\)/g) || []).length === 2, 'both the control ledgers and the plain ones take the numbered line');
const nameRule = /'#bk_lt \.tn \.nm\{[^']*'/.exec(books) || [''];
assert(!/line-clamp/.test(nameRule[0]) && /overflow-wrap:anywhere/.test(nameRule[0]), 'a name wraps and is never cut');
assert(/bkLgChartButtonHTML\(\)/.test(books) && /bkLgChartMount\(\)/.test(books), 'the button and the mount are wired into the head and the open');
assert(/cap-books-lgchart\.js/.test(start), 'accounts-start.js loads the chart file (accounts.html needs no new tag)');
/* the ui minimums this module owes (readability trace): theme and the 390 / 1366 widths come from the shared CBDraw kit and the tokens, contrast (a11y, AA) from the same tokens: no colour of its own;
   a read that fails says it in words (could not be read, with the api's code); every word goes through the string layer, tx(). The walk (the Ledgers page, 1366 and 390, dark and cream) is the SIT re-walk of W6-16..18, not run on a laptop. */
assert(!/#[0-9a-fA-F]{3,6}\b/.test(chartSrc), 'no colour of its own: theme tokens only (dark and cream, contrast AA)');
assert(!/could not be read/.test(chartSrc) && /bkRefused\(failure/.test(chartSrc), 'a failed read is said by the one renderer (its words and the api code), never a second sentence here');
assert(/tx\('Chart'\)/.test(chartSrc) && /tx\('Last 13 months'\)/.test(chartSrc), 'the words go through the string layer tx()');
console.log('  ok  Ledgers: number then whole name in the tree, names wrap, Chart wired into the head');
