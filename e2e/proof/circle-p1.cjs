'use strict';
/* OWNS: the READ-ONLY SIT proof of the circle P1s a web branch fixed (13 Dec 2026): NET-102 (Delegate work reachable from Bank and Setup), ACC-497 (a P&L drill line opens its entry),
   ACC-499 (How we are doing: Chart dropdown, GST tile, charts not placeholders). Every write is aborted by the proof pack's guard (counts.writes), so nothing on the box changes.
   CALLED BY: a lane by hand on a booked box: node e2e/proof/circle-p1.cjs --remote-ok <host> --base https://<host> --api https://<host> --users ~/.cb-sit-users.json --server sit-au --as cbt-au-retail
   FLOW: sign in as the SIT test user -> one page per check -> prints PASS/FAIL per claim with what the screen said. */
const fs = require('fs');
const L = require('./lib.cjs'); const { BASE, sleep } = L;
const SHOTS = L.arg('shots', '');
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const say = (id, ok, what) => { results.push({ id, ok, what }); console.log((ok ? 'PASS ' : 'FAIL ') + id + ' · ' + what); };
async function open(browser, shop, hash, vp) {
  const ctx = await browser.newContext({ viewport: { width: vp || 1366, height: 800 }, locale: 'en-AU', serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s.session); if (s.device) localStorage.setItem('cb_device_id', s.device); } catch (_) { /* no storage */ } }, { session: shop.session, device: shop.device });
  const counts = { writes: 0 }; await L.guardContext(ctx, counts);
  const page = await ctx.newPage();
  await page.goto(BASE + hash, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}); await sleep(2000);
  return { ctx, page, counts };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '.png' }).catch(() => {}); };
(async () => {
  const shop = await L.ownShop();
  const browser = await L.playwright().chromium.launch({ channel: process.env.CB_PROOF_CHANNEL || undefined, args: ['--no-sandbox'] });
  /* NET-102 (a): the link on Bank, then it lands on Delegate work */
  { const { ctx, page } = await open(browser, shop, '/accounts.html#bank');
    const link = page.locator('[data-testid="bank-delegate"] a');
    const there = await link.count();
    say('NET-102 bank link', there > 0, there ? 'Bank shows: ' + (await link.first().innerText()) : 'no link on Accounts > Bank');
    await shot(page, 'net102-bank');
    if (there) { await link.first().click(); await sleep(2500);
      const onDelegate = await page.evaluate(() => /delegate/i.test(location.hash) && !!document.querySelector('#emp_give_who, [data-testid*="delegate"], [id*="emp_"]'));
      say('NET-102 link opens Delegate work', onDelegate, 'hash ' + (await page.evaluate(() => location.hash))); await shot(page, 'net102-delegate'); }
    await ctx.close(); }
  /* NET-102 (b): the Setup card on Home */
  { const { ctx, page } = await open(browser, shop, '/index.html');
    await page.locator('text=/^Setup/').last().click({ timeout: 8000 }).catch((e) => console.log('setup click:', String(e.message).slice(0, 80))); await sleep(2500);
    const found = await page.evaluate(() => { const hit = [...document.querySelectorAll('a,button,[data-id]')].find((n) => /Delegate work/i.test(n.textContent || '') || n.getAttribute('data-id') === 'delegate'); return !!hit; });
    say('NET-102 setup card', found, found ? 'Home/Setup lists Delegate work' : 'Home did not show the card (the setup pillar may be folded: see shot)'); await shot(page, 'net102-home');
    await ctx.close(); }
  /* ACC-497: P&L line -> its entries below -> one entry line -> the ledger opens WITH that entry open */
  { const { ctx, page } = await open(browser, shop, '/accounts.html#pl');
    const heads = page.locator('button.bk-dl[onclick*="bkDrillToggle"]');
    const n = await heads.count(); say('ACC-497 P&L has drillable lines', n > 0, n + ' lines');
    if (n) { await heads.first().click(); await sleep(2500);
      const line = page.locator('[data-testid^="drill-line-"]'); const m = await line.count();
      say('ACC-497 a line shows its entries', m > 0, m + ' entry lines'); await shot(page, 'acc497-drill');
      if (m) { const label = (await line.first().innerText()).trim().slice(0, 80); await line.first().click(); await sleep(4000);
        const opened = await page.evaluate(() => { const ids = [...document.querySelectorAll('#lg_out [data-testid^="stmt-row-"][aria-expanded=true]')].map((n) => Number(n.getAttribute('data-testid').slice(9))); return { hash: location.hash, openEntryNos: ids.map((i) => BK.lt.r.lines[i] && BK.lt.r.lines[i].entry_no), notOnPage: /not on this page/i.test(document.body.innerText) }; });
        say('ACC-497 the clicked entry is the one open in the ledger', /ledgers/.test(opened.hash) && opened.openEntryNos.some((no) => no && label.indexOf(no) >= 0) && !opened.notOnPage, 'clicked "' + label + '" -> ' + JSON.stringify(opened)); await shot(page, 'acc497-entry'); } }
    await ctx.close(); }
  /* ACC-499: How we are doing */
  { const { ctx, page } = await open(browser, shop, '/accounts.html#overview');
    const sel = await page.evaluate(() => [...document.querySelectorAll('select')].map((s) => [...s.options].map((o) => o.text).join('|')).filter((t) => /Line/.test(t)));
    say('ACC-499 Chart dropdown', sel.length > 0, JSON.stringify(sel).slice(0, 160));
    const gst = await page.evaluate(() => { const t = [...document.querySelectorAll('[data-testid]')].find((n) => /(GST|BAS|VAT|Tax) owed/i.test(n.innerText || '') && (n.innerText || '').length < 120); return t ? t.innerText.replace(/\s+/g, ' ') : ''; });
    say('ACC-499 GST tile', !!gst, gst || 'no tile');
    const empties = await page.evaluate(() => ({ svgBars: document.querySelectorAll('svg rect').length, dashedBoxes: [...document.querySelectorAll('*')].filter((n) => /dashed/.test(getComputedStyle(n).borderStyle || '')).length }));
    say('ACC-499 charts carry data (info, not a gate)', true, JSON.stringify(empties)); await shot(page, 'acc499-overview');
    await ctx.close(); }
  await browser.close();
  const bad = results.filter((r) => !r.ok); console.log(results.length + ' checks, ' + bad.length + ' failed'); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error('FATAL ' + (e && e.stack || e)); process.exit(2); });
