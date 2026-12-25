/* walk-list-figure-edge.cjs — LW25-18 (Athi 25 Dec: "amount is not right aligned", the firm's Months, Profit column).
 * A figure column is as wide as its widest figure WITH the room the painted cell takes (.cbl-figure): no amount runs past the cell's right padding, and every
 * amount of a column ends on one edge. Drawn by CBList on a blank page served from public/ (no server, no data). RED before the fix: the probe measured the
 * cell without .cbl-figure, so each figure column was up to 10 px short.
 * Run: NODE_PATH=e2e/node_modules node e2e/walk-list-figure-edge.cjs
 * CARD 29-qa-test-tooling-ux-locale-and-design-system/list-control */
'use strict';
const { chromium } = require('@playwright/test');
const { serve } = require('./lib/serve.cjs');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const PARTS = ['list-ctl-css.js', 'list-ctl-click.js', 'list-ctl-wire.js', 'list-ctl.js'];

(async () => {
  const S = await serve();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const width of [1366, 1138]) {
      const context = await browser.newContext({ viewport: { width, height: 768 } }), page = await context.newPage();
      await page.goto(S.url('/list-lab.html'), { waitUntil: 'load' });
      await page.evaluate(async (parts) => {
        document.body.innerHTML = '<div id="edge" style="width:100%"></div>';
        for (const part of parts) {
          if (window.CBList) break;
          await new Promise((done, failed) => { const s = document.createElement('script'); s.src = '/app/' + part; s.onload = done; s.onerror = failed; document.head.appendChild(s); });
        }
        const amounts = ['A$1,234,567.89', '-A$8,101.36', 'A$51,088.43', 'A$999,999,999.00', 'A$0.00'];
        window.CBList.mount(document.getElementById('edge'), {
          key: 'figure-edge', rows: amounts.map((amount, at) => ({ month: 'Month ' + (at + 1), words: 'Closed by the owner', profit: amount })),
          columns: [
            { key: 'month', label: 'Month', cell: (row) => row.month },
            { key: 'words', label: 'State', cell: (row) => row.words },
            { key: 'profit', label: 'Profit', money: true, cell: (row) => row.profit },
            { key: 'again', label: 'Tax', num: true, cell: (row) => row.profit }
          ]
        });
      }, PARTS);
      await page.waitForTimeout(800);
      const cells = await page.evaluate(() => Array.from(document.querySelectorAll('#edge .cbl-cell.fig.cbl-figure')).map((cell) => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        const box = cell.getBoundingClientRect(), text = range.getBoundingClientRect(), style = getComputedStyle(cell);
        return { words: cell.textContent.trim(), column: Math.round(box.left), edge: Math.round(text.right * 10) / 10, room: Math.round((box.right - parseFloat(style.paddingRight)) * 10) / 10, textLeft: text.left, inner: box.left + parseFloat(style.paddingLeft) };
      }));
      ok(cells.length === 10, width + ': the ten amounts are drawn as figure cells (' + cells.length + ')');
      const over = cells.filter((c) => c.edge > c.room + 0.6);
      ok(over.length === 0, width + ': no amount runs past its cell (' + over.map((c) => c.words + ' by ' + (c.edge - c.room).toFixed(1) + ' px').join(', ') + ')');
      const columns = {};
      cells.forEach((c) => { (columns[c.column] = columns[c.column] || []).push(c.edge); });
      const spread = Object.keys(columns).map((k) => Math.max(...columns[k]) - Math.min(...columns[k]));
      ok(spread.length === 2 && spread.every((s) => s <= 0.6), width + ': the amounts of each column end on one edge (spread ' + spread.map((s) => s.toFixed(1)).join(', ') + ' px)');
      await context.close();
    }
  } finally {
    await browser.close();
    S.close();
  }
  console.log('walk-list-figure-edge: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
