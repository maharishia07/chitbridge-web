'use strict';
/* view-tools.cjs — open a list tool that now lives under the circle pages' one View menu (the 5 Dec declutter folds Expand all, Grid / Lines, Columns and CSV under "View ▾", list-ctl.js viewMenuHTML).
   OWNS      openTool(page, testid): the tool's button, found in plain sight or after one press on the list's View button
   CALLED BY e2e walks that click a list tool (manual-entry.cjs, books-web.cjs)
   FLOW      look for [data-testid=<testid>] ──▶ not there: press the first [data-testid^="cbl-view-menu-"] ──▶ wait for it ──▶ return its locator
   CARD      29-qa-test-tooling-ux-locale-and-design-system/shell */
async function openTool(page, testid) {
  const sel = '[data-testid="' + testid + '"]';
  if (!(await page.locator(sel).count())) {
    const view = page.locator('[data-testid^="cbl-view-menu-"]').first();
    if (await view.count()) await view.click();
    await page.waitForSelector(sel, { timeout: 8000 });
  }
  return page.locator(sel);
}
module.exports = { openTool };
