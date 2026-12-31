'use strict';
/* The aged list of Suspense that could not be read offers Try again, on the first read and on a later page, and Try again reads it.
   Run: node tests/suspense-list-retry-1229.test.cjs */
const assert = require('node:assert');
const { stand, item, answerOf } = require('./support/suspense-list-stand.cjs');

(async () => {
  const first = stand({ read: (query, call) => { if (call === 1) throw new Error('down'); return answerOf([item('E1')]); } });
  await first.open();
  assert.ok(first.panel().indexOf('retry=bkSuspenseRetry()') >= 0, 'the first card has Try again');
  await first.run('bkSuspenseRetry()');
  assert.ok(first.panel().indexOf('words E1') >= 0, 'and it reads the list');

  const later = stand({ read: (query) => { if (query.page) throw new Error('down'); return answerOf([item('E1'), item('E2')], 3); } });
  await later.open();
  await later.spec().fetch(2).catch(() => {});
  assert.ok(later.panel().indexOf('retry=bkSuspenseRetry()') >= 0, 'the later page card has Try again');
  console.log('suspense-list-retry-1229: ok');
})().catch((failure) => { console.error(failure.message); process.exit(1); });
