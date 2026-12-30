'use strict';
/* After every run from the Bank's one screen the books are read again: also when it added nothing and when it broke part-way.
   Run: node tests/bank-one-read-again-1229.test.cjs */
const assert = require('node:assert');
const { stand, line } = require('./support/bank-one-stand.cjs');

(async () => {
  const rows = () => [line('a', 'RENT', 100), line('b', 'RENT', 200)];
  const none = stand({ rows: rows(), post: (keys) => ({ tried: keys.length, added: 0, failed: 0 }) });
  await none.run("bnoPost('a', ['a', 'b'])");
  assert.strictEqual(none.reads, 1, 'nothing added: read again');

  const broke = stand({ rows: rows(), post: () => { throw new Error('the server went away'); } });
  await broke.run("bnoPost('a', ['a', 'b'])");
  assert.strictEqual(broke.reads, 1, 'the run broke: read again');
  assert.strictEqual(broke.run('BKSH.posting'), false);

  const out = stand({ rows: rows(), post: () => { throw Object.assign(new Error('signed out'), { status: 401 }); } });
  await out.run("bnoPost('a')");
  assert.strictEqual(out.reads, 0, 'signed out: nothing more is asked');

  const good = stand({ rows: rows() });
  await good.run("bnoPost('a', ['a', 'b'])");
  assert.strictEqual(good.reads, 1, 'once, not twice');
  console.log('bank-one-read-again-1229: ok');
})().catch((failure) => { console.error(failure.message); process.exit(1); });
