'use strict';
/* The aged list of Suspense that moved while it was being read is read once more from the start; a second move says so instead of showing a part as the whole.
   Run: node tests/suspense-list-moved-1229.test.cjs */
const assert = require('node:assert');
const { stand, item, answerOf } = require('./support/suspense-list-stand.cjs');

(async () => {
  const page = stand({ read: (query) => (query.page ? answerOf([item('E3')], 4) : answerOf([item('E1'), item('E2')], 3)) });
  await page.open();
  await page.spec().fetch(2);
  assert.strictEqual(page.asked.filter((query) => !query.page).length, 2, 'the list is read once more from the start');
  await page.spec().fetch(2).catch(() => {});
  assert.strictEqual(page.asked.filter((query) => !query.page).length, 2, 'once, not again and again');
  assert.ok(page.panel().indexOf('The parked lines changed while they were read. Try again.') >= 0, 'the second move is said');

  const still = stand({ read: (query) => (query.page ? answerOf([item('E3')], 3) : answerOf([item('E1'), item('E2')], 3)) });
  await still.open();
  await still.spec().fetch(2);
  assert.strictEqual(still.asked.length, 2, 'a list that did not move is not read again');
  console.log('suspense-list-moved-1229: ok');
})().catch((failure) => { console.error(failure.message); process.exit(1); });
