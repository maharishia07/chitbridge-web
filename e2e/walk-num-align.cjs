'use strict';
// @type: e2e
/* walk-num-align.cjs - AW-1222-01 (finding of 22 Dec: "in the reports section the alignment of the numbers is not perfect"): the stored layout guard.
 * In every figure column of Finance > Reports (the shared CBList figure cell, list-ctl-css.js), the right edge of the NUMBER (a Range over its own text, the trailing
 * "Being finished" marker is not in it) is equal within 1 px for every row, with and without a marker (a phone card at 390 has no shared column across cards, so a figure there is compared with the cards' figures of its own kind, link or plain: the marker takes no width, so a figure with one sits where one without does; every figure has the same digit count here); one weight + size; tabular numerals.
 * Same stub harness as hint-fit.cjs: real finance.html + real shell, session and /api stubbed, nothing real touched; 1366x768 and 390x844.
 * Fails (exit 1) when the reserved marker slot or the tabular/right rule in list-ctl-css.js, or the shared .fm-v/.fm-n weight in finance.html, is removed.
 * Run on CI or a booked box (never the laptop): node e2e/walk-num-align.cjs  (CB_CHROME = a chrome.exe if Playwright has no browser) - it leaves e2e/shots/num-align-reports-<width>.png */
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const m = { count: 7, open: 5, overdue: 0, unread: 1, closed: 4, disputed: 0, clock: { oldest_age_days: 9, median_age_days: 3 } };
const tok = 'x.' + Buffer.from(JSON.stringify({ identity_id: 'shop1', exp: 4e9, parent_entity_id: 'shop1' })).toString('base64url') + '.y';
let bad = 0;
const srv = http.createServer((q, r) => {
  const f = path.join(PUB, q.url.split('?')[0]);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
srv.listen(0, async () => {
  const port = srv.address().port;
  const b = await chromium.launch(process.env.CB_CHROME ? { executablePath: process.env.CB_CHROME, headless: true } : {});
  for (const [w, h] of [[1366, 768], [390, 844]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.addInitScript((t) => localStorage.setItem('cb_sess', JSON.stringify({ token: t, entity: 'Test shop' })), tok);
    await p.route('**/api/**', (rt) => rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(rt.request().url().includes('folders/mis') ? { all: m, received: m, sent: m } : {}) }));
    await p.goto('http://localhost:' + port + '/finance.html#/reports'); await p.waitForTimeout(3500);
    /* the fixture must carry marked rows: where this page's manifest did not mark the door links of the Documents and Closed rows, add the one shell marker (the same markup as shell.js readyHintHTML, dot form) to them, so figures with and without a marker are always both measured */
    await p.evaluate(() => {
      for (const key of ['count', 'closed']) for (const col of ['all', 'received', 'sent']) {
        const link = document.querySelector('[data-testid="fm-' + key + '-' + col + '"]');
        if (link && !link.querySelector('.cbsh-hint')) link.insertAdjacentHTML('beforeend', '<span class="cbsh-hint dot" data-ready="no" role="img" aria-label="Being finished" title="Being finished"></span>');
      }
    });
    const res = await p.evaluate(() => {
      const cols = {};
      document.querySelectorAll('.cbl-cell.fig').forEach((cell) => {
        const tag = cell.querySelector('[data-testid^="fm-"]');
        if (!tag) return;
        const id = tag.getAttribute('data-testid');
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        let t = walker.nextNode();
        while (t && !/\d/.test(t.data)) t = walker.nextNode();
        if (!t) return;
        const range = document.createRange(); range.selectNodeContents(t);
        const st = getComputedStyle(t.parentElement), col = id.split('-').pop() + (window.innerWidth < 621 ? '-' + tag.tagName.toLowerCase() : '');
        (cols[col] = cols[col] || []).push({ id, right: range.getBoundingClientRect().right, marker: !!cell.querySelector('.cbsh-hint'), dbg: [cell.getBoundingClientRect().left, cell.getBoundingClientRect().right, getComputedStyle(cell).paddingRight, getComputedStyle(cell).paddingLeft, getComputedStyle(cell).display, tag.tagName].join('/'), ink: st.fontWeight + '|' + st.fontSize, nums: st.fontVariantNumeric });
      });
      return { cols, win: innerWidth, sw: document.documentElement.scrollWidth };
    });
    const names = Object.keys(res.cols);
    let markers = 0, rows = 0;
    for (const c of names) {
      const list = res.cols[c]; rows += list.length; markers += list.filter((x) => x.marker).length;
      const spread = Math.max(...list.map((x) => x.right)) - Math.min(...list.map((x) => x.right));
      const sameInk = new Set(list.map((x) => x.ink)).size === 1;
      const ok = spread <= 1 && sameInk && list.every((x) => /tabular/.test(x.nums));
      console.log('  ' + String(w).padEnd(5) + c.padEnd(9) + 'figures=' + list.length + ' right-edge spread=' + spread.toFixed(2) + 'px one weight+size=' + sameInk + '  ' + (ok ? 'OK' : (bad++, 'FAILED ' + list.map((x) => x.id.replace(/^fm-/, '') + '@' + x.right.toFixed(1) + (x.marker ? '*' : '') + '[' + x.dbg + ']').join(' '))));
    }
    const ok2 = names.length >= 3 && rows >= 18 && markers >= 3 && res.sw <= res.win;
    console.log('  ' + String(w).padEnd(5) + 'columns=' + names.length + ' figures=' + rows + ' with-marker=' + markers + ' scrollWidth=' + res.sw + '/' + res.win + '  ' + (ok2 ? 'OK' : (bad++, 'FAILED (too few figures or markers read, or sideways scroll)')));
    fs.mkdirSync(path.join(ROOT, 'e2e', 'shots'), { recursive: true });
    await p.screenshot({ path: path.join(ROOT, 'e2e', 'shots', 'num-align-reports-' + w + '.png'), fullPage: true });
    await p.close();
  }
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
});
