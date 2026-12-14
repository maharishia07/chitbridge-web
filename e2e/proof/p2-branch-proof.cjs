'use strict';
/* ACC-498 (Focus on Tax close & pay) and ACC-496 (no lone year-ago date in the as-at line) on SIT without a redeploy: the box's data, the BRANCH's files served over the box's own (route override, read-only).
   CALLED BY: node e2e/proof/p2-branch-proof.cjs --remote-ok <host> --base https://<host> --api https://<host> --server sit-au --as cbt-au-retail   RED = the box's files, GREEN = the branch's. */
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs'); const { BASE, sleep } = L;
const app = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'app', f), 'utf8');
const FILES = ['cap-books.js', 'cap-books-focus.js'].map((f) => [new RegExp('/app/' + f.replace('.', '\\.') + '(\\?.*)?$'), app(f)]);
async function run(browser, shop, hash, useBranch) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-AU', serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s.session); if (s.device) localStorage.setItem('cb_device_id', s.device); } catch (_) { /* none */ } }, { session: shop.session, device: shop.device });
  await L.guardContext(ctx, { writes: 0 });
  if (useBranch) for (const [re, body] of FILES) await ctx.route(re, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body }));
  const page = await ctx.newPage(); await page.goto(BASE + '/accounts.html' + hash, { waitUntil: 'domcontentloaded' }); await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await sleep(3500);
  const r = await page.evaluate(() => ({ focusControls: document.querySelectorAll('[data-testid*="focus"], [aria-label*="Focus"], [title*="ocus"]').length, range: ((document.querySelector('[data-testid="bs-table"]') || {}).closest ? document.body.innerText.match(/as at [^\n]*/) || [''] : [''])[0] }));
  await ctx.close(); return r;
}
(async () => {
  const shop = await L.ownShop(); const browser = await L.playwright().chromium.launch({ channel: process.env.CB_PROOF_CHANNEL || undefined, args: ['--no-sandbox'] });
  const g = { red: await run(browser, shop, '#gstclose', false), green: await run(browser, shop, '#gstclose', true) };
  console.log('ACC-498 Tax close & pay focus controls: box', g.red.focusControls, '-> branch', g.green.focusControls, g.red.focusControls < g.green.focusControls ? 'PASS' : 'FAIL');
  const b = { red: await run(browser, shop, '#bs', false), green: await run(browser, shop, '#bs', true) };
  console.log('ACC-496 as-at line: box "' + b.red.range + '" -> branch "' + b.green.range + '"');
  await browser.close();
})().catch((e) => { console.error('FATAL ' + (e && e.stack || e)); process.exit(2); });
