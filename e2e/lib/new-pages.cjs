'use strict';
/**
 * new-pages.cjs - the presses a person makes on the pages every shop gets (the one-row Day book, the dues page), for the walks that run on a real server.
 *
 * OWNS      documentColumn (the Day book's Document column, switched on through More > Columns) · openDue (a party's line opened, where Pay and Receive stand)
 *           recordCash (the pay sheet recorded by cash) · lacking (the controls a person cannot reach) · supplierBillBody (the supplier's counter bill to the buyer)
 * CALLED BY e2e/walk-x-o2c.cjs · e2e/walk-x-p2p.cjs · e2e/walk-x-r2r.cjs
 * RULE      a phone keeps the Day book it had: nothing is pressed there
 * CARD      14-accounting/books
 */
const path = require('path');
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

/** on the open pay sheet: cash is chosen, Record is pressed and its own question answered */
async function recordCash(page, settle) {
  const mode = page.locator(sel('pay_mode')).first();
  if (await mode.count()) await mode.selectOption('cash').catch(() => {});
  await settle(page, 800);
  await page.click(sel('pay_record')).catch(() => {});
  await page.click('dialog[open] ' + sel('confirm-ok'), { timeout: 5000 }).catch(() => {}); /* R102b: Record asks first — "Record ₹… from <who> by cash?" */
}

/** the controls a person cannot reach: each is an id (or ids with |, either will do), or [the button that opens a list, an id inside it] */
async function lacking(page, controls) {
  const missing = [];
  for (const one of controls) {
    const [opener, id] = Array.isArray(one) ? one : ['', one];
    const at = page.locator(id.split('|').map(sel).join(', '));
    let shut = false;
    if (!(await at.count()) && opener && (await page.locator(sel(opener)).count())) { await page.locator(sel(opener)).first().click().catch(() => {}); await page.waitForTimeout(400); shut = true; }
    if (!(await at.count())) missing.push(id);
    if (shut) await page.keyboard.press('Escape');
  }
  return missing;
}

/** the supplier's bill to the buyer — the counter's two-sided bill chit (tools/tally-connector/till.js chitOf), the invoice from the api's
 *  ONE calculation (lib/tax-lines.invoiceFor) exactly as tools/sim-load.cjs sends it; nothing here computes a rupee */
function supplierBillBody(sup, buyer, lines, no, at) {
  const TL = require(path.join(__dirname, '..', '..', '..', 'chitbridge-api', 'lib', 'tax-lines'));
  /* the parties in the invoice's own shape (TL.partyOf — GSTIN, state, registration), exactly as the loader builds its seller */
  const seller = TL.partyOf({ gstn: sup.me.gstn || null, display_name: sup.me.display_name, country: sup.me.country || 'IN', policy_flags: sup.me.policy_flags }, { entity_id: sup.me.identity_id });
  const buyerP = TL.partyOf({ gstn: buyer.me.gstn || null, display_name: buyer.me.display_name, country: buyer.me.country || 'IN', policy_flags: buyer.me.policy_flags }, { entity_id: buyer.me.identity_id });
  const inv = TL.invoiceFor({ lines, seller, buyer: buyerP, currency: 'INR', at, priceIncludesTax: true }).invoice;
  const total = Number(inv.ValDtls && inv.ValDtls.TotInvVal) || 0;
  return { body: {
    recipients: [{ self: true, name: 'self' }, { name: buyer.me.display_name, entity_id: String(buyer.me.identity_id), role: 'to', self: false }],
    purpose: 'order', subject: 'Counter sale ' + no, manual_subject: 'Counter sale ' + no, client_ref: no,
    business_json: { customer: { name: buyer.me.display_name, entity_id: String(buyer.me.identity_id) }, till: { id: 'C1', name: 'Counter 1', host: 'walk-x-p2p', by: null },
      bill_no: no, billed_at: at, catalogue_version: null, payment: { mode: 'credit', paid: 0, change: 0, parts: [{ how: 'credit', amount: total }] }, slip: 'credit',
      terms: { due_date: at.slice(0, 10), credit_days: 10 }, credit_override: null, invoice: inv },
    line_items: lines }, total };
}

module.exports = { documentColumn, openDue, recordCash, lacking, supplierBillBody };
