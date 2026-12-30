'use strict';
/* A person who may not see costs gets no failure card for the aged list of Suspense: nothing is shown, as the list did before. Any other refusal is still said.
   Run: node tests/suspense-list-quiet-1229.test.cjs */
const assert = require('node:assert');
const { stand } = require('./support/suspense-list-stand.cjs');

const refused = (status, code) => ({ read: () => { throw Object.assign(new Error('no'), { status, code }); } });

(async () => {
  const blind = stand(refused(403, 'COST_BLIND'));
  await blind.open();
  assert.strictEqual(blind.panel(), '', 'nothing for a person who may not see costs');
  const other = stand(refused(403, 'SOMETHING_ELSE'));
  await other.open();
  assert.ok(other.panel().indexOf('<card') === 0, 'another refusal is said');
  console.log('suspense-list-quiet-1229: ok');
})().catch((failure) => { console.error(failure.message); process.exit(1); });
