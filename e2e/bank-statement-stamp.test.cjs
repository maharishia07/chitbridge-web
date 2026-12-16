'use strict';
// @type: unit
/**
 * bank-statement-stamp.test.cjs - bank flow slice 3 (17 Dec 2026): an entry posted from a KEPT statement names that file (statement_file_id, api b942) so "Undo this statement" can find it.
 *
 * OWNS      the proof that cap-bank-post.js stampedFor (1) hands a body to deps.stampBody (the sheet adds statement_file_id of a kept file), (2) adds nothing for a device file (null) or when the dep is absent,
 *           (3) the plain-entry door (POST /events) and the many-lines door (POST /events/batch) both carry it, (4) without an id nothing is sent.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-statement-stamp.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const POST = require(path.join(__dirname, '..', 'public', 'app', 'cap-bank-post.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const ID = '11111111-2222-4333-8444-555555555555';
assert.deepStrictEqual(POST.stampedFor({ stampBody: (b) => Object.assign({}, b, { statement_file_id: ID }) }, { kind: 'expense' }), { kind: 'expense', statement_file_id: ID });
ok('a kept file stamps the body');
assert.deepStrictEqual(POST.stampedFor({ stampBody: (b) => b }, { kind: 'expense' }), { kind: 'expense' });
assert.deepStrictEqual(POST.stampedFor({}, { kind: 'expense' }), { kind: 'expense' });
ok('a device file or no dep stamps nothing');
const item = { ref: 'bank:' + 'a'.repeat(24) + '-1', event: { type: 'expense', date: '2026-10-02', amount: 10, narration: 'x' }, party: null };
(async () => {
  const calls = [];
  const api = async (key, o) => {
    calls.push([key, o.body]);
    return key === 'booksEventsBatch' ? { results: o.body.events.map((e, index) => ({ index, ok: true, entry_no: 'MJ-' + index })) } : { entry_no: 'MJ-1' };
  };
  const post = POST.adapter({ api, who: { role: 'owner' }, stampBody: (b) => Object.assign({}, b, { statement_file_id: ID }) });
  await post(item);
  await post.many([item]);
  assert.strictEqual(calls[0][1].statement_file_id, ID);
  assert.strictEqual(calls[1][1].events[0].statement_file_id, ID);
  ok('POST /events and POST /events/batch carry the id');
  calls.length = 0;
  await POST.adapter({ api, who: { role: 'owner' } })(item);
  assert.ok(!('statement_file_id' in calls[0][1]));
  ok('without an id nothing is sent');
  console.log(ran + ' checks passed');
})();
