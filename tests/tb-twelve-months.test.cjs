'use strict';
/* ACC-471 / W6-24, W6-27 (7 Dec 2026): the Trial balance's 12-month trend, 12 months side by side, month before, and the colour by CONTEXT.
   Everything is the server's: months_minor, series, rise_good; the page only compares two of the server's figures for the arrow's direction.
   Run: node tests/tb-twelve-months.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const ctx = { BK: { tbCmp: 'trend' }, tx: (v) => v, esc: (v) => String(v), bkFig: () => '-', bkDrCr: (v) => 'D' + v, monthNames: () => ['Jan', 'Feb', 'Mar'], window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../public/app/ui-money.js', 'utf8') + '\nthis.CBUiMoney = CBUiMoney;', ctx); /* the CSV money cell reads the one minor-unit text helper, as on the page */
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
const tbLineSrc = fs.readFileSync(__dirname + '/../public/app/cap-books-tbline.js', 'utf8'); /* the legend call moved into bkTbFoot, in the line's own file */
assert(books.includes('compare: bkTbKind()') && tbLineSrc.includes('bkTbLegend()') && books.includes('bkTbMonthCells('), 'bkTB asks for the compare kind and draws the 12 months + legend');
// Export (W6-26): the CSV carries the server's figures as plain decimals through the page's ONE cell writer; the pick saves through the ONE saver
const saved = [];
Object.assign(ctx, { bkDec: () => 2, bkCsvCell: (v) => '[' + v + ']', bkSaveCsv: (name, text) => saved.push([name, text]), bkToday: () => '2026-12-10', bkMountAttribute: () => '', BK: { tbCmp: 'year', tbShowOnly: 'all', tbLast: null } });
const tb = { currency: 'NZD', as_at: '2026-12-10', compare: { how: 'year' }, total_dr_minor: 1050, total_cr_minor: 1050, rows: [{ code: '1010', name: 'Bank', dr_minor: 1050, cr_minor: 0, prior_net_minor: 500, change_minor: 550, change_bp: 11000 }] };
const csv = ctx.bkTbCsv(tb);
assert(csv.startsWith('[code],[ledger],[debit],[credit],[Last year],[Change],[%]\r\n'), 'heads: the four columns and what the compare drew');
assert(csv.includes('[1010],[Bank],[10.50],[0.00],[5.00],[5.50],[110]'), 'money as plain decimals from the server\'s minor units');
assert(csv.includes('[Total],[10.50],[10.50]'), 'the totals are the server\'s');
assert(ctx.bkTbExportHTML().includes('data-testid="tb-export"') && ctx.bkTbExportHTML().includes('value="csv"') && ctx.bkTbExportHTML().includes('value="pdf"'), 'Export offers CSV and PDF');
ctx.BK.tbLast = tb;
ctx.bkTbExport({ value: 'csv' });
assert.strictEqual(saved.length, 1, 'the pick saves one file through the one saver');
assert.strictEqual(saved[0][0], 'trial-balance-2026-12-10.csv');
console.log('  ok  Trial balance: 12 months, side by side, month before, context colour, export');
