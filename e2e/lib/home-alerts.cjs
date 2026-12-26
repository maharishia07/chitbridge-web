/**
 * e2e/lib/home-alerts.cjs - what a walk asks of the Home's alert rows and of Do first (OB-2).
 * OWNS      a later word on the alerts slot, whether Do first ends its wait, how many rows of one kind stand
 * CALLED BY e2e/one-person.cjs
 * CARD      n/a
 */
'use strict';
/** a later word on the Home, as any read that comes back after the first paint writes one */
const laterWord = (p) => p.evaluate(() => { if (typeof alert_ === 'function') alert_('later-word', 'warn', '!', 'A later word', '', 'Open', '/books.html'); });
/** does Do first end its wait? read once it has had ten seconds */
const stopsLoading = (p) => p.waitForFunction(() => { const df = document.querySelector('[data-testid="ix2-dofirst"]'); return !!df && !!df.textContent.trim() && !/Still loading/.test(df.textContent); }, null, { timeout: 10000 }).then(() => true, () => false);
/** the rows of one kind standing in the alerts slot */
const rows = (p, id) => p.locator('[data-slot="alerts"] [data-testid="' + id + '"]').count();
/** the shop's own figure on a card the Home does draw (Customers; the catalogue is not ready, so the Home draws no catalogue card and no product count) */
const ownFigure = (p, count) => p.waitForFunction((count) => new RegExp('(^|\\D)' + count + '\\s*customers').test(document.body.textContent), count, { timeout: 5000 }).then(() => true, () => false);
module.exports = { laterWord, stopsLoading, rows, ownFigure };
