'use strict';
// @type: unit
/**
 * chart-lines-1227.test.cjs — The owner, 27 Dec:"draw x and y line and with amount": every chart of the shared drawing has its side line, its bottom line, light lines across and the currency once on top.
 * OWNS      the proof for line, columns, money bars, the cash line, the control chart and the sideways bars (side line only, no second scale)
 * CALLED BY ci.yml (the unit checks)
 * CARD      26-reporting-mis-and-bi/charts
 */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');

global.CBMoney = require('../public/engine/money.js');
require('../public/engine/locale.js');
const page = { console, esc: (text) => String(text), CBUiMoney: require('../public/app/ui-money.js'), CBLocale }; /* CBLocale: the full amounts are written by the currency's own writer */
page.window = page;
vm.createContext(page);
['engine/chart-draw.js', 'engine/chart-draw-rows.js', 'app/chart-draw-views.js', 'app/chart-draw-axis.js', 'app/chart-draw-inside.js'].forEach((file) => vm.runInContext(read(file), page));
const draw = page.CBDraw;
const count = (svg, kind) => svg.split('data-axis="' + kind + '"').length - 1;
const sides = (svg) => Array.from(svg.matchAll(/data-axis="amount"[^>]*>([^<]*)</g), (found) => found[1]);
const unit = (svg) => (/data-axis="unit"[^>]*>([^<]*)</.exec(svg) || [])[1];
const money = (minor) => 'A$' + (minor / 100).toFixed(2);
const points = (values) => values.map((value, at) => ({ key: '2026-0' + (at + 1), label: 'M' + (at + 1), value, title: 'M' + (at + 1) }));
const options = { fmt: money, currency: 'AUD', tid: 't' };

/* a line far above nil: the bottom line is drawn although nil is not on the chart */
const high = draw.series('line', points([5830000, 5620000, 6110000]), options);
assert.strictEqual(count(high, 'side'), 1);
assert.strictEqual(count(high, 'base'), 1, 'a bottom line also when nil is not in range');
assert.strictEqual(count(high, 'zero'), 0);
assert.strictEqual(unit(high), 'A$', 'the currency once on top');
assert.ok(sides(high).length >= 2 && sides(high).every((text) => /^\d/.test(text)), 'the side amounts carry no currency: ' + sides(high).join(' '));

/* amounts in full where they fit, short only where they do not */
const scaleOf = (top, currency) => draw.axis.frame([0, top], { currency, fmt: money }, true).texts.join(' ');
assert.strictEqual(scaleOf(245000000, 'AUD'), '0 500,000 1,000,000 1,500,000 2,000,000 2,500,000');
assert.ok(/ 10B$/.test(scaleOf(999900000000, 'AUD')), 'too long for the side: written short');

/* columns stand on nil: the nil line is the bottom line, never drawn twice */
const columns = draw.series('columns', points([10000, 30000]), options);
assert.strictEqual(count(columns, 'side') + ' ' + count(columns, 'base') + ' ' + count(columns, 'zero'), '1 0 1');
assert.ok(count(columns, 'step') >= 2, 'light lines across');
const bars = draw.bars(points([10000, 30000]), { currency: 'AUD' });
assert.strictEqual(count(bars, 'side') + ' ' + unit(bars), '1 A$');
assert.strictEqual(count(draw.cashLine([{ label: 'a', value: 5830000 }, { label: 'b', value: 6110000 }], { currency: 'AUD' }), 'side'), 1);

/* the sentence for a scale off nil comes from the axis itself */
assert.strictEqual(draw.axis.note({ low: 5000000, high: 7000000 }), 'The scale does not start at nil.');
assert.strictEqual(draw.axis.note({ low: 0, high: 7000000 }), '');
assert.ok(draw.cashLine([{ label: 'a', value: 5830000 }, { label: 'b', value: 6110000 }], { currency: 'AUD' }).includes('The scale does not start at nil.'));

/* a caller's own writer is left as it writes */
assert.deepStrictEqual(Array.from(draw.axis.frame([400000], { fmt: (minor) => 's' + minor }, true).texts).slice(0, 1), ['s0']);

/* sideways bars: the upright line where the names end, no second scale */
const sideways = draw.series('bars', points([10000, 30000]), options);
assert.strictEqual(count(sideways, 'side') + ' ' + count(sideways, 'amount'), '1 0');
const ranked = draw.hbars([{ label: 'Sales', value: 10000, words: 'A$100.00' }], {});
assert.strictEqual(count(ranked, 'side') + ' ' + count(ranked, 'amount'), '1 0');
assert.strictEqual(count(draw.compare([{ label: 'Jul', now: 10000, before: 5000 }], {}), 'side'), 1);

/* the payments window: the same scale at its side, its usual line keeping its words */
const holder = { console, esc: String, escJs: String, tx: (word) => word, txf: (word, values) => word.replace(/\{(\w+)\}/g, (all, key) => values[key]), CBLocale, window: null, document: { addEventListener: () => {} } };
holder.window = holder;
vm.createContext(holder);
['engine/chart-draw.js', 'app/chart-draw-axis.js', 'app/chart-draw-control.js'].forEach((file) => vm.runInContext(read(file), holder));
const control = holder.CBDraw.control([{ day: '2026-12-01', minor: 100000, shown: true }, { day: '2026-12-09', minor: 900000, shown: true }], { id: 'c', format: money, codes: {} });
assert.strictEqual(count(control, 'side') + ' ' + count(control, 'base') + ' ' + unit(control), '1 1 A$');
assert.ok(sides(control).length >= 2, 'round amounts at the side of the payments chart');
assert.ok(control.includes('usual A$'), 'the usual line keeps its words');
console.log('ok  every chart has its side and bottom lines, the currency once on top');
