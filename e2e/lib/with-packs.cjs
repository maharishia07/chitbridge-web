/**
 * e2e/lib/with-packs.cjs — A TEST SANDBOX THAT LOADS THE ENGINES BUT NO PAGE KNOWS NO COUNTRY: it hands CBLocale the pack list a real page fetches.
 * OWNS      PACKS (the server's countries[] answer: code · locale tag · languages · currency) and withPacks(ctx): teaches the sandbox's CBLocale through CBShopTime.usePacks,
 *           the page's own path (engines v1.114.0: CBLocale.REGIONS is read from packs, never typed). One helper, so a test never keeps its own country table.
 * CALLED BY e2e/polish-r-locale.test.cjs · e2e/locale-map.cjs · e2e/gov-zone-first.test.cjs (a test that sets a region or formats a day in a country's order loads this first)
 * FLOW      sandbox with engine/locale.js + app/shop-time.js loaded --> withPacks(ctx) --> CBShopTime.usePacks(PACKS) --> CBLocale.learnRegion per pack
 */
'use strict';
const PACKS = [
  { code: 'IN', locale: 'en-IN', languages: ['en', 'hi', 'ta', 'te', 'bn', 'mr', 'gu', 'kn', 'ml', 'pa'], currency: 'INR' },
  { code: 'AU', locale: 'en-AU', languages: ['en'], currency: 'AUD' },
  { code: 'AE', locale: 'ar-AE', languages: ['ar', 'en', 'hi', 'ur', 'ml'], currency: 'AED' },
  { code: 'NZ', locale: 'en-NZ', languages: ['en'], currency: 'NZD' },
  { code: 'US', locale: 'en-US', languages: ['en', 'es'], currency: 'USD' }
];
/** withPacks(ctx) → ctx; ctx.CBShopTime (app/shop-time.js) must already be loaded in the sandbox */
function withPacks(ctx) {
  if (!ctx.CBShopTime || !ctx.CBShopTime.usePacks) throw new Error('with-packs: load app/shop-time.js into the sandbox first');
  ctx.CBShopTime.usePacks(PACKS);
  return ctx;
}
module.exports = { PACKS, withPacks };
