/* e2e/lib/rule-form.cjs — the dropdowns of the bank rule form (the one dropdown, top-row.js; keys bkw_post, bkw_tax), for the walks that fill the form.
 * CALLED BY e2e/walk-bank-written-rules.cjs · e2e/walk-bank-rules-page.cjs ·e2e/walk-bank-written-rules-live.cjs · e2e/walk-bank-flow-rules-live.cjs · e2e/walk-bank-leave.cjs */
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

/** every word one condition row holds: its chips, then what stands in the box for the next one (31 Dec: names are chips, the box starts empty) */
const words = (page, row) => page.evaluate((n) => {
  const box = document.querySelector('[data-testid="bkw-value' + n + '"]');
  const chips = [...document.querySelectorAll('[data-testid="bkw-chip' + n + '"]')].map((one) => one.getAttribute('data-word'));
  return chips.concat(box && box.value.trim() ? [box.value.trim()] : []).join(', ');
}, row || 1).catch(() => '');

/** a person puts another word in place of the row's first: the chip pressed (its word comes back into the box), then typed over */
async function replace(page, word) {
  const chip = page.locator('[data-testid="bkw-chip-change1"]').first();
  if (await chip.count()) await chip.click({ timeout: 8000 });
  await page.fill('[data-testid="bkw-value1"]', word);
}

module.exports = { choices, pick, groups, words, replace };
