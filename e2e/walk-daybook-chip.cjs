#!/usr/bin/env node
/* walk-daybook-chip.cjs — the Day book's "What" cell keeps everything inside its column, with a firm name of 60 letters.
 * OWNS      the measure: at the column widths the list gives at 1138 (162 px) and 1366 (292 px), and in the phone's line (330 px of a 390 window), no piece of the cell reaches past it.
 * REUSE     the real renderer (cap-daybook-view.js CBDayRows.options) and the real sheet (cap-daybook.css) on public/; the entry is made up, nothing is read from an api.
 * CARD      14-accounting/books
 * Run:      node e2e/walk-daybook-chip.cjs   (walk shards; never on the owner's laptop) */
'use strict';
const { chromium } = require('@playwright/test');
const { serve } = require('./lib/serve.cjs');
const NAME = 'Coolabah and Daughters Ledger Advisers of the Northern Rivers'.slice(0, 60);
let fail = 0;
const ok = (c, m) => { console.log((c ? '  ok  ' : '  XX  ') + m); if (!c) fail++; };

(async () => {
  const S = await serve(), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1138, height: 700 } });
  await p.goto(S.url('/list-lab.html'));
  for (const [width, oneRow] of [[162, true], [292, true], [330, false]]) {
    const cut = await p.evaluate(async ({ width, oneRow, NAME }) => {
      window.bookForm = () => true;
      window.BK = { dv: { r: { total: 1 } } };
      Object.assign(window, { bkDec: () => 2, tx: (w) => w, esc: (t) => String(t), dayBookRowWords: (e) => e.what, dayBookSideLines: () => ({ line: null, count: 0 }), bkPostedByText: () => 'Made by ' + NAME, CBBooksActing: { madeByWho: () => NAME + ' (adviser)', isShopName: () => false } });
      if (!window.CBDayRows) {
        await new Promise((res, rej) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/app/cap-daybook.css'; l.onload = res; l.onerror = rej; document.head.appendChild(l); });
        await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/app/cap-daybook-view.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      }
      const entry = { entry_no: 'MJ/2026-27/000151', what: 'Bank statement 17 Dec 2026: PUMPHOUSE CARD PURCHASE', lines: [], posted_by: { name: NAME, firm: NAME, role: 'adviser' } };
      const what = window.CBDayRows.options({ key: 'daybook', columns: [{ key: 'date' }, { key: 'desc' }], group: { by: () => [] } }, 'AUD').columns[1];
      const html = oneRow ? what.cell(entry) : '<span class="dbv-d">' + entry.what + '</span> <span class="dbv-by" data-testid="db-made-by">' + NAME + ' (adviser)</span>';
      const before = oneRow ? '<div class="cbl-cell">17 Dec</div>' : '';
      document.body.innerHTML = '<div id="bk_dvlist"><div class="cbl-row" style="display:grid;grid-template-columns:' + (oneRow ? '104px ' : '') + width + 'px 135px">' + before + '<div class="cbl-cell" id="cell" style="min-width:0">' + html + '</div><div class="cbl-cell">and 1 more</div></div></div>';
      const edge = document.getElementById('cell').getBoundingClientRect().right;
      return [...document.querySelectorAll('#cell *')].filter((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > edge + 0.5).map((e) => (e.className || e.tagName) + ' +' + Math.round(e.getBoundingClientRect().right - edge));
    }, { width, oneRow, NAME });
    ok(cut.length === 0, 'a ' + width + ' px "What" keeps a 60 letter firm name inside it' + (cut.length ? ': ' + cut.join(', ') : ''));
  }
  await b.close(); S.close();
  console.log(fail ? 'walk-daybook-chip: ' + fail + ' failure(s)' : 'walk-daybook-chip: all ok');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  XX  ' + e.message.split('\n')[0]); process.exit(1); });
