/* tests/acc499-one-month-empty-state-1222.test.cjs — ACC-499 (22 Dec 2026): a new one-month shop draws only the month it has, plus one plain sentence; ACC-497b: a drill over more entries than it lists says so.
 * HAND-COMPUTED  12 month points, only the 12th has a figure (sold 120000 minor = A$1,200.00): dataSpan = { from: 11, to: 11 }, so 1 bar is drawn, 11 left out, and the legend ends with the sentence;
 *   a full year (all 12 have figures) is drawn whole, no sentence; a gap INSIDE the stretch (blank between figures) stays an empty tick; no figure at all = nothing trimmed (no card, as before).
 *   drill: a ledger of 25 entries read with limit 10 says "The newest 10 of 25 entries"; a ledger of 4 says nothing.
 * GUARD: remove CBDraw.dataSpan, or ovTrim's use of it, or the drill-cut line, and this fails.   CARD 14-accounting/how-we-are-doing */
'use strict';
/* modules under test: public/app/chart-draw-views.js · public/app/cap-books-overview.js · public/app/cap-books.js */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8').split('\r\n').join('\n');
const views = read('chart-draw-views.js'), ov = read('cap-books-overview.js'), books = read('cap-books.js');
const pick = (src, name) => { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, name); const end = (src === books ? /\n\}\n/ : /\n {0,2}\}\n/).exec(src.slice(at)); return src.slice(at, at + end.index + end[0].length); };
const ctx = { CBDraw: {}, tx: (s) => s };
vm.createContext(ctx);
vm.runInContext(views.split('\n').filter((l) => l.indexOf('CBDraw.dataSpan = function') >= 0).join('\n') + pick(ov, 'ovTrim') + pick(ov, 'ovFillWords') + 'this.api = { ovTrim, ovFillWords };', ctx);
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
const months = (values) => values.map((v, i) => ({ key: 'm' + i, value: v, line: null }));
ok('a one-month shop: 1 bar drawn, 11 left out, the sentence says what fills the rest', () => {
  const v = Array(11).fill(null).concat([120000]);
  const kept = ctx.api.ovTrim(months(v), v.map((x, i) => ({ i })));
  assert.strictEqual(kept.points.length, 1); assert.strictEqual(kept.rows.length, 1); assert.strictEqual(kept.hidden, 11); assert.strictEqual(kept.rows[0].i, 11);
  assert.ok(/fill in as each month closes/.test(ctx.api.ovFillWords(kept.hidden)));
});
ok('a full year is drawn whole, no sentence', () => {
  const kept = ctx.api.ovTrim(months(Array(12).fill(100)), Array(12).fill({}));
  assert.strictEqual(kept.points.length, 12); assert.strictEqual(kept.hidden, 0); assert.strictEqual(ctx.api.ovFillWords(0), '');
});
ok('a gap inside the stretch stays an empty tick; nothing at all stays as it was', () => {
  const v = [null, null, 5, 6, null, 7, null]; const kept = ctx.api.ovTrim(months(v), v.map(() => ({})));
  assert.strictEqual(kept.points.length, 4); assert.strictEqual(kept.points[2].value, null); assert.strictEqual(kept.hidden, 3);
  const none = ctx.api.ovTrim(months(Array(12).fill(null)), []); assert.strictEqual(none.points.length, 12); assert.strictEqual(none.hidden, 0);
});
ok('the three overview cards go through ovTrim', () => { assert.strictEqual((ov.match(/ovTrim\(/g) || []).length, 4 /* the definition + sales by period + sales by month + profit */); });
ok('the drill says "the newest N of M" over a cut list and is silent on a whole one', () => {
  const body = pick(books, 'bkDrillBody');
  assert.ok(/total > lines\.length && lines\.length/.test(body) && /data-testid="drill-cut-/.test(body));
  const c2 = { esc: (s) => String(s), escJs: (s) => String(s), tx: (s) => s, txf: (s, v) => s.replace('{shown}', v.shown).replace('{count}', v.count), txn: (a) => a, bkDate: (d) => d, bkMoney: (m) => String(m), bkDrillEntryNo: () => '', bkCarriedWords: () => '' };
  vm.createContext(c2); vm.runInContext(body + 'this.f = bkDrillBody;', c2);
  const lines = (n) => Array.from({ length: n }, (_, i) => ({ date: 'd', dr_minor: 1, what: 'w' + i }));
  assert.ok(/The newest 10 of 25 entries/.test(c2.f('4000', { lines: lines(10), total: 25 }, 'a', 'b', 'pl', 'P&L', null)));
  assert.ok(!/drill-cut-/.test(c2.f('4000', { lines: lines(4), total: 4 }, 'a', 'b', 'pl', 'P&L', null)));
});
console.log(pass + ' passed');
