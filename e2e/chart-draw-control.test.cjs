/**
 * chart-draw-control.test.cjs — the control chart of one payee's payments (public/app/chart-draw-control.js, CBDraw.control), run outside the browser.
 * HAND FIGURES  (a) 20 payments: 10 and 12 nine times in turn, then 11, then 60 (x100): sorted nine 10, 11, nine 12, 60, so usual = (11 + 12) / 2 = 11.50. Steps: seventeen of 2, one of 1, one of 49,
 *               median 2.00, limit = 11.50 + 3.145 x 2.00 = 17.79. 60.00 is above it, so the top is squeezed from 17.79 up. Under 20 payments, or the same charge every time: no limit. There is no lower line.
 *               (b) the walk's PUMPHOUSE CARD, 153 payments (PM shots/walk-1225/lines.js, checked here only when CB_PAY_LINES names that file): usual 59.19, limit 97.75, only 418.00 above.
 * CALLED BY ci.yml (the unit checks).
 */
// UNIT      26/Charts
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const listeners = {};
const ctx = { console, Intl, Date, esc: (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]) };
ctx.window = ctx;
ctx.CBLocale = { date: (ts, opts) => new Intl.DateTimeFormat('en-AU', opts).format(new Date(ts)) };
ctx.document = { addEventListener: (type, fn) => { listeners[type] = fn; }, querySelector: () => null };
vm.createContext(ctx);
vm.runInContext(read('engine/chart-draw.js'), ctx);
vm.runInContext(read('app/chart-draw-control.js'), ctx);
const control = ctx.CBDraw.control;
const money = (minor) => 'A$' + (minor / 100).toFixed(2);
const pay = (amounts) => amounts.map((minor, i) => ({ key: 'k' + i, day: '2026-07-' + String(i + 1).padStart(2, '0'), minor, held: false, shown: true }));
const count = (html, needle) => html.split(needle).length - 1;
const same = (got, want, why) => assert.strictEqual(JSON.stringify(got), JSON.stringify(want), why);

const twenty = pay(Array(9).fill([1000, 1200]).flat().concat(1100, 6000));
same(control.stats(twenty), { usual: 1150, limit: 1779 });
same(control.stats(twenty.slice().reverse()), { usual: 1150, limit: 1779 }, 'day order, not the order handed in');
ok('usual 11.50, limit 17.79 from the median moving range');

same(control.stats(twenty.slice(0, 19)), { usual: 1100, limit: null }, 'fewer than 20: dots and the usual line only');
same(control.stats(pay(Array(30).fill(1000))), { usual: 1000, limit: null }, 'the same fee every time: zero width');
same(control.stats([]), { usual: null, limit: null });
let html = control(pay(Array(12).fill(400)), { format: money });
assert.ok(html.indexOf('cbctl-limit"') < 0 && html.indexOf('limit A$') < 0 && html.indexOf('squeezed') < 0, 'no limit line and no words about one');
assert.ok(html.indexOf('NaN') < 0 && html.indexOf('Infinity') < 0);
ok('under 20 payments or the same charge every time: no limit, nothing said');

html = control(twenty, { format: money });
assert.ok(html.indexOf('limit A$17.79') > 0 && html.indexOf('usual A$11.50') > 0);
assert.ok(html.indexOf('Above A$17.79 the chart is squeezed, not to scale.') > 0, 'the squeeze is said in words');
assert.strictEqual(count(html, 'data-cbctl-day="'), 20);
assert.ok(html.indexOf('role="slider"') > 0 && html.indexOf('tabindex="0"') > 0 && html.indexOf('aria-valuetext="everything"') > 0);
ok('one mark a payment, a slider with a spoken value, the squeeze said');

const mixed = twenty.map((point, i) => Object.assign({}, point, { held: i === 19, shown: i > 3 }));
html = control(mixed, { format: money });
assert.strictEqual(count(html, '<path d="M0-8'), 1, 'held is a diamond, not only a colour');
assert.strictEqual(count(html, 'cbctl-mark cbctl-out'), 4);
assert.ok(html.indexOf('held as suspicious</title>') > 0);
ok('held, shown and filtered out differ by shape');

/* the keyboard, through the listener the module put on the page; the caller keeps the state and draws again */
let state = { limits: { atLeast: null, under: null }, side: 'above' }, days = [];
const draw = () => control(twenty, { id: 'k', format: money, limits: state.limits, side: state.side, onLimits: (next) => { state.limits = next; draw(); }, onSide: (side) => { state.side = side; draw(); }, onDay: (day) => days.push(day) });
const host = { getAttribute: () => 'k' };
const on = (hit) => ({ target: { closest: (selector) => (selector === '[data-cbctl]' ? host : hit[selector] || null) }, preventDefault() {} });
const press = (key) => { listeners.keydown(Object.assign(on({ '.cbctl-plot': {} }), { key })); return state.limits; };
draw();
same(press('ArrowUp'), { atLeast: 1100, under: null }, 'from the smallest, one dollar up');
same(press('PageUp'), { atLeast: 2100, under: null });
same(press('End'), { atLeast: 6000, under: null });
same(press('ArrowUp'), { atLeast: 6000, under: null }, 'held at the highest payment');
same(press('Home'), { atLeast: null, under: null });
press('PageUp');
listeners.click(on({ '[data-cbctl-side]': {} }));
assert.strictEqual(state.side, 'below');
same(state.limits, { atLeast: null, under: 2000 }, 'the same amount, the other side');
same(press('ArrowDown'), { atLeast: null, under: 1900 });
listeners.click(on({ '[data-cbctl-day]': { getAttribute: () => '2026-07-08' } }));
same(days, ['2026-07-08']);
ok('arrows and pages move the line, the side button carries the amount over, a dot gives its day');

/* the mouse (25 Dec, a press anywhere moved the line): a drag starts only on the grip or the pulled line, and moves nothing before the pointer moves */
ctx.document.querySelector = () => ({ querySelector: () => ({ getBoundingClientRect: () => ({ top: 0 }), focus() {} }) });
state = { limits: { atLeast: null, under: null }, side: 'above' };
draw();
const mouse = (type, hit, y) => listeners[type](Object.assign(on(hit), { type, clientY: y, buttons: 1 }));
mouse('pointerdown', { '.cbctl-plot': {} }, 60); mouse('pointermove', {}, 100); mouse('pointerup', {}, 100);
same(state.limits, { atLeast: null, under: null }, 'a press on the empty chart moves nothing');
mouse('pointerdown', { '.cbctl-plot': {}, '[data-cbctl-pull]': {} }, 160); mouse('pointerup', {}, 160);
same(state.limits, { atLeast: null, under: null }, 'a press on the grip without movement moves nothing');
mouse('pointerdown', { '.cbctl-plot': {}, '[data-cbctl-pull]': {} }, 160); mouse('pointermove', {}, 100);
assert.ok(state.limits.atLeast > 1000, 'pulled up from the grip the level moves');
let kept = 0; listeners.selectstart({ type: 'selectstart', target: {}, preventDefault: () => kept++ });
mouse('pointerup', {}, 100); listeners.selectstart({ type: 'selectstart', target: {}, preventDefault: () => kept++ });
assert.strictEqual(kept, 1, 'no text is selected while the line is pulled, and only then');
ok('the line moves only when pulled from its grip or from the line itself');

/* the file as a BROWSER loads it, with a head to write into (25 Dec: the style sheet was once cut out, the file stopped while loading and every test stayed green) */
const styles = [], browser = { console, Intl, Date, esc: ctx.esc, CBLocale: ctx.CBLocale };
browser.window = browser;
browser.document = { addEventListener: () => {}, querySelector: () => null, createElement: () => ({}), head: { appendChild: (node) => { styles.push(node); return node; } } };
vm.createContext(browser);
vm.runInContext(read('engine/chart-draw.js'), browser);
vm.runInContext(read('app/chart-draw-control.js'), browser);
assert.strictEqual(typeof browser.CBDraw.control, 'function', 'the file loads to its end and gives the chart');
assert.strictEqual(styles.length, 1, 'one style tag');
const drawnAll = browser.CBDraw.control(mixed, { format: money, seen: mixed[0].day, month: '2026-07', limits: { atLeast: 1100, under: null } }) + browser.CBDraw.control(twenty, { format: money });
const classes = Array.from(new Set((drawnAll.match(/class="[^"]+"/g) || []).join(' ').replace(/class=|"/g, '').split(/\s+/).filter((name) => /^cbctl/.test(name))));
assert.ok(classes.length > 15, 'the chart drew its parts');
assert.deepStrictEqual(classes.filter((name) => !new RegExp('\\.' + name + '(?![a-z-])').test(styles[0].textContent)), [], 'every class the chart draws is named in its style sheet');
assert.ok(/\.cbctl-grip-hit\{fill:transparent;stroke:none\}/.test(styles[0].textContent), 'the grab area of the grip paints nothing');
ok('the file loads in a page, with one style sheet naming every part it draws');

/* the caller's own span (27 Dec): the months of the span are named and pressable, whether or not a point stands in them */
const spanned = browser.CBDraw.control(mixed, { format: money, from: '2026-07-01', to: '2026-12-31', onMonth: () => {} });
assert.deepStrictEqual((spanned.match(/data-cbctl-month="[^"]+"/g) || []).map((found) => found.slice(-8, -1)), ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
assert.ok(!/data-cbctl-month/.test(browser.CBDraw.control(mixed, { format: money })), 'without onMonth no name is pressable');
assert.ok(/\.cbctl\{[^}]*border:1px solid var\(--line/.test(styles[0].textContent), 'the chart stands in a frame of the house line');
ok('a span of the caller names each of its months, and the chart is framed');

if (process.env.CB_PAY_LINES) {
  const lines = JSON.parse(/\[\[.*\]\]/s.exec(fs.readFileSync(process.env.CB_PAY_LINES, 'utf8'))[0]).map((line, i) => ({ key: 'p' + i, day: line[0], minor: line[1], held: false, shown: true }));
  assert.strictEqual(lines.length, 153);
  same(control.stats(lines), { usual: 5919, limit: 9775 });
  same(lines.filter((point) => point.minor > 9775).map((point) => point.minor), [41800]);
  ok('PUMPHOUSE CARD: usual 59.19, limit 97.75, only 418.00 above');
}
console.log(ran + ' checks passed');
