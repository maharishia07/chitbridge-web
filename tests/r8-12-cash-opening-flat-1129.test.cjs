'use strict';
/* R8-12: the Cash opening row (Opening, cash drawer, bank, in transit) is drawn by fcPaintTop even when the series is flat (the chart is skipped).
   RENDERS the real functions in a vm (a source regex passed while the row was missing on sit-au, 29 Nov). Fails when the move is undone. Run: node tests/r8-12-cash-opening-flat-1129.test.cjs */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-finance-cash.js'), 'utf8').replace(/\r\n/g, '\n');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const cut = (from, to) => { const a = src.indexOf(from); assert(a >= 0, 'missing ' + from); const b = src.indexOf(to, a + 1); assert(b > a, 'missing end ' + to); return src.slice(a, b); };
const NL = String.fromCharCode(10);
const code = [cut('function fcBal(', '/** the places'), cut('function fcWhere(', '/** the figure that leads'), cut('function fcHeadlineNote(', NL + '}' + NL) + NL + '}', cut('function fcWordsHtml', 'function fcPaintTop'), cut('function fcPaintTop', '/** the chart is drawn'), cut('function fcPaintChart', 'window.addEventListener')].join(NL);
function paint(series) {
  const el = { innerHTML: '' }, box = { innerHTML: '', style: {}, clientWidth: 640 };
  const ctx = { cashState: { state: 'ready', days: 7, r: { currency: 'AUD', drawer_minor: 8400, bank_minor: 2136100, in_transit: [{ role: 'card', name: 'Card and EFTPOS settlements', balance_minor: 92400 }], headline_includes: [], words: 'You stay above zero.', series } },
    document: { getElementById: (id) => (id === 'fc_top' ? el : box) }, tx: (s) => s, txn: (a) => a, esc: (s) => String(s), bkMoney: (m) => 'A$' + (m / 100).toFixed(2), packWord: () => 'Bank', fcDays() {}, fcChart: () => '<svg data-testid="fc-opening">Today</svg>' };
  ctx.CBMoney = require('../public/engine/money.js'); vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public/app/ui-money.js'), 'utf8'), ctx); /* the page's CBUiMoney, which the flat test reads */ vm.runInContext(code, ctx); vm.runInContext('fcPaintTop()', ctx);
  return el.innerHTML;
}
const count = (h, t) => h.split('data-testid="' + t + '"').length - 1;
const flat = paint([{ balance_minor: 2122700 }, { balance_minor: 2122700 }]);
ok(count(flat, 'fc-opening-row') === 1 && count(flat, 'fc-drawer') === 1 && count(flat, 'fc-bank') === 1 && count(flat, 'fc-transit-card') === 1, 'flat series: the opening row, drawer, bank and card in transit are on the screen once');
ok(/A\$84\.00/.test(flat) && /A\$21361\.00/.test(flat), 'flat series: carries the server drawer and bank figures');
const moving = paint([{ balance_minor: 2122700 }, { balance_minor: 2000000 }]);
ok(count(moving, 'fc-opening-row') === 1, 'moving series: the row is still drawn exactly once (not also inside the chart)');
ok(cut('function fcChart(', 'function fcNext').indexOf('fcWhere(') < 0, 'fcChart no longer calls fcWhere (one place draws the row)');
console.log(n + ' checks passed');
