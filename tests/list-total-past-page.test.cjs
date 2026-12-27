/* tests/list-total-past-page.test.cjs - the shared list (public/app/list-ctl.js): a line flagged _total is drawn at once, however many rows stand before it, and is no row of the page.
 * OWNS      the proof of the row loop and its count (paintListStep6, paintListStep7, paintListStep8)
 * FLOW      the real functions, lifted from the file; a row is drawn as its name
 * HAND FIGURES  made-up: 70 rows and one total. The first page holds 50 rows and the total; the control under them says 50 of 70. One press more: 70 rows and the same one total, end of list.
 * CARD      16-finance/collections
 */
// @guard
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'list-ctl.js'), 'utf8');
const lift = (name) => (source.match(new RegExp('  function ' + name + '\\([\\s\\S]*?\\r?\\n  \\}')) || [''])[0];
const names = ['isTotalLine', 'pastPage', 'paintListStep6','paintListStep7', 'paintListStep8'];
const paint = new Function('remote', 'rowHTML', 'lineHTML', 'moreControl', 'esc', 'T',
  names.map(lift).join('\n') + '\nreturn function (inst, ctx) { paintListStep6(inst, ctx); paintListStep7(inst, ctx); paintListStep8(inst, ctx); return ctx; };')(
  () => false,
  (inst, item, cols, template, zebra) => '[' + item.row.name + (zebra ? ' striped' : '') + ']',
  () => '',
  (words, key, drawn, total) => 'more: ' + drawn + ' of ' + total,
  (words) => String(words),
  (inst, words) => words
);

const rows = Array.from({ length: 70 }, (_, at) => ({ name: 'r' + (at + 1) })).concat({ name: 'total', _total: true });
const items = () => rows.map((row) => ({ row, id: row.name }));
const run = (limit) => paint({ limit, key: 'k', o: {} }, { items: items(), R: { gcol: {} }, s: { view: 'grid' } });
const drawn = (ctx) => (ctx.body.match(/\[[^\]]*\]/g) || []);
const totals = (ctx) => drawn(ctx).filter((one) => one.startsWith('[total'));

const first = run(50);
assert.strictEqual(totals(first).length, 1, 'the total is there at once');
assert.strictEqual(drawn(first).length, 51, '50 rows and the total');
assert.strictEqual(drawn(first)[50], '[total]', 'the total stands last and has no stripe');
assert.strictEqual(first.end, 'more: 50 of 70', 'the total is not counted');

const second = run(100);
assert.strictEqual(totals(second).length, 1, 'one total, not two');
assert.strictEqual(drawn(second).length, 71, '70 rows and the total');
assert.ok(/end of list/.test(second.end), 'nothing is left to show');

const short = paint({ limit: 50, key: 'k', o: {} }, { items: [{ row: { name: 'only' }, id: 'only' }], R: { gcol: {} }, s: { view: 'grid' } });
assert.deepStrictEqual(drawn(short), ['[only]'], 'a list with no total is drawn as before');
console.log('list-total-past-page: ok');
