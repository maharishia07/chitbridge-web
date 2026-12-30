'use strict';
/* Adding many lines on the Bank's one screen: "Select all" takes only the lines on the screen (the Find box, and the page of 100), and a ticked line a later search hides is neither counted nor posted.
   Run: node tests/bank-one-ticks-shown-1229.test.cjs */
const assert = require('node:assert');
const { stand, line } = require('./support/bank-one-stand.cjs');

(async () => {
  const rows = [line('a', 'COLES 1', 100), line('b', 'COLES 2', 200), line('c', 'SHELL', 300)];
  const page = stand({ rows });
  page.run("BANK_ONE.find = 'coles'; bnoMarkLines('', true);");
  assert.deepStrictEqual(page.run('bnoTicked().map((item) => item.key).join()'), 'a,b', 'select all leaves the hidden line alone');

  page.run("BANK_ONE.find = ''; bnoMarkLines('', true); BANK_ONE.find = 'shell';");
  assert.strictEqual(page.run('bnoTicked().map((item) => item.key).join()'), 'c', 'a ticked line the search hides is not counted');
  assert.ok(page.run('bnoTickedHtml()').indexOf('Post these 1') >= 0, 'the button says what will go');
  await page.run('bnoPostTicked()');
  assert.deepStrictEqual(page.sent, [['c']], 'and only that is sent');

  const long = [];
  for (let at = 0; at < 130; at += 1) long.push(line('k' + at, 'LINE ' + at, 100));
  const paged = stand({ rows: long });
  paged.run("bnoMarkLines('', true)");
  assert.strictEqual(paged.run('bnoTicked().length'), 100, 'only the page of 100 that is drawn');
  console.log('bank-one-ticks-shown-1229: ok');
})().catch((failure) => { console.error(failure.message); process.exit(1); });
