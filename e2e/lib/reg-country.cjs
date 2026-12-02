/**
 * e2e/lib/reg-country.cjs — THE COUNTRY A WALK OR FIXTURE CHOOSES ON THE REGISTER FORM (REQ-COUNTRY-FIRST: the form asks the country first, from the server's list).
 * OWNS      the pack's own country-step answers (answerPackAsks) and the one rule for a driver: CB_REG_COUNTRY if set, else the country the form SUGGESTS (the installation's), else FAIL LOUD. No country is ever assumed or picked silently.
 * CALLED BY e2e/fixtures.js (mintEntity, passCountryStep) · e2e/visual-tour.cjs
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
/** W-28: the pack's own questions on the country step (AU: BAS period + GST basis; AE: VAT stagger) are answered, as the books switch-on needs them; a question not shown is skipped */
async function answerPackAsks(page, country) {
  const isUae = String(country || '').toUpperCase() === 'AE';
  for (const [id, value] of [['cs-ask-period', isUae ? '4' : 'quarterly'], ['cs-ask-basis', 'accrual']]) {
    const ask = page.getByTestId(id);
    if (await ask.isVisible().catch(() => false)) await ask.selectOption(value);
  }
}
module.exports = { pick, answerPackAsks };
