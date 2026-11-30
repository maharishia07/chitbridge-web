'use strict';
// @type: e2e
/* hint-fit.cjs - O21 (path check 2026-11-29): the ONE "Being finished" control (shell.js readyHintHTML / hintOne, class .cbsh-hint) must never run past the window.
 * On Finance Reports the door links in the Chits and Closed rows are figures; each carried the 58-100 px chip and the last ran 1309..1376 (live: 1287..1413) at 1366. A figure now carries the dot.
 * Real finance.html, real shell, session + /api stubbed (no network, nothing real touched), measured at 1366x768 and 390x844: >= 3 hints seen, every one inside the window, no sideways scroll.
 * Fails (exit 1) when the dot rule in shell.js is removed. Run: node e2e/hint-fit.cjs  (set CB_CHROME to a chrome.exe if Playwright has no browser) */
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const m = { count: 12, open: 5, overdue: 2, unread: 1, closed: 4, disputed: 0, clock: { oldest_age_days: 9, median_age_days: 3 } };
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
    const res = await p.evaluate(() => {
      const hs = [...document.querySelectorAll('.cbsh-hint')].map((e) => e.getBoundingClientRect());
      return { n: hs.length, max: hs.length ? Math.max(...hs.map((r) => r.right)) : 0, win: innerWidth, sw: document.documentElement.scrollWidth };
    });
    const ok = res.n >= 3 && res.max <= res.win && res.sw <= res.win;
    console.log('  ' + String(w).padEnd(5) + 'hints=' + res.n + ' rightmost=' + Math.round(res.max) + ' window=' + res.win + ' scrollWidth=' + res.sw + '  ' + (ok ? 'OK' : (bad++, 'FAILED')));
    await p.close();
  }
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
});
