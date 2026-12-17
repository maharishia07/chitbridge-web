/**
 * e2e/lib/circle-quiet.cjs — the circle walk's paint-wait (17 Dec 2026, r4): replaces the fixed sleeps after a click or a page load.
 * OWNS     quiet(): returns once no api/page request is in flight, no skeleton or busy marker shows, and the page has not changed for 400 ms (at least 300 ms, at most 8 s).
 * CALLED BY e2e/walk-circle-fresh.cjs and e2e/lib/circle-tail.cjs (as ctx.quiet).
 * @type: helper
 */
'use strict';
module.exports = function makeQuiet(page) {
  let inflight = 0;
  page.on('request', (q) => { if (!/events\/stream|fonts\.g/.test(q.url())) inflight++; });
  const done = (q) => { if (!/events\/stream|fonts\.g/.test(q.url())) inflight = Math.max(0, inflight - 1); };
  page.on('requestfinished', done); page.on('requestfailed', done);
  return async function quiet(maxMs) {
    const end = Date.now() + (maxMs || 8000); // clock-ok: elapsed time, not a business date
    await page.waitForTimeout(300); // clock-ok: the minimum for the click to start its request
    while (Date.now() < end && inflight > 0) await page.waitForTimeout(100); // clock-ok: polling the counter
    await page.evaluate((ms) => new Promise((res) => {
      let t = setTimeout(done, ms); const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(done, ms); });
      function done() { mo.disconnect(); res(); }
      mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      setTimeout(done, 6000);
    }), 400).catch(() => {});
    await page.waitForFunction(() => !document.querySelector('.bk-skel,.loadwrap,[aria-busy="true"]'), null, { timeout: Math.max(500, end - Date.now()) }).catch(() => {}); // clock-ok: elapsed time, not a business date
  };
};
