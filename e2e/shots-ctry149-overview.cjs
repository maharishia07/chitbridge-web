'use strict';
/* CTRY-149: the Books overview "BAS owed" tile with the pack's own GST line ("GST 1A − 1B", cap-books-overview.js gstTile), on a booked SIT box, against the box's REAL api.
   Run inside the playwright image on the box (host network): BASE=https://<box> TOKEN=<test seat token> (a token is bound to its x-device-id: DEVICE, default the seeding script's sitfull-device-0001) NAME=<shop name> BRIDGE=<bridge id> OUT=<dir> node shots-ctry149-overview.cjs
   Own AU test shop only (@test.chitbridge). Prints the tile's text; shots at 1366 and 390. */
const { chromium } = require('@playwright/test');
const { BASE, TOKEN, NAME, BRIDGE, OUT = '.' } = process.env;
(async () => {
  const browser = await chromium.launch();
  for (const [width, height] of [[1366, 768], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, locale: 'en-AU', timezoneId: 'Australia/Sydney' });
    const sess = { token: TOKEN, role: 'entity', name: NAME, entity: NAME, bridgeId: BRIDGE };
    await ctx.addInitScript({ content: 'try{localStorage.setItem("cb_sess",' + JSON.stringify(JSON.stringify(sess)) + ');localStorage.setItem("cb_device_id",' + JSON.stringify(process.env.DEVICE || 'sitfull-device-0001') + ')}catch(_){}' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/accounts.html#overview');
    await page.waitForSelector('[data-testid="ov-gst"]', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);
    const tile = await page.evaluate(() => { const t = document.querySelector('[data-testid="ov-gst"]'); return t ? t.textContent.replace(/\s+/g, ' ').trim() : ''; });
    console.log(width + ' tile: ' + tile);
    const target = page.locator('[data-testid="ov-gst"]');
    if (await target.count()) await target.scrollIntoViewIfNeeded();
    await page.screenshot({ path: OUT + '/ctry149-overview-' + width + '.png' });
    await ctx.close();
  }
  await browser.close();
})();
