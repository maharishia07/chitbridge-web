/**
 * e2e/lib/block-fonts.cjs — THE ONE ROUTE THAT KEEPS A FIXTURE WALK OFF THE OUTSIDE WORLD'S FONT HOSTS (MAP-new-1, 14 Dec 2026).
 * OWNS      blockFonts(context) · onBrowser(browser): every context the browser opens aborts requests to fonts.googleapis.com / fonts.gstatic.com, as e2e/lib/walk.cjs contextAt always did.
 * CALLED BY e2e/lib/walk.cjs (contextAt) and e2e/lib/press-rec.cjs (hook: the circle walks that open their own browser). Why: a box with no outbound network held page.goto on "load" for 30 s (sit-ae2, 14 Dec): bank-store, bank-rec, crm-popups.
 * RULE      one regex, one place; a failure here is swallowed (a walk is never failed by this helper).
 * OWNER     cb-qa
 * CARD      qa/readability-guard
 */
'use strict';
const FONT_HOSTS = /fonts.(googleapis|gstatic).com/;
async function blockFonts(context) { try { await context.route(FONT_HOSTS, (r) => r.abort()); } catch (_) { /* never */ } }
/** every later newContext of this browser gets the route */
function onBrowser(browser) {
  try { const open = browser.newContext.bind(browser); browser.newContext = async function () { const c = await open.apply(null, arguments); await blockFonts(c); return c; }; } catch (_) { /* never */ }
  return browser;
}
module.exports = { FONT_HOSTS, blockFonts, onBrowser };
