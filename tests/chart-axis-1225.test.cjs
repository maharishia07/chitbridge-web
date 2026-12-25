'use strict';
/* the month charts' value axis (public/app/chart-draw-axis.js) and the short axis amounts (public/app/ui-money.js shortText) */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');

const page = {};
vm.runInNewContext(read('app/chart-draw-axis.js'), page);
const { scale, labels } = page.CBDraw.axis;
const at = (values, fromZero) => { const made = scale(values, fromZero); return [made.low, made.high, made.step].join(' '); };
const inside = (values) => { const made = scale(values); return values.every((value) => value > made.low || made.low === 0) && values.every((value) => value <= made.high); };

/* minor units */
assert.strictEqual(at([5833817, 5684117, 5535549, 5368090, 5212332, 5121163]), '5000000 6000000 200000', 'Harbour: 50k to 60k, a line every 2k');
assert.strictEqual(at([210000000, 300000000]), '200000000 300000000 20000000', '2.1 to 3 million starts at 2 million');
assert.strictEqual(at([90000, 120000]), '80000 120000 10000', 'a lowest value on a step goes one step lower');
assert.strictEqual(at([0, 0, 0]), '-100 100 100', '0.00 everywhere: a step above and below');
assert.strictEqual(at([-20000, 90000]), '-50000 100000 50000', '-200 to 900: zero inside the chart');
assert(scale([-20000, 90000]).ticks.includes(0), 'zero is a line of its own');
assert.strictEqual(at([1, 5]), '0 5 1', 'one cent to five cents');
assert.strictEqual(at([99999999999]), '80000000000 110000000000 10000000000', '999,999,999.99, one month only');
assert.strictEqual(at([5121163]), '4000000 7000000 1000000', 'one month only');
assert.strictEqual(at([5833817, 5121163], true), '0 6000000 2000000', 'columns and bars start from zero');
assert.strictEqual(at([-151073, -241596], true), '-250000 0 50000', 'losses: down from zero');
assert.strictEqual(scale([null, null]), null);
for (let spread = 1; spread < 1e9; spread = spread * 3 + 1) {
  const made = scale([1e9, 1e9 + spread]);
  assert(made.ticks.length >= 3 && made.ticks.length <= 8 && inside([1e9, 1e9 + spread]), 'spread ' + spread + ': ' + made.ticks.length + ' lines');
}

global.window = global;
global.CBMoney = require('../public/engine/money.js');
require('../public/engine/locale.js'); /* sets the global CBLocale itself */
const short = require('../public/app/ui-money.js').shortText;
const say = (minor, code) => short(minor, code).replace(/\s/g, ' ');
const seen = [[0, 'AUD'], [99950, 'AUD'], [5000000, 'AUD'], [125000000, 'AUD'], [313215910850, 'AUD'], [-120000, 'AUD'], [99999999, 'AUD'], [5000000, 'INR'], [125000000, 'INR'], [313215910850, 'INR'], [5000000, 'AED'], [5000000, 'NZD']].map(([minor, code]) => say(minor, code));
console.log(seen.join(' | '));
const bare = seen.map((text) => text.replace(/[0-9].*/, ''));
assert.deepStrictEqual(seen.map((text, i) => text.slice(bare[i].length)), ['0', '999.5', '50K', '1.25M', '3.13B', '1.2K', '1M', '50K', '12.5L', '313.22Cr', '50K', '50K']);
assert(seen[5].startsWith('-') && !seen[0].startsWith('-'), 'a minus only where the amount is below zero');
assert.throws(() => short(100, ''), /currency/);
assert.deepStrictEqual(Array.from(labels([100000000, 100100000, 100200000], (minor, places) => short(minor, 'AUD', places))).map((text) => text.replace(/.*\$/, '')), ['1M', '1.001M', '1.002M'], 'neighbours never read alike');
console.log('chart-axis-1225: ok');
