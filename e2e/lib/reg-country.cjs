/**
 * e2e/lib/reg-country.cjs — THE COUNTRY A WALK OR FIXTURE CHOOSES ON THE REGISTER FORM (REQ-COUNTRY-FIRST: the form asks the country first, from the server's list).
 * OWNS      the one rule for a driver: CB_REG_COUNTRY if set, else the country the form SUGGESTS (the installation's), else FAIL LOUD. No country is ever assumed or picked silently.
 * CALLED BY e2e/fixtures.js (mintEntity) · e2e/visual-tour.cjs
 * FLOW      form painted ──▶ reg-country select ──▶ CB_REG_COUNTRY | the "Suggested: <name>" line ──▶ selectOption | throw
 * CARD      19-onboarding-and-shop-setup/register-a-business-and-verify
 *   await require('./lib/reg-country.cjs').pick(page)
 */
'use strict';
async function pick(page) {
  const select = page.getByTestId('reg-country');
  await select.waitFor({ state: 'visible', timeout: 20000 });
  if (process.env.CB_REG_COUNTRY) return select.selectOption(process.env.CB_REG_COUNTRY);
  const hint = await page.getByTestId('reg-country-suggest').innerText().catch(() => ''), named = /Suggested:\s*(.+)$/.exec(hint);
  if (!named) throw new Error('registration: no suggested country from GET /entities/constitutions; set CB_REG_COUNTRY (a country is never picked silently)');
  return select.selectOption({ label: named[1].trim() });
}
module.exports = { pick };
