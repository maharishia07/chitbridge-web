'use strict';
/* Opening Suspense from the Bank leaves the bank account first, so that a statement read still running for it cannot draw over the ledger.
   Run: node tests/suspense-list-leaves-account-1229.test.cjs */
const assert = require('node:assert');
const { stand } = require('./support/suspense-list-stand.cjs');

(async () => {
  const page = stand({ read: () => null });
  await page.run('bkSuspenseOpen()');
  assert.deepStrictEqual(page.opened.map((one) => [one.code, one.bank]), [['2900', null]], 'the account is left before the ledger opens');
  console.log('suspense-list-leaves-account-1229: ok');
})().catch((failure) => { console.error(failure.message); process.exit(1); });
