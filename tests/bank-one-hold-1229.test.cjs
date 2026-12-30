'use strict';
/* While the statement or the opening balance still asks a question, no press of the Bank's one screen posts: one line, the ticked lines, or the lines of one payee. All three go through bnoPost.
   Run: node tests/bank-one-hold-1229.test.cjs */
const assert = require('node:assert');
const { stand, line } = require('./support/bank-one-stand.cjs');

(async () => {
  const rows = () => [line('a', 'RENT', 100), line('b', 'RENT', 200)];
  const held = stand({ rows: rows(), owed: ['opening'] });
  held.run("bnoMarkLines('', true)");
  assert.ok(/data-bno-tickpost[^>]* disabled/.test(held.run('bnoTickedHtml()')), '"Post these 2" is off');
  await held.run('bnoPostTicked()');
  held.run("bnoMarkLines('', true)");
  await held.run("bnoPost('a', ['a', 'b'])");
  await held.run("bnoPost('a')");
  assert.deepStrictEqual(held.sent, [], 'nothing is sent by any of the three');
  assert.ok(held.run('BANK_ONE.said').indexOf('Answer the question') === 0, 'and it says why');

  const open = stand({ rows: rows() });
  open.run("bnoMarkLines('', true)");
  await open.run('bnoPostTicked()');
  assert.deepStrictEqual(open.sent, [['a', 'b']], 'with nothing asked, the ticked lines go');
  console.log('bank-one-hold-1229: ok');
})().catch((failure) => { console.error(failure.message); process.exit(1); });
