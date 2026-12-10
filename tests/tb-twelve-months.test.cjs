'use strict';
/* ACC-471 / W6-24, W6-27 (7 Dec 2026): the Trial balance's 12-month trend, 12 months side by side, month before, and the colour by CONTEXT.
   Everything is the server's: months_minor, series, rise_good; the page only compares two of the server's figures for the arrow's direction.
   Run: node tests/tb-twelve-months.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const ctx = { BK: { tbCmp: 'trend' }, tx: (v) => v, esc: (v) => String(v), bkFig: () => '-', bkDrCr: (v) => 'D' + v, monthNames: () => ['Jan', 'Feb', 'Mar'], window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../public/app/cap-books-tbline.js', 'utf8'), ctx);
const kinds = { none: 'none', month: 'month_before', year: 'last_year', trend: 'trend12', side: 'side12', quarters: 'quarters' };
Object.keys(kinds).forEach((key) => { ctx.BK.tbCmp = key; assert.strictEqual(ctx.bkTbKind(), kinds[key], key); });
ctx.BK.tbCmp = 'trend';
const income = { code: '4010', cr_minor: 900, dr_minor: 0, rise_good: 1, months_minor: [-100, -400, -900] };
const cost = { code: '6010', dr_minor: 900, cr_minor: 0, rise_good: -1, months_minor: [100, 400, 900] };
const gst = { code: '2310', cr_minor: 50, dr_minor: 0, rise_good: 0, months_minor: [-10, -50] };
assert.strictEqual(ctx.bkTbTone(income), 'var(--ok-2)', 'income up is good');
assert.strictEqual(ctx.bkTbTone(cost), 'var(--red-i)', 'a cost going up is bad');
assert.strictEqual(ctx.bkTbTone(gst), 'var(--grey)', 'depends = grey');
assert.strictEqual(ctx.bkTbArrow(income), '▲');
assert.strictEqual(ctx.bkTbArrow({ rise_good: 1, dr_minor: 5, months_minor: [5] }), '–', 'one figure = no direction');
const reply = { series: [{ as_at: '2026-01-31' }, { as_at: '2026-02-28' }, { as_at: '2026-03-05' }] };
ctx.BK.tbCmp = 'side';
assert.deepStrictEqual(Array.from(ctx.bkTbExtraHeads(reply, { how: 'months' }), (h) => h.t), ['Jan', 'Feb', 'Mar'], 'one column per month');
ctx.BK.tbCmp = 'trend';
assert.strictEqual(ctx.bkTbExtraHeads(reply, { how: 'months' }).length, 2);
assert.strictEqual(ctx.bkTbExtraHeads(reply, { how: 'month' })[0].t, 'Month before');
assert.strictEqual(ctx.bkTbExtraHeads(reply, { how: 'year' })[0].t, 'Last year');
ctx.BK.tbCmp = 'quarters';
assert.deepStrictEqual(Array.from(ctx.bkTbExtraHeads(reply, { how: 'quarters' }), (h) => h.t), ['Jan', 'Feb', 'Mar'], 'quarters: one column per series entry');
const qreply = { series: [{ as_at: '2026-01-31' }, { as_at: '2026-02-20', to_date: true }, { as_at: '2026-03-31', future: true }] };
assert.deepStrictEqual(Array.from(ctx.bkTbExtraHeads(qreply, { how: 'quarters' }), (h) => h.t), ['Jan', 'Feb to date', 'Mar'], 'the running quarter says "to date" (W6-09)');
assert(!/D/.test(ctx.bkTbMonthCells({ dr_minor: 1, rise_good: 1, months_minor: [5, 6, null] }, qreply, { how: 'quarters' }, 'NZD').split('</td>')[2]), 'a quarter not begun is an empty cell, never a figure');
ctx.BK.tbCmp = 'side';
const cells = ctx.bkTbMonthCells({ dr_minor: 1, rise_good: 1, months_minor: [null, 5, 7] }, reply, { how: 'months' }, 'NZD');
assert(cells.includes('-') && cells.includes('D5') && cells.includes('D7'), 'before the books blank, then the figures');
assert(ctx.bkTbLegend().includes('data-testid="tb-legend"'), 'the legend names the colours');
const books = fs.readFileSync(__dirname + '/../public/app/cap-books.js', 'utf8');
assert(books.includes('compare: bkTbKind()') && books.includes('bkTbLegend()') && books.includes('bkTbMonthCells('), 'bkTB asks for the compare kind and draws the 12 months + legend');
console.log('  ok  Trial balance: 12 months, side by side, month before, context colour');
