/**
 * chart-columns-1226.test.cjs — the shared chart drawing at one, two and twelve months (daylink-1225's two points), run outside the browser.
 * HAND FIGURES  a column is at most 56 px wide and centred on its month; 100,000 minor units of AUD are written 1,000, never 1K; 1,234,500 (12,345.00) stays short.
 * CALLED BY ci.yml (the unit checks).
 */
// UNIT      26/Charts
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const ctx = { console, Intl, Date, esc: (s) => String(s == null ? '' : s) };
ctx.window = ctx;
ctx.CBUiMoney = {
  minorToMajor: (minor) => minor / 100,
  groupedText: (minor) => (minor / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))(?=.*\.)/g, ','),
  shortText: (minor) => 'A$' + Math.round(minor / 100000) + 'K'
};
vm.createContext(ctx);
for (const file of ['engine/chart-draw.js', 'app/chart-draw-axis.js', 'app/chart-draw-views.js']) vm.runInContext(read(file), ctx);
const draw = ctx.CBDraw;
const points = (count, value) => Array.from({ length: count }, (_, i) => ({ key: 'm' + i, label: 'M' + i, value }));
const bars = (svg) => [...svg.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"[^>]*data-testid="t-bar-/g)].map((m) => [+m[1], +m[2]]);
const amounts = (svg) => [...svg.matchAll(/data-testid="t-value"[^>]*>([^<]*)</g)].map((m) => m[1]);

for (const count of [1, 2, 12]) {
  const svg = draw.bars(points(count, 100000), { width: 600, height: 160, tid: 't', currency: 'AUD', amounts: true });
  const drawn = bars(svg);
  assert.strictEqual(drawn.length, count, count + ' columns');
  assert.ok(drawn.every(([, width]) => width <= 56), count + ': ' + drawn.map((b) => b[1]).join(','));
  if (count > 1) {
    const step = (drawn[count - 1][0] - drawn[0][0]) / (count - 1); /* over the whole row: one pair's rounding would add up */
    assert.ok(drawn.every(([x, width], i) => Math.abs(x + width / 2 - (drawn[0][0] + drawn[0][1] / 2 + i * step)) < 0.2), 'one column a month, evenly centred');
  }
  assert.ok(amounts(svg).length === count && amounts(svg).every((text) => text === '1,000'), count + ': ' + amounts(svg).join(' '));
}
ok('engine columns at 1, 2 and 12 months: at most 56 px, centred, 1,000 written whole');

assert.ok(amounts(draw.bars(points(2, 1234500), { width: 600, height: 160, tid: 't', currency: 'AUD', amounts: true })).every((text) => /K$/.test(text)));
assert.ok(amounts(draw.bars(points(12, 999999), { width: 300, height: 160, tid: 't', currency: 'AUD', amounts: true })).every((text) => /K$/.test(text)));
ok('10,000 and over, and a whole amount wider than its month, are written short');

for (const count of [1, 2, 12]) {
  const html = draw.series('columns', points(count, 100000), { tid: 't', width: 600, fmt: (minor) => 'A$' + (minor / 100).toFixed(2), aria: 'x' });
  const widths = [...html.matchAll(/<rect x="[\d.]+" y="[\d.]+" width="([\d.]+)" height="[\d.]+" rx="2"/g)].map((m) => +m[1]);
  assert.strictEqual(widths.length, count, count + ' columns drawn');
  assert.ok(widths.every((width) => width <= 56), count + ': ' + widths.join(','));
}
ok('the chosen Columns form at 1, 2 and 12 months: at most 56 px');
console.log(ran + ' checks passed');
