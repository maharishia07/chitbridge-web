'use strict';
/**
 * new-pages.cjs - the presses a person makes on the pages every shop gets (the one-row Day book, the dues page), for the walks that run on a real server.
 *
 * OWNS      documentColumn (the Day book's Document column, switched on through More > Columns) · openDue (a party's line opened, where Pay and Receive stand)
 * CALLED BY e2e/walk-x-o2c.cjs · e2e/walk-x-p2p.cjs · e2e/walk-x-r2r.cjs
 * RULE      a phone keeps the Day book it had: nothing is pressed there
 * CARD      14-accounting/books
 */
const sel = (id) => '[data-testid="' + id + '"]';

/** the one-row Day book opens without the Document column: the bill number (db-src-, db-head-) is in it. The choice is kept on the device, so it is made once */
async function documentColumn(page) {
  if ((page.viewportSize() || {}).width < 700) return; /* a phone */
  const more = page.locator(sel('cbl-view-menu-daybook-rows'));
  await more.waitFor({ timeout: 8000 }).catch(() => {});
  if (!(await more.count())) return; /* the phone's Day book: the column is there as it was */
  if (await page.locator('[data-testid^="db-head-"]').count()) return;
  await more.click();
  await page.click(sel('cols-btn-daybook-rows'));
  await page.check('input[data-col="bill"]');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
}

/** the line of one party on the dues page (the first party when none is named), opened as a person opens it → the line */
async function openDue(page, id) {
  const row = id ? page.locator(sel('dues-' + id)) : page.locator(sel('duesrow-list') + ' [data-testid^="dues-"]:not([data-testid="dues-_total"])').first();
  await row.first().waitFor({ timeout: 10000 }).catch(() => {});
  if (!(await row.count())) return row;
  if (!(await page.locator('[data-testid^="dues-pay-"]').count())) await row.first().press('Enter').catch(() => {});
  await page.waitForSelector('[data-testid^="dues-pay-"]', { timeout: 8000 }).catch(() => {});
  return row.first();
}

module.exports = { documentColumn, openDue };
