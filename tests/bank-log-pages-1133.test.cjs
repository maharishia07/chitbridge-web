'use strict';
/**
 * tests/bank-log-pages-1133.test.cjs — REQ-1133b: the Bank view reads GET /bank/log a page at a time and never leans on the api's unasked answer.
 * HAND CASES: a shop with 2 pages of marks (marks_next 40 on the first) -> 2 requests, the first with marks_limit 5000 and no marks_before, the second with marks_before 40; the OLDER page comes first in the joined marks (oldest first, as a replay reads them);
 *   a shop with one page -> exactly 1 request; the joined answer keeps the statements and exceptions of the first page and ends with marks_next null.
 * OWNS    the proof that cap-bank-store.js always names marks_limit (the api's default page is now the newest 200) and follows marks_next to the end.
 * CALLED BY npm test (tests/*.test.cjs)       CARD    16-finance/bank-reconciliation-and-bank-rails
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-store.js'), 'utf8');
let pass = 0;
const ok = (m) => { pass++; console.log('  ok  ' + m); };
function world(pages) {
  const calls = [];
  const ctx = { console, tx: (s) => s, txf: (s) => s, bkbE: String, bkbReadOnly: () => false, document: { getElementById: () => null }, Promise,
    api: async (key, opts) => { calls.push(Object.assign({ key }, opts.query)); return pages[calls.length - 1]; } };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-signoff.js'), 'utf8'), ctx, { filename: 'cap-bank-signoff.js' }); /* BNK-new-4: the store's queue and body read this module */
  vm.runInContext(src, ctx, { filename: 'cap-bank-store.js' });
  return { calls, read: () => vm.runInContext('bankStoreReadLog({ acct: "1500", from: "2026-07-01", to: "2026-12-01" })', ctx) };
}
(async () => {
  const two = world([{ marks: [{ seq: 40 }, { seq: 41 }], marks_next: 40, statements: ['s'], exceptions: [] }, { marks: [{ seq: 10 }, { seq: 11 }], marks_next: null, statements: ['older'] }]);
  const log = await two.read();
  assert.strictEqual(two.calls.length, 2); ok('two pages of marks = two requests');
  assert.strictEqual(two.calls[0].marks_limit, 5000); assert.strictEqual(two.calls[0].marks_before, undefined); ok('the first asks marks_limit 5000, no cursor (never the api\'s unasked default)');
  assert.strictEqual(two.calls[1].marks_before, 40); ok('the second asks the older page by marks_next');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(log.marks.map((m) => m.seq))), [10, 11, 40, 41]); ok('older marks come first (oldest first, as a replay reads them)');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(log.statements)), ['s']); assert.strictEqual(log.marks_next, null); ok('statements and exceptions are the first page\'s; marks_next ends null');
  const one = world([{ marks: [{ seq: 1 }], marks_next: null, statements: [] }]);
  await one.read();
  assert.strictEqual(one.calls.length, 1); ok('one page of marks = one request');
  console.log('\nall ok (' + pass + ')');
})().catch((e) => { console.log('  FAIL ' + (e.stack || e.message)); process.exitCode = 1; });
