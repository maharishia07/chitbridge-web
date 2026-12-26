/* tests/acc-499-chart-dropdown-1214.cases.cjs — ACC-499 (14 Dec 2026): the Chart dropdown reaches "This week by weekday" and "Cash next 30 days"; a flat cash forecast says so in one sentence.
 * HAND-COMPUTED  the finding's shop (5 months of trading, nothing falling due in 30 days): cash 8,664,800 minor (A$86,648.00) on all 30 days, so start = end = lowest = A$86,648.00;
 *   the cash picture is the sentence "Nothing is expected in or out in the next 30 days, so your cash stays at A$86,648.00." and draws no line;
 *   a forecast that moves (8,664,800 then 8,500,000) draws the cash line with the dropdown: Line (its own drawing) · Columns · Bars · Table, never "Columns with last year" (cash has no last year);
 *   a week by weekday draws the bars with the dropdown: Columns with last year (the bars) · Line · Columns · Bars · Table.
 * OWNS the stored proof of ACC-499's chart half.   CARD 14-accounting/how-we-are-doing */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-overview.js'), 'utf8').split('\r\n').join('\n');
const pick = (name) => { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, name); return src.slice(at, src.indexOf('\n}\n', at) + 2); };
const from = src.indexOf('const OV_VIEWS'), to = src.indexOf('function ovHas');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const drawn = [];
const ctx = {
  OVERVIEW: {}, /* the page's own state: no size set = the page of today, its menu unchanged */
  esc, tx: (s) => s,txf: (s, v) => s.replace('{amount}', v.amount), ovMoney: (m) => 'A$' + m, ovWidth: () => 600, ovHigh: () => 200, ovDeps: () => ({}),
  CBDraw: { remembered: (k, base) => base, remember() {}, series: (view) => '<svg data-view="' + view + '"/>', cashLine: () => '<svg data-view="cashline"/>' },
  MC: { cashWords: () => 'Lowest A$86,648.00 on 14 Dec', cashNote: () => 'note', cashPoints: (cash) => cash.out },
  ovCard: (tid, code, title, svg) => { drawn.push([tid, svg]); return svg ? '<section data-tid="' + tid + '">' + svg + '</section>' : ''; }
};
vm.createContext(ctx);
vm.runInContext(src.slice(from, to).replace(/^const /gm, 'var ') + pick('ovCashCard') + 'this.api = { ovChartSwitch, ovCashCard };', ctx);
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
const flat = (balances) => ({ series: balances.map((b, i) => ({ date: '2026-12-' + String(15 + i).padStart(2, '0'), balance_minor: b })), lowest: { date: '2026-12-15', balance_minor: Math.min.apply(null, balances) }, out: null });
const cashOf = (balances) => { const cash = flat(balances); cash.out = { points: cash.series.map((d) => ({ label: d.date, value: d.balance_minor })), startWords: 'A$' + (balances[0] / 100).toFixed(2), endWords: '', lowestAt: 0, lowestWords: '', table: { head: [], rows: [] } }; return cash; };
ok('weekday: the bars carry the Chart dropdown with last year first', () => {
  const html = ctx.api.ovChartSwitch('ov-weekday', [{ label: 'Mon', value: 1 }], '<svg data-view="bars"/>', 'Sales by weekday this week');
  assert.ok(/data-ov-chart="ov-weekday"/.test(html) && /data-testid="ov-chart-type"/.test(html));
  assert.deepStrictEqual((html.match(/<option value="(\w+)"/g) || []).map((x) => x.slice(15, -1)), ['withlast', 'line', 'columns', 'bars', 'table']);
  assert.ok(/<svg data-view="bars"\/>/.test(html), 'the card\'s own bars are the first view');
});
ok('How we are doing with no last year: the first view is Columns, said once', () => {
  ctx.OVERVIEW.size = { width: 800, high: 400 };
  const html = ctx.api.ovChartSwitch('ov-sales', [{ label: 'Sep', value: 1 }], '<svg data-view="bars"/>', 'Sales by month');
  assert.deepStrictEqual((html.match(/<option value="(\w+)"/g) || []).map((x) => x.slice(15, -1)), ['withlast', 'line', 'bars', 'table']);
  assert.ok(/>Columns</.test(html) && !/with last year/.test(html));
  assert.ok(/Columns with last year/.test(ctx.api.ovChartSwitch('ov-sales', [{ label: 'Sep', value: 1, line: 2 }], '<svg data-view="bars"/>', 'Sales by month')), 'with a past figure it says so');
  delete ctx.OVERVIEW.size;
});
ok('cash: a forecast that moves has the dropdown: Line · Columns · Bars · Table, no "with last year"', () => {
  const html = ctx.api.ovCashCard({ cash: cashOf([8664800, 8500000]) , as_at: '2026-12-14' });
  assert.ok(/data-ov-chart="ov-cash"/.test(html) && /data-view="cashline"/.test(html), 'its own line is the first view');
  assert.deepStrictEqual((html.match(/<option value="(\w+)"/g) || []).map((x) => x.slice(15, -1)), ['line', 'columns', 'bars', 'table']);
  assert.ok(!/withlast|Columns with last year/.test(html));
});
ok('cash: the same figure on every day says so in one sentence and draws no line', () => {
  drawn.length = 0;
  const html = ctx.api.ovCashCard({ cash: cashOf(new Array(30).fill(8664800)), as_at: '2026-12-14' });
  assert.ok(/data-testid="ov-cash-flat"/.test(html), 'the sentence');
  assert.ok(/Nothing is expected in or out in the next 30 days, so your cash stays at A\$86648\.00\./.test(html), 'whole, with the figure');
  assert.ok(!/data-view="cashline"|ov-chart-type/.test(html), 'no line that looks like a placeholder, no dropdown over nothing');
});
ok('source: weekday and cash go through the one switch; the old one-view cash call is gone', () => {
  assert.ok(/ovChartSwitch\('ov-weekday'/.test(src) && /ovChartSwitch\('ov-cash'/.test(src));
  assert.ok(!/var svg = CBDraw\.cashLine/.test(src));
});
console.log('acc-499-chart-dropdown-1214: ' + pass + ' passed');
