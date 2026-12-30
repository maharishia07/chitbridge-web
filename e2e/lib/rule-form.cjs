/* e2e/lib/rule-form.cjs — the dropdowns of the bank rule form (the one dropdown, top-row.js; keys bkw_post, bkw_tax), for the walks that fill the form.
 * CALLED BY e2e/walk-bank-written-rules.cjs · e2e/walk-bank-written-rules-live.cjs · e2e/walk-bank-flow-rules-live.cjs */
'use strict';
const items = (page, key) => page.locator('[data-cbtr-menu="' + key + '"] [data-cbtr-pick]');

/** → [[value, words], …] of what the dropdown offers, open or shut */
const choices = (page, key) => items(page, key).evaluateAll((list) => list.map((one) => [one.getAttribute('data-value'), one.textContent.trim()]));

/** a person's pick: open the dropdown and press the one choice; by = { text } | { value } | { at } */
async function pick(page, key, by) {
  await page.click('[data-cbtr-open="' + key + '"]');
  let one = items(page, key);
  if (by.text !== undefined) one = one.filter({ hasText: by.text });
  if (by.value !== undefined) one = page.locator('[data-cbtr-menu="' + key + '"] [data-cbtr-pick][data-value="' + by.value + '"]');
  await (by.at !== undefined ? one.nth(by.at) : one.first()).click({ timeout: 8000 });
}

/** → [[group, [words, …]], …] as the dropdown stands */
const groups = (page, key) => page.evaluate((menu) => [...document.querySelectorAll('[data-cbtr-menu="' + menu + '"] .cbtr-grp')]
  .map((group) => [group.getAttribute('aria-label'), [...group.querySelectorAll('[data-cbtr-pick]')].map((one) => one.textContent.trim())]), key);

module.exports = { choices, pick, groups };
