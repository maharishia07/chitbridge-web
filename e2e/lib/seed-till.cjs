/* seed-till.cjs — wait for the till's OWN boot before a test seeds window.S. (2026-12-18)
 * WHY: till.html's load() awaits pickHost() and then REPLACES S. A test that seeds S first and lets that boot land
 * afterwards loses its shop currency and its pairing, and money() falls back to plain toFixed(2) — a flake that shows
 * only on a slow box. TILL_BOOT is the till's own ready signal (till master, K2b).
 * USE:  await tillReady(page);                 // after page.goto(.../till.html), before any page.evaluate that sets window.S
 *       await seedTill(page, S);               // tillReady, then window.S = S (S must be JSON-able)
 * GUARD: e2e/guard-till-seed.cjs fails an e2e file that assigns window.S on a till page without one of these.
 */
'use strict';

async function tillReady(page) {
  await page.waitForFunction(() => typeof TILL_BOOT === 'object', null, { timeout: 30000 });
  await page.evaluate(() => TILL_BOOT.then(() => true, () => true));
}

async function seedTill(page, S) {
  await tillReady(page);
  await page.evaluate((shop) => { window.S = shop; }, S);
}

module.exports = { tillReady, seedTill };
