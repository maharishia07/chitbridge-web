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

/* the side of an amount follows the line (the owner, 26 Dec): falling = right above the point, rising = left above; an amount at every point; a soft area under the line */
{
  const box = { left: 0, right: 760, top: 0, bottom: 230, zero: null };
  const run = (heights) => { const marks = heights.map((y, i) => ({ x: 120 + i * 150, y, text: 'A$58,338.17' })); return page.CBDraw.axis.place(marks, box).map((spot, i) => [Math.sign(spot.x - marks[i].x), spot.bottom < marks[i].y]); };
  assert.deepStrictEqual(run([40, 80, 120, 160]), [[1, true], [1, true], [1, true], [1, true]], 'a falling line: right above each point');
  assert.deepStrictEqual(run([160, 120, 80, 40]), [[-1, true], [-1, true], [-1, true], [-1, true]], 'a rising line: left above each point');
  const drawn = { console, esc: (text) => String(text), CBUiMoney: require('../public/app/ui-money.js') };
  drawn.window = drawn;
  vm.createContext(drawn);
  ['engine/chart-draw.js', 'app/chart-draw-views.js', 'app/chart-draw-axis.js'].forEach((file) => vm.runInContext(read(file), drawn));
  const points = [500, 400, 300, 200, 100, 90].map((value, i) => ({ key: 'm' + i, label: 'M' + i, value: value * 10000, title: 'M' + i }));
  const svg = drawn.CBDraw.series('line', points, { tid: 't', currency: 'AUD', valueLabels: 'ends', shownKeys: { m0: true }, fmt: (minor) => 'a' + minor });
  assert.strictEqual(svg.split('data-testid="t-value"').length - 1, 6, 'an amount at every point of the line');
  assert(svg.includes('data-testid="t-area"'), 'a soft area under the line');
  /* at a point the amount has no currency sign (the headline and the side say it); no amount is ever turned, however crowded */
  const crowded = Array.from({ length: 12 }, (_, i) => ({ key: 'c' + i, label: 'C' + i, value: [5000000, 5100000][i % 2], title: 'C' + i }));
  const tight = drawn.CBDraw.series('line', crowded, { tid: 't', currency: 'AUD', fitWidth: 360, fmt: (minor) => 'A$' + (minor / 100).toFixed(2) });
  assert(!tight.includes('rotate(-90'), 'a crowded line turns no amount');
  assert.deepStrictEqual(Array.from(new Set(Array.from(tight.matchAll(/data-testid="t-value"[^>]*>([^<]*)</g), (hit) => hit[1]))).sort(), ['50000.00', '51000.00']);
}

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

/* three repairs before the pull request lands (25 Dec): all months at zero, a ledger's Dr and Cr at the side, level amounts clear of the side amounts */
{
  const drawn = { console, esc: (text) => String(text), CBUiMoney: require('../public/app/ui-money.js') };
  drawn.window = drawn;
  vm.createContext(drawn);
  ['engine/chart-draw.js', 'app/chart-draw-views.js', 'app/chart-draw-axis.js'].forEach((file) => vm.runInContext(read(file), drawn));
  const money = (minor) => 'A$' + (minor / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 });
  const months = (values) => values.map((value, i) => ({ key: '2026-' + String(i + 1).padStart(2, '0'), label: 'M' + (i + 1), value, title: 'M' + (i + 1) }));
  const draw = (values, more) => drawn.CBDraw.series('columns', months(values), Object.assign({ fmt: money, currency: 'AUD', tid: 't' }, more));
  const height = (svg) => Number(/viewBox="0 0 [\d.]+ ([\d.]+)"/.exec(svg)[1]);
  const sides = (svg) => Array.from(svg.matchAll(/<text[^>]*data-axis="amount"[^>]*>([^<]*)<\/text>/g), (found) => found[1].replace(/\s/g, ' '));
  const broken = [];
  const expect = (name, run) => { try { run(); console.log('  ok   ' + name); } catch (error) { broken.push(name); console.log('  RED  ' + name + ': ' + error.message.split('\n')[0]); } };

  expect('six months at 0.00 in columns draw a chart of ordinary height', () => {
    const zero = height(draw([0, 0, 0, 0, 0, 0])), usual = height(draw([100, 200, 300, 400, 500, 600]));
    assert(zero <= usual * 1.5, 'viewBox height ' + zero + ' against ' + usual);
  });
  /* the ledger's own words, as cap-books-lgchart.js hands them */
  const ledger = { fmt: (minor) => money(Math.abs(minor)), sideWord: (minor) => (minor ? (minor > 0 ? ' Dr' : ' Cr') : '') };
  expect('a credit ledger says Cr at the side', () => {
    const texts = sides(draw([-5000000, -5200000, -5400000, -5600000, -5800000, -6000000], ledger)).filter((text) => text !== '0');
    assert(texts.length && texts.every((text) => / Cr$/.test(text)), texts.join(' · '));
  });
  expect('a ledger that crosses zero says which side each end is', () => {
    const svg = draw([-2000000, -1000000, 0, 1000000, 2000000], ledger), texts = sides(svg);
    assert(texts.includes('20K Cr') && texts.includes('20K Dr'), texts.join(' · '));
    assert.deepStrictEqual(Array.from(svg.matchAll(/data-axis="unit"[^>]*>([^<]*)</g), (found) => found[1]), ['A$'], 'the currency once on top');
  });
  expect('the ledger chart hands the side word', () => assert(/sideWord: \(minor\) => bkDrCr\(/.test(read('app/cap-books-lgchart.js'))));
  /* 11px mono is about 6.8px a character */
  const clear = (first) => {
    const svg = draw([first, 5121163, 5212332, 5368090, 5535549, 5684117, 5833817, 5121163, 5212332, 5368090, 5535549, 5684117], { valueLabels: 'ends', shownKeys: { '2026-01': true, '2026-12': true } });
    const gutter = Number(/<line x1="([\d.]+)"[^>]*data-axis=/.exec(svg)[1]);
    Array.from(svg.matchAll(/<text x="([-\d.]+)" y="[-\d.]+" text-anchor="(\w+)" data-testid="t-value"[^>]*>([^<]*)<\/text>/g)).forEach((found, i) => {
      const wide = found[3].length * 6.8, left = Number(found[1]) - (found[2] === 'end' ? wide : found[2] === 'middle' ? wide / 2 : 0);
      assert(left >= gutter - 0.5, 'amount ' + (i + 1) + ' starts at ' + left.toFixed(1) + ', the side amounts end at ' + gutter);
    });
    assert(svg.includes('t-value'), 'level amounts are drawn');
  };
  expect('the first month\'s level amount stays clear of the side amounts', () => clear(5833817));
  expect('a first month below zero stays clear of them too', () => clear(-5833817));
  assert.deepStrictEqual(broken, []);
  console.log('chart-axis-1225: the three repairs ok');
}

/* the small branch after it: readable letters on a narrow page, Dr or Cr on the month too, and level amounts that would meet stand upright */
{
  const drawn = { console, esc: (text) => String(text), CBUiMoney: { shortText: short }, CBLocale };
  drawn.window = drawn;
  vm.createContext(drawn);
  ['engine/chart-draw.js', 'app/chart-draw-views.js', 'app/chart-draw-axis.js'].forEach((file) => vm.runInContext(read(file), drawn));
  const money = (minor) => CBLocale.money(minor / 100, 'AUD').replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, '');
  const months = (values) => values.map((value, i) => ({ key: '2026-' + String(i + 1).padStart(2, '0'), label: 'M' + (i + 1), value, title: 'M' + (i + 1) }));
  const draw = (values, more) => drawn.CBDraw.series('columns', months(values), Object.assign({ fmt: money, currency: 'AUD', tid: 't', valueLabels: 'ends' }, more));
  const amounts = (svg) => Array.from(svg.matchAll(/<text( transform="rotate\(-90 [^"]*\)")?[^>]*data-testid="t-value"/g), (found) => !!found[1]);
  const shown = (...at) => Object.fromEntries(at.map((i) => ['2026-' + String(i).padStart(2, '0'), true]));
  const broken = [];
  const expect = (name, run) => { try { run(); console.log('  ok   ' + name); } catch (error) { broken.push(name); console.log('  RED  ' + name + ': ' + error.message.split('\n')[0]); } };
  const all = (values, shownKeys, upright, more) => {
    const found = amounts(draw(values, Object.assign({ shownKeys }, more)));
    assert(found.length && found.every((one) => one === upright), found.length + ' amounts, upright: ' + found.join(' '));
  };
  const rising = [5100000, 5120000, 5140000, 5160000, 5180000, 5200000, 5220000, 5240000, 5260000, 5280000, 5830000, 5833817];
  /* 26 Dec: a column's amount is never turned; every month has one, on two levels where neighbours would meet */
  expect('twelve months: twelve amounts, all level', () => { all(rising, null, false); assert.strictEqual(amounts(draw(rising)).length, 12); });
  expect('where neighbours would meet they stand on two levels', () => assert.strictEqual(new Set(Array.from(draw([5830000, 5830000, 5830000, 5830000, 5830000, 5830000, 5830000, 5830000, 5830000, 5830000, 5830000, 5830000]).matchAll(/<text x="[-\d.]+" y="([-\d.]+)" text-anchor="\w+" data-testid="t-value"/g), (found) => found[1])).size, 2));
  expect('twelve amounts on a narrow page never touch', () => {
    const boxes = Array.from(draw([5168882, 5073423, 5100000, 5400000, 5900000, 5700000, 6100000, 6300000, 5822597, 5664757, 5503649, 5332890], { fitWidth: 360 }).matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" text-anchor="(\w+)" data-testid="t-value"[^>]*>([^<]*)</g), (hit) => {
      const wide = hit[4].length * 6.8, left = Number(hit[1]) - (hit[3] === 'end' ? wide : hit[3] === 'middle' ? wide / 2 : 0);
      return { left, right: left + wide, y: Number(hit[2]) };
    });
    assert.strictEqual(boxes.length, 12);
    boxes.forEach((one, i) => boxes.slice(i + 1).forEach((two, j) => assert(!(one.left < two.right && two.left < one.right && Math.abs(one.y - two.y) < 11), 'amounts ' + i + ' and ' + (i + 1 + j) + ' touch')));
  });
  expect('a loss stands below its column, a gain above', () => {
    const found = Array.from(draw([500000, -500000]).matchAll(/<text x="[-\d.]+" y="([-\d.]+)" text-anchor="\w+" data-testid="t-value"/g), (hit) => Number(hit[1]));
    assert(found.length === 2 && found[0] < found[1], found.join(' '));
  });
  expect('on a 360 wide page the drawing is 360 wide', () => assert(/viewBox="0 0 360 /.test(draw(rising, { fitWidth: 360, shownKeys: shown(1, 6, 12) }))));
  expect('the minus stands as the money writer puts it, at the side and on the month', () => {
    assert.strictEqual(say(-5000000, 'AUD'), '-A$50K');
    assert(money(-5833817).startsWith('-A$'), money(-5833817));
  });
  expect('the ledger chart writes Dr or Cr on the month', () => assert(/fmt: \(minor\) => bkDrCr\(minor, shown\.currency\)/.test(read('app/cap-books-lgchart.js'))));
  expect('a signed ledger writer keeps the side amounts without a minus', () => {
    const word = (minor) => (minor ? (minor > 0 ? ' Dr' : ' Cr') : '');
    const svg = draw([-2000000, 1000000], { valueLabels: undefined, fmt: (minor) => money(Math.abs(minor)) + word(minor), sideWord: word });
    const sides = Array.from(svg.matchAll(/data-axis="amount"[^>]*>([^<]*)</g), (found) => found[1]);
    assert(sides.some((text) => / Cr$/.test(text)) && !sides.some((text) => text.includes('-')), sides.join(' · '));
  });
  expect('a phone: the side amounts laid over are a copy for the eye only, and the box opens on the newest month', () => {
    const element = (attributes) => ({
      attributes: Object.assign({}, attributes), style: {}, children: [], scrollWidth: 600, scrollLeft: 0, textContent: '',
      getAttribute(name) { return this.attributes[name] === undefined ? null : this.attributes[name]; },
      setAttribute(name, value) { this.attributes[name] = String(value); },
      removeAttribute(name) { delete this.attributes[name]; },
      appendChild(child) { this.children.push(child); return child; },
      insertBefore(child) { this.children.push(child); return child; },
      addEventListener() {},
      cloneNode() { return element(this.attributes); }
    });
    const texts = [element({ 'data-axis': 'amount', 'data-testid': 'cv-zero', x: '40' }), element({ 'data-axis': 'amount', x: '40' })];
    const drawing = Object.assign(element({ viewBox: '0 0 520 220', role: 'img', 'aria-label': 'Sales', 'data-testid': 't-chart' }), { querySelectorAll: () => texts });
    const made = [], doc = { createElement: () => { made.push(element()); return made[made.length - 1]; }, getElementById: () => ({}), head: element() };
    const body = Object.assign(element(), { clientWidth: 360, ownerDocument: doc, querySelector: () => drawing });
    const host = Object.assign(element(), { ownerDocument: doc, querySelector: () => body });
    drawn.CBDraw.seriesMount(host, months(rising), { tid: 't', fmt: money, currency: 'AUD', view: 'columns' });
    const copy = body.children.find((child) => child.attributes['aria-hidden'] === 'true');
    assert(copy, 'a copy hidden from a screen reader');
    assert(!copy.getAttribute('role') && !copy.getAttribute('aria-label') && !copy.getAttribute('data-testid'), JSON.stringify(copy.attributes));
    assert(copy.children.length === 2 && copy.children.every((one) => !one.getAttribute('data-testid')), 'no test id twice on the page');
    assert.strictEqual(made[0].scrollLeft, 600);
  });
  assert.deepStrictEqual(broken, []);
  console.log('chart-axis-1225: phone, Dr/Cr and meeting amounts ok');
}

// REP-87: the days-ahead cash line takes this axis, it brings no scale of its own
{
  const box = { console };
  box.window = box;
  box.globalThis = box;
  box.esc = (text) => String(text);
  vm.createContext(box);
  ['engine/chart-draw.js', 'engine/chart-draw-rows.js', 'app/chart-draw-axis.js'].forEach((file) => vm.runInContext(read(file), box));
  const balances = [5830000, 5620000, 6110000];
  const short = (minor) => 'k' + minor / 100000;
  const svg = box.CBDraw.cashLine(balances.map((value, at) => ({ label: 'day ' + at, value })), { fmt: short, tid: 'c' });
  const sides = Array.from(svg.matchAll(/data-axis="amount"[^>]*>([^<]*)</g), (found) => found[1]);
  assert.deepStrictEqual(sides, Array.from(box.CBDraw.axis.scale(balances, false).ticks, short), 'the side amounts are the axis helper\'s, from the round amount below the lowest');
  const geometry = /function cashGeometry[\s\S]*?\n  }\n/.exec(read('engine/chart-draw-rows.js'))[0];
  assert(/CBDraw\.axis\.frame/.test(geometry) && !/Math\.(max|min)/.test(geometry), 'the cash line brings its own scale');
  const pages = ['../index.html'].concat(fs.readdirSync(path.join(__dirname, '..', 'public')).filter((file) => file.endsWith('.html')));
  pages.filter((file) => read(file).includes('/engine/chart-draw-rows.js"')).forEach((file) => assert(read(file).includes('/app/chart-draw-axis.js"'), file + ' draws the cash line without the axis'));
  console.log('chart-axis-1225: the cash line stands on the one axis');
}

// REP-87: columns with last year, the cash line and Finance's running balance take the same axis
{
  const box = { console };
  box.window = box;
  box.globalThis = box;
  box.esc = (text) => String(text);
  box.CBUiMoney = { shortText: (minor) => 's' + minor, groupedText: String, minorToMajor: () => 1e9 /* every amount here is a large one, written short */ };
  vm.createContext(box);
  ['engine/chart-draw.js', 'engine/chart-draw-rows.js'].forEach((file) => vm.runInContext(read(file), box));
  const points = [{ key: 'a', label: 'a', value: -2450000, line: 0 }, { key: 'b', label: 'b', value: 550000, line: null }];
  const days = [{ label: 'a', value: 550000 }, { label: 'b', value: -2450000 }];
  assert.strictEqual(box.CBDraw.bars(points, { currency: 'AUD' }), '', 'columns without the shared axis: no chart');
  assert.strictEqual(box.CBDraw.cashLine(days, { currency: 'AUD' }), '', 'the cash line without the shared axis: no chart');
  vm.runInContext(read('app/chart-draw-axis.js'), box);
  const sides = (svg) => Array.from(svg.matchAll(/data-axis="amount"[^>]*>([^<]*)</g), (found) => found[1]);
  const fromTo = ['-3000000', '-2000000', '-1000000', '0', '1000000'];
  assert.strictEqual(box.CBDraw.bars(points, { currency: 'AUD' }).split('data-axis="unit"').length - 1, 1, 'the currency once on top');
  assert.deepStrictEqual(sides(box.CBDraw.bars(points, { currency: 'AUD' })), fromTo, 'columns: a loss keeps its minus at the side');
  assert.deepStrictEqual(sides(box.CBDraw.cashLine(days, { currency: 'AUD' })), fromTo, 'the cash line: a balance below zero keeps its minus at the side');
  /* a writer that drops the sign (a loss chart) does not take the minus off the scale: profit 4,000 and loss -6,000 read -s below zero */
  const bare = (minor) => 'x' + Math.abs(minor);
  const sided = (values) => Array.from(box.CBDraw.axis.frame(values, { currency: 'AUD', fmt: bare }, true).texts);
  assert(sided([400000, -600000]).some((text) => text === '-600000'),'profit and loss on one chart: ' + sided([400000, -600000]).join(' '));
  assert(sided([-200000, -100000]).some((text) => text.startsWith('-')), 'all losses: the scale below zero keeps its minus');
  /* one axis, no two side amounts alike; losses only keep the minus, profits only none; with a currency and without one */
  const both = [2000000, -1000000, 500000, -2000000];
  for (const more of [{ currency: 'AUD', fmt: bare }, { fmt: bare }]) {
    const texts = (values) => Array.from(box.CBDraw.axis.frame(values, more, true).texts);
    const ticks = (values) => Array.from(box.CBDraw.axis.scale(values, true).ticks);
    for (const values of [both, [-200000, -100000], [200000, 100000]]) {
      const read = texts(values);
      assert.strictEqual(new Set(read).size, read.length, 'two side amounts read the same: ' + read.join(' '));
      assert.deepStrictEqual(read.map((text) => text.startsWith('-') || text.startsWith('s-')), ticks(values).map((tick) => tick < 0), 'a minus below zero and only there: ' + read.join(' '));
    }
  }
  /* the callers: a writer that drops the sign stands only beside a side word or amounts that say their side in the bar; the axis never asks a writer about the sign */
  fs.readdirSync(path.join(__dirname, '..', 'public', 'app')).filter((file) => file.endsWith('.js')).forEach((file) => {
    const source = read('app/' + file);
    assert(!/\bfmt: [^\n]*Math\.abs/.test(source) && !/barFmt/.test(source), file + ': one writer for a chart, and it keeps the sign');
  });
  assert(!/fmt\(-/.test(read('app/chart-draw-axis.js')), 'the side asks the writer about the sign');
  /* a low card: the lines stay, the amounts thin out so no two touch; zero keeps its own */
  for (const height of [84, 90, 140, 150, 170]) {
    const money = { currency: 'AUD', height };
    const charts = [box.CBDraw.cashLine([{ label: 'a', value: 4200000 }, { label: 'b', value: 5200000 }], money), box.CBDraw.bars(points, money)];
    charts.forEach((svg) => {
      const at = Array.from(svg.matchAll(/<text x="[^"]*" y="([\d.]+)" text-anchor="end" data-axis="amount"/g), (found) => Number(found[1])).sort((one, two) => one - two);
      assert(at.length >= 2, height + ' high: ' + at.length + ' amounts');
      at.slice(1).forEach((y, i) => assert(y - at[i] >= 12.9, height + ' high: two amounts ' + (y - at[i]).toFixed(1) + ' apart'));
      if (/data-axis="zero"/.test(svg)) assert(sides(svg).includes('0'), height + ' high: zero keeps its amount');
    });
  }
  /* a day's amount stands on its own ground: a dashed zero line running into it reads as a minus */
  assert(/data-testid="[^"]*-start-words"[^>]*paint-order:stroke/.test(box.CBDraw.cashLine([{ label: 'a', value: 2000000 }, { label: 'b', value: -2000000 }], { currency: 'AUD', height: 84, startWords: 'A$20,000.00' })), 'the amounts at the days of the cash line have a ground');
  /* and never on the dashed zero line (its last dash reads as a minus), nor on their own dot */
  for (const height of [84, 140, 150]) {
    for (const run of [[2000000, -1000000, 500000, -2000000], [-2000000, 2000000, -500000, 1000000], [100000, -2000000, 2000000, -100000], [2000000, 1500000, 400000, -1000000]]) {
      const svg = box.CBDraw.cashLine(run.map((value) => ({ label: 'd', value })), { currency: 'AUD', height, tid: 't', startWords: 'first', endWords: 'last', lowestAt: run.indexOf(Math.min(...run)), lowestWords: 'low' });
      const zero = Number(/y1="([\d.]+)"[^>]*data-axis="zero"/.exec(svg)[1]);
      for (const found of svg.matchAll(/<text x="[^"]*" y="([\d.]+)"[^>]*data-testid="t-(start|end|lowest)-words"/g)) {
        const y = Number(found[1]), dot = Number(new RegExp('cy="([\\d.]+)" r="4" data-testid="t-' + found[2] + '"').exec(svg)[1]);
        assert(zero < y - 10 || zero > y + 3, height + ' high, ' + run.join(' ') + ': the ' + found[2] + ' words stand on the zero line');
        assert(dot + 5 <= y - 9 || dot - 5 >= y + 3, height + ' high, ' + run.join(' ') + ': the ' + found[2] + ' words cover their dot');
      }
    }
  }
  /* one ground for words over lines: the four charts take it from the axis, none writes its own */
  ['app/chart-draw-axis.js', 'app/chart-draw-inside.js', 'engine/chart-draw-rows.js', 'app/cap-finance-cash.js', 'app/chart-draw-control.js'].forEach((file) => {
    const source = read(file);
    assert(/\bGROUND\b/.test(source) && source.split('paint-order:stroke').length === (file === 'app/chart-draw-axis.js' ? 2 : 1), file + ': the words stand on the one ground');
  });
  /* by hand, one set of figures for each caller (minor units): lowest, highest → start, end, step */
  [
    ['Finance Cash, running balance', [550000, -2450000], -3000000, 1000000, 1000000],
    ['How we are doing: sales by month', [1234500, 4890000, 0], 0, 5000000, 1000000],
    ['How we are doing: profit by month', [-230000, 410000], -400000, 600000, 200000],
    ['How we are doing: this week by weekday', [12000, 98000], 0, 100000, 20000],
    ['Bank lines: total each month', [320000, 1575000], 0, 2000000, 500000],
    ['the sample page', [42, 70], 0, 80, 20]
  ].forEach(([name, values, low, high, step]) => {
    const made = box.CBDraw.axis.scale(values, true);
    assert.deepStrictEqual([made.low, made.high, made.step], [low, high, step], name);
  });
  /* every caller of the columns names its currency (the sample page its own writer) */
  [['cap-books-overview.js', 4], ['cap-mis-pictures.js', 1], ['cap-mis-trend.js', 1], ['bank-group-calendar.js', 1], ['chart-sample.js', 1]].forEach(([file, calls]) => {
    const source = read('app/' + file);
    const found = source.split('CBDraw.bars(').slice(1).filter((after) => /(currency|fmt):/.test(after.slice(0, 400)));
    assert.strictEqual(found.length, calls, file + ': a call to the columns names no currency');
  });
  const finance = read('app/cap-finance-cash.js');
  assert(/CBDraw\.axis\.frame\(vals, \{ currency: currency \}, true\)/.test(finance) && /CBDraw\.axis\.grid\(/.test(finance) && !/Math\.max\.apply\(null, vals\)/.test(finance), 'Finance Cash brings its own scale');
  const columnsPages = ['../index.html'].concat(fs.readdirSync(path.join(__dirname, '..', 'public')).filter((file) => file.endsWith('.html')));
  columnsPages.filter((file) => read(file).includes('/engine/chart-draw.js"')).forEach((file) => assert(read(file).includes('/app/chart-draw-axis.js"'), file + ' draws charts without the axis'));
  console.log('chart-axis-1225: columns, cash line and running balance stand on the one axis');
}
