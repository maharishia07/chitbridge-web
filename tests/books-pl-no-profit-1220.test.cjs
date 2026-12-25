// @guard
/* tests/books-pl-no-profit-1220.test.cjs — BOOKS-TAX row 74 (PF-6): the P&L page never turns a missing profit figure into "Profit 0.00".
 * HAND: the server answers profit_minor 600000 → "Profit" with 6,000.00; -500 → "Loss" 5.00; profit_minor null (or absent, or a string) → NO lead line and NO bottom row: the page says nothing rather than a zero it never read.
 * GUARD: P74_MUTATE=lead|row restores the old Number(reply.profit_minor) reading and goes red.
 * CI / a booked box only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let cap = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8').replace(/\r\n/g, '\n');
const M = process.env.P74_MUTATE || '';
if (M === 'lead') cap = cap.replace("var profit = reply.profit_minor; if (typeof profit !== 'number') return ''; /* BOOKS-TAX row 74: no figure = no line, never 'Profit 0.00' */", 'var profit = Number(reply.profit_minor);');
if (M === 'row') cap = cap.replace("if (!BK_PL_FOOT_ON || typeof reply.profit_minor !== 'number') return ''; /* row 74: the same, no figure = no row */\n  var profit = reply.profit_minor;", "if (!BK_PL_FOOT_ON) return '';\n  var profit = Number(reply.profit_minor);");
const NL = '\n';
const fn = (name) => { const at = cap.indexOf('function ' + name + '('); assert.ok(at >= 0, name); return cap.slice(at, cap.indexOf(NL + '}' + NL, at) + 2); };
const ctx = { BK_PL_FOOT_ON: true, esc: String, tx: (s) => s, bkMoney: (m) => 'M' + m, bkFig: (m) => 'F' + m, bkChangePct: (b) => (b == null ? '' : 'P' + b), bkSharePct: (b) => (b == null ? '' : 'P' + b),
  bkResultHTML: (id, word, money) => id + '|' + word + '|' + money, bkStRow: (cls, label, cells) => cls + '|' + label + '|' + cells.map((c) => c.v).join(',') };
vm.createContext(ctx); vm.runInContext(fn('bkProfitWord') + fn('bkProfitShown') + fn('bkPlLeadHTML') + fn('bkPlProfitRow') + fn('bkResultRowTag') + fn('bkResultIsRow'), ctx);
let n = 0; const ok = (name, f) => { f(); n++; console.log('  ok   ' + name); };
ok('a profit and a loss still read as before', () => {
  assert.ok(ctx.bkPlLeadHTML({ profit_minor: 600000 }, null, 'AUD').startsWith('pl-profit|Profit|M600000'));
  assert.ok(ctx.bkPlLeadHTML({ profit_minor: -500 }, null, 'AUD').startsWith('pl-profit|Loss|M500'));
  assert.strictEqual(ctx.bkPlProfitRow({ profit_minor: 600000 }, null, 'AUD'), 'bk-tot|Profit|F600000,');
  assert.strictEqual(ctx.bkPlProfitRow({ profit_minor: -500 }, null, 'AUD'), 'bk-tot|Loss|F500,');
});
ok('a genuine nil profit (0) is a real figure and is shown', () => {
  assert.ok(ctx.bkPlLeadHTML({ profit_minor: 0 }, null, 'AUD').startsWith('pl-profit|Profit|M0'));
});
ok('no profit figure (null, absent, a string): no lead line and no bottom row, never "Profit 0.00"', () => {
  [{ profit_minor: null }, {}, { profit_minor: '600000' }].forEach((reply) => {
    assert.strictEqual(ctx.bkPlLeadHTML(reply, null, 'AUD'), '');
    assert.strictEqual(ctx.bkPlProfitRow(reply, null, 'AUD'), '');
  });
});
console.log(n + ' passed');
