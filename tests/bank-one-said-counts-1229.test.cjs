'use strict';
/* A run from the Bank's one screen that did not add all its lines says how many were added and how many were not.
   Run: node tests/bank-one-said-counts-1229.test.cjs */
const assert = require('node:assert');
const { stand, line } = require('./support/bank-one-stand.cjs');

(async () => {
  const rows = () => [line('a', 'RENT', 100), line('b', 'RENT', 200), line('c', 'RENT', 300)];
  const short = stand({ rows: rows(), post: (keys, results) => { results.a = { ok: true }; return { tried: 1, added: 1, failed: 0 }; } });
  await short.run("bnoPost('a', ['a', 'b', 'c'])");
  assert.ok(short.run('BANK_ONE.said').indexOf('1 added, 2 not added') === 0, short.run('BANK_ONE.said'));

  const broke = stand({ rows: rows(), post: (keys, results) => { results.a = { ok: true }; throw new Error('the server went away'); } });
  await broke.run("bnoPost('a', ['a', 'b', 'c'])");
  assert.ok(broke.run('BANK_ONE.said').indexOf('1 added, 2 not added.') >= 0, broke.run('BANK_ONE.said'));

  const all = stand({ rows: rows() });
  await all.run("bnoPost('a', ['a', 'b', 'c'])");
  assert.strictEqual(all.run('BANK_ONE.said'), '3 added to your books.');
  console.log('bank-one-said-counts-1229: ok');
})().catch((failure) => { console.error(failure.message); process.exit(1); });
