/**
 * chart-draw-control.test.cjs — the control chart of one payee's payments (public/app/chart-draw-control.js, CBDraw.control), run outside the browser.
 * HAND FIGURES  (a) 8 payments 10, 12, 11, 13, 12, 14, 11, 60 (×100): sorted 10 11 11 12 12 13 14 60, usual = 12.00. Steps 2,1,2,1,2,3,49 sorted 1 1 2 2 2 3 49, median 2.00,
 *               limit = 12.00 + 3.145 × 2.00 = 18.29. 60.00 is above it, so the top is squeezed from 18.29 up.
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

const eight = pay([1000, 1200, 1100, 1300, 1200, 1400, 1100, 6000]);
same(control.stats(eight), { usual: 1200, limit: 1829 });
same(control.stats(eight.slice().reverse()), { usual: 1200, limit: 1829 }, 'day order, not the order handed in');
ok('usual 12.00, limit 18.29 from the median moving range');

same(control.stats(eight.slice(0, 7)), { usual: 1200, limit: null }, 'fewer than 8');
same(control.stats(pay(Array(12).fill(400))), { usual: 400, limit: null }, 'zero width');
same(control.stats([]), { usual: null, limit: null });
let html = control(pay(Array(12).fill(400)), { format: money });
assert.ok(html.indexOf('cbctl-limit"') < 0 && html.indexOf('limit A$') < 0 && html.indexOf('squeezed') < 0, 'no limit line and no words about one');
assert.ok(html.indexOf('NaN') < 0 && html.indexOf('Infinity') < 0);
ok('under 8 payments or the same charge every time: no limit, nothing said');

html = control(eight, { format: money });
assert.ok(html.indexOf('limit A$18.29') > 0 && html.indexOf('usual A$12.00') > 0);
assert.ok(html.indexOf('Above A$18.29 the chart is squeezed, not to scale.') > 0, 'the squeeze is said in words');
assert.strictEqual(count(html, 'data-cbctl-day="'), 8);
assert.ok(html.indexOf('role="slider"') > 0 && html.indexOf('tabindex="0"') > 0 && html.indexOf('aria-valuetext="everything"') > 0);
ok('one mark a payment, a slider with a spoken value, the squeeze said');

const mixed = eight.map((point, i) => Object.assign({}, point, { held: i === 7, shown: i > 3 }));
html = control(mixed, { format: money });
assert.strictEqual(count(html, '<path d="M0-8'), 1, 'held is a diamond, not only a colour');
assert.strictEqual(count(html, 'cbctl-mark cbctl-out'), 4);
assert.ok(html.indexOf('held as suspicious</title>') > 0);
ok('held, shown and filtered out differ by shape');

/* the keyboard, through the listener the module put on the page; the caller keeps the state and draws again */
let state = { limits: { atLeast: null, under: null }, side: 'above' }, days = [];
const draw = () => control(eight, { id: 'k', format: money, limits: state.limits, side: state.side, onLimits: (next) => { state.limits = next; draw(); }, onSide: (side) => { state.side = side; draw(); }, onDay: (day) => days.push(day) });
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

if (process.env.CB_PAY_LINES) {
  const lines = JSON.parse(/\[\[.*\]\]/s.exec(fs.readFileSync(process.env.CB_PAY_LINES, 'utf8'))[0]).map((line, i) => ({ key: 'p' + i, day: line[0], minor: line[1], held: false, shown: true }));
  assert.strictEqual(lines.length, 153);
  same(control.stats(lines), { usual: 5919, limit: 9775 });
  same(lines.filter((point) => point.minor > 9775).map((point) => point.minor), [41800]);
  ok('PUMPHOUSE CARD: usual 59.19, limit 97.75, only 418.00 above');
}
console.log(ran + ' checks passed');
