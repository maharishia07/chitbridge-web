'use strict';
// @type: e2e
/**
 * e2e/cw-readable-names.cjs — cold walk 29 Nov (sit-au, auditor), rows 7 and 8: "text you cannot read" at 390.
 *   7  a ledger name in a statement row (P&L, Balance sheet, Trial balance drill link .bk-dl) WRAPS at 390 and is never cut with an ellipsis while the figure column has room
 *   8  inside a client's books the header names the client: the chip (shell-working) shows the whole name, never a stub with only the cross, and the bar does not scroll sideways
 * Real parts, not copies: the statement style is read out of public/app/cap-books.js (bkStmtCss); the header is the real CBShell (public/shell-lab.html harness) with setWorking.
 * The left icon rail of an accounts page takes 64 px, so the work pane is 326 px at a 390 phone: the fixtures are drawn at that width.
 * Run: NODE_PATH=<dir with @playwright/test> node e2e/cw-readable-names.cjs   (CW_WEB=<another web tree> proves the old code fails). Browser: a SIT box or CI, one at a time.
 */
const path = require('path'), fs = require('fs');
const ROOT = process.env.CW_WEB || path.join(__dirname, '..');
const NAMES = ['Sales returns and allowances', 'Bank and merchant fees', 'Purchase returns and allowances', 'GST-free sales', 'Accounts payable - trade creditors'];
const CLIENT = 'Banksia Cafe Pty Ltd';
const SHOTS = process.env.CW_SHOTS || path.join(__dirname, 'shots');
let bad = 0;
const say = (ok, what, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + what + (ok ? '' : ' :: ' + info)); if (!ok) bad++; };

/** the real statement stylesheet, read out of the source */
function stmtCss() {
  const src = fs.readFileSync(path.join(ROOT, 'public', 'app', 'cap-books.js'), 'utf8');
  const at = src.indexOf('function bkStmtCss()');
  const from = src.indexOf("return '", at) + 8, to = src.indexOf("</style>'", from) + 8;
  return src.slice(from, to);
}
const fixture = () => '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;font:14px sans-serif">' +
  '<div id="pane" style="margin-left:64px;width:326px">' + stmtCss() +
  '<table class="bk-st"><thead><tr><th>Ledger</th><th class="num">This period</th></tr></thead><tbody>' +
  NAMES.map((n) => '<tr><td><span class="bk-ind"><button type="button" class="bk-dl"><span class="bk-code">4100 · </span>' + n + ' ▸</button></span></td><td class="num">-A$95.00</td></tr>').join('') +
  '</tbody></table></div></body>';

async function run() {
  const { chromium } = require('@playwright/test');
  const { serve } = require(path.join(ROOT, 'e2e', 'lib', 'serve.cjs'));
  const web = await serve(path.join(ROOT, 'public'));
  const b = await chromium.launch();
  fs.mkdirSync(SHOTS, { recursive: true });
  try {
    for (const vp of [{ w: 390, h: 844 }, { w: 1366, h: 768 }]) {
      const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, serviceWorkers: 'block' });
      /* ── 7 · statement rows ── */
      const pg = await ctx.newPage();
      await pg.setContent(fixture());
      const cut = await pg.evaluate(() => [...document.querySelectorAll('.bk-dl')].filter((e) => e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).textOverflow === 'ellipsis').map((e) => e.textContent.trim()));
      const room = await pg.evaluate(() => { const n = document.querySelector('.bk-st .num').getBoundingClientRect(), l = document.querySelector('.bk-dl').getBoundingClientRect(); return Math.round(n.left - l.right); });
      say(cut.length === 0, vp.w + ' · statement: no ledger name is cut (' + NAMES.length + ' names)', cut.join(' | '));
      say(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), vp.w + ' · statement: no sideways scroll', 'scrollWidth');
      if (vp.w === 390) say(room >= 0, '390 · statement: the name and the amount do not collide', 'gap ' + room);
      await pg.screenshot({ path: path.join(SHOTS, 'cw-statement-' + vp.w + '.png') });
      await pg.close();
      /* ── 8 · the header names the client ── */
      const pg2 = await ctx.newPage();
      await ctx.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
      await ctx.addInitScript(() => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', JSON.stringify({ token: 't', role: 'entity', name: 'Reed Audit Partners (Sit)', entity: 'Reed Audit Partners (Sit)' })); } catch (e) {} });
      await pg2.goto(web.url('/shell-lab.html?harness=1&mode=app&app=accounts'));
      await pg2.waitForSelector('[data-testid="cbshell"]', { timeout: 20000 });
      await pg2.evaluate(() => window.SHELL.ready);
      if (vp.w === 390) await pg2.evaluate(() => { document.querySelector('[data-testid="cbshell"]').style.width = '326px'; });
      await pg2.evaluate((name) => window.CBShell.setWorking(name), CLIENT);
      await pg2.waitForTimeout(300);
      const chip = await pg2.evaluate(() => {
        const c = document.querySelector('[data-testid="shell-working"]'), n = c && c.querySelector('b'), bar = document.querySelector('.cbsh-bar');
        if (!c) return null;
        const r = c.getBoundingClientRect(), nr = n.getBoundingClientRect();
        const wrapped = nr.height > parseFloat(getComputedStyle(n).lineHeight || 16) * 1.3;
        return { w: Math.round(r.width), cut: n.scrollWidth > n.clientWidth + 1 || (n.scrollHeight > n.clientHeight + 1), text: n.textContent, wrapped, barScroll: bar.scrollWidth - bar.clientWidth, docScroll: document.documentElement.scrollWidth - innerWidth, right: Math.round(r.right) };
      });
      say(!!chip, vp.w + ' · the client chip is drawn', 'missing');
      if (chip) {
        say(!chip.cut, vp.w + ' · the client name is whole inside its chip (not cut, not a stub)', JSON.stringify(chip));
        say(chip.w >= 90, vp.w + ' · the chip is at least 90 px wide', 'w=' + chip.w);
        say(chip.barScroll <= 1 && chip.docScroll <= 0, vp.w + ' · no sideways scroll in the bar or the page', JSON.stringify(chip));
      }
      await pg2.screenshot({ path: path.join(SHOTS, 'cw-header-' + vp.w + '.png'), clip: { x: 0, y: 0, width: vp.w, height: 120 } });
      await ctx.close();
    }
  } finally { await b.close(); web.close(); }
  console.log(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
}
run().catch((e) => { console.error(e); process.exit(1); });
