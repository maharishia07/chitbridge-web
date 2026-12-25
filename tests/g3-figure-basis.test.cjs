'use strict';
/* G3 (Task-17 re-score, 4 Dec 2026): one head, one clock, one sign, one as-at day per figure. Fails on the parent.
   NW-16: Trend says its sales are tax in (headline + column), the way the overview does, both from the ONE basis word (MC.basisWords);
          the overview cash card names the card takings waiting to settle that the forecast leaves out (the server's in_transit rows).
   INT-03: the overview cash note names the day it is read at (the server's as_at).
   Both directions: a read with no as_at, no in_transit, or a zero group says nothing extra; the P&L income stays "tax out".
   Run: node tests/g3-figure-basis.test.cjs */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let n = 0; const ok = (m) => { n++; console.log('  ok  ' + m); };
const ctx = { console, window: { addEventListener() {} }, document: { getElementById: () => null }, localStorage: { getItem: () => null, setItem() {} }, location: { hash: '#/reports/trend/month' }, EP: { tillTrend: {} } };
ctx.tx = (s) => s; ctx.txn = (a) => a; ctx.esc = (s) => String(s); ctx.bkMoney = (m) => 'A$' + (m / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',');
ctx.CBLocale = { date: (ms) => new Date(ms).toISOString().slice(0, 10), number: (v) => String(v) };
ctx.CBDraw = { bars: () => '<svg></svg>', cashLine: () => '<svg></svg>' };
ctx.bkSoldLabel = () => 'Sold this year so far'; ctx.bkPeriodFrom = (from) => from; ctx.bkChangePct = (v) => v + '%'; ctx.bkSharePct = ctx.bkChangePct;
ctx.api = async () => ({}); ctx.fmViews = () => ''; ctx.CBList = {};
vm.createContext(ctx);
vm.runInContext(require('./said-kit.cjs').SAID, ctx);
vm.runInContext(read('public/app/mis-charts.js'), ctx);
ctx.MC = ctx.MC || ctx.window.MC;
const MC = ctx.MC, deps = { tx: ctx.tx, money: (m) => ctx.bkMoney(m), date: ctx.CBLocale.date, cur: 'AUD' };

/* the helpers */
assert.strictEqual(MC.basisWords('sold', deps), 'tax in'); assert.strictEqual(MC.basisWords('income', deps), 'tax out'); assert.strictEqual(MC.basisWords('nothing', deps), '');
assert.strictEqual(MC.withBasis('Sales', 'sold', deps), 'Sales, tax in'); assert.strictEqual(MC.withBasis('Income', 'income', deps), 'Income, tax out'); assert.strictEqual(MC.withBasis('Profit', 'profit', deps), 'Profit');
ok('basisWords / withBasis: SOLD is tax in, income is tax out, a figure with no basis is its label alone');
assert.strictEqual(MC.asAtWords('2026-10-31', deps), 'as at 2026-10-31'); assert.strictEqual(MC.asAtWords(null, deps), '');
ok('asAtWords: the day when the server sent one, nothing when it did not');
const cash = { lowest: { balance_minor: 100000, date: '2026-12-02' }, in_transit: [{ role: 'card', name: 'Card takings', balance_minor: 312300 }, { role: 'upi', name: 'UPI', balance_minor: 0 }] };
assert.strictEqual(MC.transitWords(cash, deps), 'Card takings to come A$3,123.00 · not in the forecast');
assert.strictEqual(MC.transitWords({ in_transit: [{ role: 'upi', name: 'UPI', balance_minor: 0 }] }, deps), ''); assert.strictEqual(MC.transitWords({}, deps), ''); assert.strictEqual(MC.transitWords(null, deps), '');
ok('transitWords: a group holding money is said apart and "not in the forecast"; a zero group or none says nothing');
const note = MC.cashNote(cash, '2026-12-04', deps);
assert(/as at 2026-12-04/.test(note) && /Card takings to come A\$3,123\.00/.test(note) && note.startsWith('Lowest'), note);
assert.strictEqual(MC.cashNote({ lowest: cash.lowest }, null, deps), 'Lowest A$1,000.00 on 2026-12-02');
ok('cashNote: lowest-day words, the day read at and the money on the way; with neither it is the lowest-day words alone');

/* the sales table head says tax in (overview months + Trend table share it) */
assert.strictEqual(MC.salesTable([], 'month', deps).head[1], 'Sales, tax in');
ok('salesTable head names its basis');

/* NW-16: Trend headline and Sales column */
vm.runInContext(read('public/app/cap-mis-trend.js') + '\nthis.t = { TR, trHeadline, trCols };', ctx);
const { TR, trHeadline, trCols } = ctx.t;
TR.state = 'ready'; TR.period = 'month';
TR.answer = { currency: 'AUD', slots: [{ key: '2026-11', gross_minor: 559700, last_year: { gross_minor: null }, change_pct: null, coverage: {} }] };
const head = trHeadline();
assert(/A\$5,597\.00 tax in/.test(head), 'Trend headline says tax in beside the figure: ' + head);
assert(!/tax out/.test(head));
assert.strictEqual(trCols().filter((c) => c.key === 'sales')[0].label, 'Sales, tax in');
ok('Trend: "A$5,597.00 tax in" in the headline and a "Sales, tax in" column (the P&L income stays tax out)');

/* the overview: sales tile note and income tile label come from the same helper; the cash card says its day and the money on the way */
ctx.CBTaxReg = { showsTaxWords: (state) => state !== false, read: async () => null }; /* G1: the overview asks the one registration reader; unknown shows the tax words */
vm.runInContext(read('public/app/cap-books-overview.js') + '\nthis.o = { OVERVIEW, ovTiles, ovCashCard };', ctx);
const { OVERVIEW, ovTiles, ovCashCard } = ctx.o;
const answer = { currency: 'AUD', as_at: '2026-12-04', period: { word: 'ytd', from: '2026-07-01', to: '2026-12-04' }, sales: { minor: 559700 }, income: { minor: 508819 }, cash: { words: 'x', lowest: cash.lowest, in_transit: cash.in_transit, series: [] } };
OVERVIEW.answer = answer;
const tiles = ovTiles(answer);
assert(/tax in/.test(tiles) && /Income, tax out/.test(tiles), tiles.slice(0, 400));
assert(/Cash ahead, 30 days/.test(tiles) && /Card takings to come A\$3,123\.00 · not in the forecast/.test(tiles) && /as at 2026-12-04/.test(tiles), 'the wide cash tile says its day and the money on the way: ' + tiles);
ok('overview: sales tax in, income tax out, and the cash tile names the day and the card takings waiting');
const bare = ovTiles(Object.assign({}, answer, { as_at: undefined, cash: { words: 'x', lowest: cash.lowest, series: [] } }));
assert(!/as at|not in the forecast/.test(bare), bare);
ok('overview: no as_at and no in_transit say nothing extra');
console.log(n + ' checks passed');
