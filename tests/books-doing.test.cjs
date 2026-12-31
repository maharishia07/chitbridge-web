'use strict';
/**
 * books-doing.test.cjs - How we are doing (app/place-doing.js on the shared shape app/figure-page.js): four figures, one chart of the pressed one, who owes whom and the next return
 * (the form the owner accepted on 27 Dec). It says what the overview read answered and no more; what was not read is said in words, never 0.00. No browser, made-up figures.
 * String layer: every word of the page goes through tx / txf.
 */
const assert = require('assert');
const path = require('path');

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
const kept = {}, drawn = [];
Object.assign(global, {
  esc: (s) => String(s), tx: (s) => s, txf: fill, bkMoney: (minor) => 'M' + minor, shopDay: (day) => 'D' + day, bkDate: (day) => 'B' + day,
  localStorage: { getItem: (key) => (key in kept ? kept[key] : null), setItem: (key, value) => { kept[key] = value; } },
  cbStoreRead: (key, fallback) => (key in kept ? kept[key] : fallback),
  document: { getElementById: () => null },
  /* today's page's own readers, stood in for */
  ovSplitNote: () => '', ovHeldNote: (total) => (total && total.held_minor ? 'held M' + total.held_minor : ''), ovDeps: () => ({}),
  ovOwesEarlier: (tax) => !!tax.earlier, ovRefundMinor: () => null, ovOwedParts: () => 'earlier part due',
  MC: { monthPoints: (list) => list.map((month) => ({ key: month.from, label: month.from.slice(0, 7), value: month.sold_minor === undefined ? null : month.sold_minor, line: null, hatch: !!month.running })) },
  CBDraw: {
    bars: (points) => { drawn.push(points); return points.map((point) => '<rect data-testid="do-chart-bar-' + point.key + '" data-state="' + (point.hatch ? 'partial' : 'full') + '"/>').join(''); },
    series: (view, points) => 'LINE ' + points.length
  }
});
/* one name, one figure (FIN-250): the two REAL readers of "what is owed, paid ahead said apart", lifted from the page's own file */
const readers = require('fs').readFileSync(path.join(__dirname, '../public/app/cap-books-overview.js'), 'utf8').match(/function (ovStanding|ovAheadNote)\([^]*?\r?\n}/g);
assert.strictEqual(readers && readers.length, 2, 'ovStanding and ovAheadNote are in cap-books-overview.js');
global.ovMoney = (minor) => 'M' + minor;
Object.assign(global, new Function(readers.join('\n') + '\nreturn { ovStanding, ovAheadNote };')());
require(path.join(__dirname, '../public/app/figure-page.js'));
const page = require(path.join(__dirname, '../public/app/place-doing.js'));

const month = (from, to, income, expense, running) => ({ from, to, running: !!running, income_minor: income, expense_minor: expense, profit_minor: income === null ? null : income - expense });
const answer = (over) => Object.assign({
  currency: 'AUD', as_at: '2026-12-26', books_through: '2026-12-20', period: { word: 'ytd', from: '2026-07-01', to: '2026-12-26' },
  income: { minor: 100, prior_minor: null }, expenses: { minor: 30, prior_minor: null }, profit: { minor: 70, prior_minor: null }, sales: { minor: 110, prior: { minor: null } },
  to_collect: { minor: 60 }, to_pay: { minor: 40 }, bars: [{ from: '2026-12-01', to: '2026-12-26', sold_minor: 11, running: true }],
  profit_by_month: [month('2026-06-01', '2026-06-30', 1, 1), month('2026-07-01', '2026-07-31', 50, 10), month('2026-10-01', '2026-10-31', 20, 5), month('2026-11-01', '2026-11-30', 10, 5), month('2026-12-01', '2026-12-26', 20, 10, true)],
  cash: { opening_minor: 55, gst: { payable_minor: 0, due_date: '2027-01-21', short: 'BAS', period_label: 'Dec 2026' } }
}, over);
const show = (read, state) => { Object.assign(page.DOING, { answer: read, state: state || 'ready', ticked: null, measure: 'income', kind: 'columns' }); return page.doHtml(); };
const size = { width: 800, high: 200 };

/* ── string layer: every word the page asks for is in all four languages ── */
const source = require('fs').readFileSync(path.join(__dirname, '../public/app/place-doing.js'), 'utf8');
const words = (source.match(/\b(?:tx|txf)\('[^'\\]+'/g) || []).map((call) => call.slice(call.indexOf("'") + 1, -1))
  .concat(['Income', 'Expenses', 'Profit', 'Sales', 'This year to date', 'This quarter so far', 'This month so far', 'This week so far',
    'Open dot = this month so far', 'Hatched = this month so far', 'no sales posted in this period']);
for (const lang of ['hi', 'ta', 'ar', 'fr']) {
  const CBSTR = { [lang]: {} };
  new Function('CBSTR', 'renderApp', require('fs').readFileSync(path.join(__dirname, '../public/app/strings-' + lang + '.js'), 'utf8'))(CBSTR, () => {});
  assert.deepStrictEqual(words.filter((word) => !Object.prototype.hasOwnProperty.call(CBSTR[lang], word)), [], lang + ' lacks words of How we are doing');
}

/* ── the figures ── */
let html = show(answer());
/* how far the books reach stands beside the period box, so a time with nothing entered does not read as a bad one; no day from the server, nothing said */
assert.ok(html.includes('data-testid="do-through">Books in to B2026-12-20</small>') && html.indexOf('data-testid="do-through"') < html.indexOf('cb-figure-item'), 'how far the books reach is said above the figures: ' + html);
assert.ok(!show(answer({ books_through: undefined })).includes('do-through') && !show(answer({ books_through: null })).includes('do-through') && !show(answer({ books_through: '' })).includes('Books in to'), 'no day sent: nothing said');
html = show(answer());
assert.ok(/cb-figure-item-income"[^>]*aria-pressed="true"/.test(html) && /cb-figure-item-expense"[^>]*aria-pressed="false"/.test(html) && /cb-figure-item-profit/.test(html), 'three figures are choices, Income chosen at first');
assert.ok(/<a class="cb-figure-item" data-testid="cb-figure-item-cash" href="#bank">/.test(html) && html.includes('on D2026-12-26'), 'Cash and bank opens the Bank page, with its day');
assert.ok(!/do-risk|#risk|What can go wrong|Recent average|Compare with/.test(html), 'no line to Risk & Compliance and no compare box');
assert.ok(!/last year:/.test(html) && !/data-testid="do-last"/.test(html), 'no last year in the books: no tick and no line about it');
page.doLast(true);
assert.ok(!/last year:/.test(page.doHtml()) && kept['cb.doing.lastYear'] === '1', 'a tick kept from before says nothing where there is nothing to compare');
delete kept['cb.doing.lastYear'];
html = show(answer({ profit: { minor: 70, prior_minor: 66 } }));
assert.ok(/data-testid="do-last" checked/.test(html) && html.includes('last year: M66'), 'a last year in the books: ticked, and said under the figure');
assert.ok(!show(answer({ income: { minor: 100, prior_minor: 0, change_why: 'the books began inside' } })).includes('data-testid="do-last"'), 'a zero from books that had not begun is no last year');
assert.ok(!show(answer({ income: { minor: 100, prior_minor: 0 } })).includes('data-testid="do-last"'), 'a last year of nil is nothing to compare');

/* ── who owes whom and the next return ── */
html = show(answer({ to_pay: { minor: 40, held_minor: 7 } }));
assert.ok(/do-owed"[^]*?Customers owe you[^]*?M60/.test(html) && /do-owe"[^]*?You owe suppliers[^]*?M40[^]*?held M7/.test(html), 'the two sides, the books\' own totals');
assert.ok(/do-tax"[^]*?BAS for Dec 2026[^]*?M0[^]*?due D2027-01-21/.test(html), 'the return by its own name, its amount and day');
assert.ok(!/do-tax/.test(show(answer({ cash: { opening_minor: 55 } }))), 'no return sent: no box');

/* hand case: a customer owes 1,000.00, another paid 100.00 ahead. "Customers owe you" is 1,000.00, as the Dues page says it, and the 100.00 stands apart; never the 900.00 net under that name */
html = show(answer({ to_collect: { minor: 90000, owed_minor: 100000, paid_ahead_minor: 10000 }, to_pay: { minor: 40, owed_minor: 40, paid_ahead_minor: 0 } }));
assert.ok(/do-owed"[^]*?Customers owe you[^]*?M100000[^]*?Paid ahead by a customer: M10000, not taken off here\./.test(html) && !html.includes('M90000'), 'Customers owe you is what they owe, paid ahead apart: ' + html);
assert.ok(!html.includes('Paid ahead to a supplier'), 'nothing paid ahead, nothing said');

/* ── the chart ── */
let chart = page.doChartHtml(answer(), size);
assert.deepStrictEqual(drawn[drawn.length - 1].map((point) => point.key.slice(5, 7)), ['07', '10', '11', '12'], 'the year to date: its own months only');
for (const measure of ['income', 'expense', 'profit']) {
  page.DOING.measure = measure;
  chart = page.doChartHtml(answer(), size);
  assert.ok(/bar-2026-12-01" data-state="partial"/.test(chart), measure + ': the month so far is hatched (Profit drew December solid under a key that said hatched)');
}
page.DOING.measure = 'income';
chart = page.doChartHtml(answer({ period: { word: 'mtd', from: '2026-12-01', to: '2026-12-26' } }), size);
assert.ok(/opacity="0.3" data-testid="do-chart-bar-2026-10-01"/.test(chart) && !/opacity="0.3" data-testid="do-chart-bar-2026-12-01"/.test(chart), 'a month: the last three, those before it pale');
page.DOING.kind = 'table';
chart = page.doChartHtml(answer(), size);
assert.ok(/<table data-testid="do-table">/.test(chart) && chart.includes('M50') && chart.includes('2026-12 so far'), 'Table: the exact amounts by month');
page.DOING.kind = 'line';
assert.strictEqual(page.doChartHtml(answer(), size), 'LINE 4');
page.DOING.kind = 'columns';
page.DOING.measure = 'expense';
const old = answer({ profit_by_month: [{ from: '2026-12-01', to: '2026-12-26', running: true, income_minor: 1, profit_minor: 1 }] });
assert.ok(page.doChartHtml(old, size).includes('Expenses by month is not given yet.'), 'a server that sends no cost by month: said, never worked out here');

/* ── the states ── */
assert.ok(show(null, 'loading').includes('Reading the books…'));
assert.ok(show(answer({ books_through: null })).includes('No entries yet.') && !/cb-figure-item/.test(show(answer({ books_through: null }))), 'no entries: a sentence, no figures');
html = show(answer({ income: undefined, expenses: undefined, profit: undefined, cash: null, cost_hidden: true, to_pay: { minor: null, why: 'cost hidden' } }));
assert.ok(/cb-figure-item-sales/.test(html) && html.includes('not shown for your access') && !/cb-figure-item-profit|cb-figure-item-cash|Open Profit and loss/.test(html), 'a seat without costs: Sales alone, with a word why');
html = show(answer({ cost_hidden: true, sales: { minor: null, why: 'no sales posted in this period' } }));
assert.ok(html.includes('no sales posted in this period') && !html.includes('could not be read'), 'no sales in the period: the server\'s reason, not a failed read');
html = show(answer({ income: { minor: 100, prior_minor: 66, change_why: 'the books began inside' } }));
assert.ok(html.includes('last year: M66 (part period)'), 'a last year the books held only part of says so');
html = show(answer({ cost_hidden: true, sales: { minor: 100, prior: { minor: 66, partial: true } } }));
assert.ok(html.includes('last year: M66 (part period)'), 'the same from the sales figure\'s own mark');
assert.ok(show(answer({ expenses: undefined })).includes('could not be read'), 'a part not read is said, never 0.00');

/* ── one read ── */
const inner = { innerHTML: '', clientWidth: 700, clientHeight: 300 };
const boxes = { do_main: { innerHTML: '', querySelector: (selector) => (selector === '[data-testid="do-chart"]' && boxes.do_main.innerHTML.includes('data-testid="do-chart"') ? inner : null) } };
const asked = [];
Object.assign(global, {
  document: { getElementById: (id) => boxes[id] || null }, OVERVIEW: {}, scrErr: () => 'ERR',
  api: (name) => { asked.push(name); return Promise.resolve(answer()); }
});
const settle = () => new Promise((done) => setImmediate(done));
(async () => {
  page.doView({ innerHTML: '' });
  await settle();
  assert.ok(/cb-figure-item-income/.test(boxes.do_main.innerHTML) && /<h1>How we are doing</.test(boxes.do_main.innerHTML) && /do-chart-bar/.test(inner.innerHTML), 'the page stands from its one read, the chart drawn into its card');
  assert.deepStrictEqual(asked, ['booksOverview']);
  assert.strictEqual(typeof global.OVERVIEW.redraw, 'function', 'the page leaves its painter for the resize redraw');
  global.api = () => Promise.reject(new Error('down'));
  page.doView({ innerHTML: '' });
  await settle();
  assert.ok(/data-testid="do-error">ERR/.test(boxes.do_main.innerHTML) && !/cb-figure-item/.test(boxes.do_main.innerHTML), 'could not read: the page says so and draws no figure');
  console.log('books-doing: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
