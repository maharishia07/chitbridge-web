'use strict';
/* OWNS: a READ-ONLY SIT re-check of the circle P2s whose backlog text predates the 10-11 Dec builds (13 Dec 2026): ACC-501, ACC-494, ACC-495, ACC-496, ACC-498. Prints PASS/FAIL with the words on screen.
   CALLED BY: a lane by hand on a booked box: node e2e/proof/p2-recheck.cjs --remote-ok <host> --base https://<host> --api https://<host> --server sit-au --as cbt-au-retail --shots <dir>
   Writes are aborted by the proof pack's guard. A FAIL here is an open finding; a PASS closes it with this evidence. */
const fs = require('fs');
const L = require('./lib.cjs'); const { BASE, sleep } = L;
const SHOTS = L.arg('shots', ''); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const out = []; const say = (id, ok, what) => { out.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + id + ' · ' + what); };
async function open(browser, shop, hash) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-AU', serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s.session); if (s.device) localStorage.setItem('cb_device_id', s.device); } catch (_) { /* none */ } }, { session: shop.session, device: shop.device });
  await L.guardContext(ctx, { writes: 0 }); const page = await ctx.newPage();
  await page.goto(BASE + hash, { waitUntil: 'domcontentloaded', timeout: 45000 }); await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await sleep(3000);
  return { ctx, page };
}
const body = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
(async () => {
  const shop = await L.ownShop(); const browser = await L.playwright().chromium.launch({ channel: process.env.CB_PROOF_CHANNEL || undefined, args: ['--no-sandbox'] });
  for (const [name, hash] of [['daybook', '#daybook'], ['ledgers', '#ledgers']]) {
    const { ctx, page } = await open(browser, shop, '/accounts.html' + hash); const t = await body(page);
    say('ACC-501 ' + name, !/name not recorded/i.test(t) && !/Made by the owner/i.test(t), (t.match(/Made by[^.]{0,50}/) || ['no "Made by" for the owner'])[0]);
    await ctx.close();
  }
  { const { ctx, page } = await open(browser, shop, '/accounts.html#pl'); const t = await body(page);
    say('ACC-495 P&L by month/quarter + Chart', /By month|Month|Quarter/i.test(t) && (await page.evaluate(() => [...document.querySelectorAll('select')].some((s) => /Line/.test(s.innerText)))), 'By-month/quarter words: ' + /By month|Quarter/i.test(t));
    say('ACC-498 P&L Focus', (await page.locator('[data-testid*="focus"], [aria-label*="Focus"], [title*="ocus"]').count()) > 0, 'focus control count ' + (await page.locator('[data-testid*="focus"], [aria-label*="Focus"], [title*="ocus"]').count())); if (SHOTS) await page.screenshot({ path: SHOTS + '/p2-pl.png' }); await ctx.close(); }
  { const { ctx, page } = await open(browser, shop, '/accounts.html#bs'); const t = await body(page);
    say('ACC-496 BS Compare dropdown (no "Compare dates" button)', !/Compare dates/i.test(t) && (await page.evaluate(() => [...document.querySelectorAll('select')].some((s) => /year|month|compare/i.test(s.innerText)))), /Compare dates/i.test(t) ? 'still has the Compare dates button' : 'no Compare dates button');
    say('ACC-498 BS Focus', (await page.locator('[data-testid*="focus"], [aria-label*="Focus"], [title*="ocus"]').count()) > 0, 'focus control present'); if (SHOTS) await page.screenshot({ path: SHOTS + '/p2-bs.png' }); await ctx.close(); }
  { const { ctx, page } = await open(browser, shop, '/accounts.html#tb'); const t = await body(page);
    say('ACC-494 TB Compare month before / trend', /Month before|12-month trend/i.test(t) || (await page.evaluate(() => [...document.querySelectorAll('select option')].some((o) => /Month before|trend/i.test(o.text)))), 'compare options present'); if (SHOTS) await page.screenshot({ path: SHOTS + '/p2-tb.png' }); await ctx.close(); }
  await browser.close(); console.log(out.length + ' checks, ' + out.filter((x) => !x).length + ' failed');
})().catch((e) => { console.error('FATAL ' + (e && e.stack || e)); process.exit(2); });
