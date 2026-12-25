'use strict';
/* the month charts' value axis (public/app/chart-draw-axis.js) and the short axis amounts (public/app/ui-money.js shortText) */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');

const page = { CBDraw: {} }; /* in the app chart-draw.js makes CBDraw first */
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
assert.deepStrictEqual(seen, ['A$0', 'A$999.5', 'A$50K', 'A$1.25M', 'A$3.13B', '-A$1.2K', 'A$1M', '\u20b950K', '\u20b912.5L', '\u20b9313.22Cr', 'AED 50K', 'NZ$50K']);
assert.strictEqual(say(100000000000000, 'INR'), '\u20b91,00,000Cr', 'crores group in twos above the thousand');
assert.strictEqual(say(100000000000000, 'AUD'), 'A$1,000B');
assert.throws(() => short(100, ''), /currency/);
assert.deepStrictEqual(Array.from(labels([100000000, 100100000, 100200000], (minor, places) => short(minor, 'AUD', places))).map((text) => text.replace(/.*\$/, '')), ['1M', '1.001M', '1.002M'], 'neighbours never read alike');
const close = Array.from(labels([100000000, 100000020, 100000040], (minor, places) => short(minor, 'AUD', places)));
assert(close[0] !== close[1] && close[1] !== close[2], 'twenty cents apart at a million: ' + close.join(' '));
/* a steep line that runs through zero: no amount may sit on it, on the zero line or on another amount */
{
  const box = { left: 60, right: 760, top: 0, bottom: 230, zero: 150 };
  const marks = [200, 40, 148, 152, 90, 220].map((y, i) => ({ x: 120 + i * 116, y, text: 'A$58,338.17' }));
  const spots = page.CBDraw.axis.place(marks, box);
  spots.forEach((spot, i) => {
    assert(!(spot.top < box.zero + 1 && spot.bottom > box.zero - 1), 'amount ' + i + ' sits on the zero line');
    assert(spot.left >= box.left && spot.right <= box.right, 'amount ' + i + ' leaves the chart');
    for (let at = 1; at < marks.length; at++) {
      for (let x = Math.max(spot.left, marks[at - 1].x); x <= Math.min(spot.right, marks[at].x); x += 1) {
        const y = marks[at - 1].y + ((marks[at].y - marks[at - 1].y) * (x - marks[at - 1].x)) / (marks[at].x - marks[at - 1].x);
        assert(!(y > spot.top && y < spot.bottom), 'amount ' + i + ' sits on the line');
      }
    }
    spots.slice(i + 1).forEach((other, j) => assert(!(spot.left < other.right && other.left < spot.right && spot.top < other.bottom && other.top < spot.bottom), 'amounts ' + i + ' and ' + (i + 1 + j) + ' overlap'));
  });
}
/* a steady fall, months closer together than an amount is wide (Harbour, Jul to Dec): every amount reads as its own point's */
{
  const box = { left: 46, right: 760, top: 0, bottom: 208 };
  const marks = [33, 60, 86, 116, 144, 162].map((y, i) => ({ x: 76 + i * 60, y, text: 'A$58,338.17' }));
  const far = (mark, spot) => Math.hypot(Math.max(spot.left - mark.x, 0, mark.x - spot.right), Math.max(spot.top - mark.y, 0, mark.y - spot.bottom));
  page.CBDraw.axis.place(marks, Object.assign({ zero: null }, box)).forEach((spot, i) => marks.forEach((other, j) => assert(j === i || far(marks[i], spot) < far(other, spot), 'amount ' + i + ' reads as month ' + j)));
}
console.log('chart-axis-1225: ok');

/* guard: no month chart without the axis helper, and every screen that draws one names its book's currency (else the side amounts print in full) */
{
  const app = path.join(__dirname, '..', 'public', 'app');
  const views = fs.readFileSync(path.join(app, 'chart-draw-views.js'), 'utf8');
  assert(/options\.axis = CBDraw\.axis\.frame\(/.test(views) && (views.match(/CBDraw\.axis\.ground\(/g) || []).length === 2, 'the line and the columns are drawn on the axis (chart-draw-axis.js)');
  const callers = fs.readdirSync(app).filter((name) => name.endsWith('.js') && name !== 'chart-sample.js' &&/CBDraw\.series(Mount)?\(/.test(fs.readFileSync(path.join(app, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')) && !/^chart-draw-/.test(name));
  assert(callers.length >= 5, 'the month charts are found: ' + callers.join(' '));
  callers.forEach((name) => assert(/\bcurrency\b[,:]? ?/.test(fs.readFileSync(path.join(app, name), 'utf8')) && /(fmt: .*currency|currency: |\bcurrency,)/.test(fs.readFileSync(path.join(app, name), 'utf8')), name + ' draws a month chart and names no currency for its axis'));
}
/* six equal balances (web #1545's picture): a step above and below, and the amounts still stand at the side */
assert.strictEqual(at([6000000, 6000000, 6000000, 6000000, 6000000, 6000000]), '5000000 7000000 1000000');
{
  const made = page.CBDraw.axis.frame([6000000, 6000000, 6000000, 6000000, 6000000, 6000000], { currency: 'AUD', fmt: (minor) => String(minor) }, false);
  assert(made && made.ticks.length === 3 && made.gutter > 20, 'equal balances keep their side amounts');
}
