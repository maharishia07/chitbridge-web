'use strict';
/* ACC-496 on SIT without a redeploy: the box's own Balance sheet data, the BRANCH's cap-books.js served in place of the box's file (route override, read-only).
   CALLED BY: node e2e/proof/acc496-bs-year.cjs --remote-ok <host> --base https://<host> --api https://<host> --server sit-au --as cbt-au-retail
   RED = the box's own file (column visible); GREEN = the branch file (column hidden). */
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs'); const { BASE, sleep } = L;
const local = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'app', 'cap-books.js'), 'utf8');
async function run(browser, shop, useBranch) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-AU', serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s.session); if (s.device) localStorage.setItem('cb_device_id', s.device); } catch (_) { /* none */ } }, { session: shop.session, device: shop.device });
  await L.guardContext(ctx, { writes: 0 });
  if (useBranch) await ctx.route(/\/app\/cap-books\.js(\?.*)?$/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: local }));
  const page = await ctx.newPage(); await page.goto(BASE + '/accounts.html#bs', { waitUntil: 'domcontentloaded' }); await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await sleep(3000);
  const r = await page.evaluate(() => { const th = [...document.querySelectorAll('[data-testid="bs-table"] th')].find((n) => /A year ago/.test(n.textContent)); const vis = !!th && getComputedStyle(th).display !== 'none'; const bal = /balances/.test(document.body.innerText); const tot = (document.querySelector('[data-testid="bs-total-le"]') || {}).innerText; return { yearColumnVisible: vis, balancesChip: bal, totalLE: tot }; });
  await ctx.close(); return r;
}
(async () => {
  const shop = await L.ownShop(); const browser = await L.playwright().chromium.launch({ channel: process.env.CB_PROOF_CHANNEL || undefined, args: ['--no-sandbox'] });
  const red = await run(browser, shop, false), green = await run(browser, shop, true);
  console.log('box file     :', JSON.stringify(red)); console.log('branch file  :', JSON.stringify(green));
  console.log(red.yearColumnVisible && !green.yearColumnVisible && green.balancesChip && red.totalLE === green.totalLE ? 'PASS ACC-496 year column: red (box) -> green (branch), same total' : 'FAIL ACC-496');
  await browser.close();
})().catch((e) => { console.error('FATAL ' + (e && e.stack || e)); process.exit(2); });
