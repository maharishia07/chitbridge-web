#!/usr/bin/env node
// @type: unit
/* A bank run that loses its sign-in in the middle stops at the FIRST 401 (26 Dec 2026, seen with the trouble maker: the page sent every remaining line, 80 and more refusals).
 *   node tests/bank-signed-out.test.cjs      pure: the sender, the one-line post and the run's own loop, no page and no server */
'use strict';
const path = require('path');
const assert = require('assert');
global.tx = (words) => words;
const app = (name) => require(path.join(__dirname, '..', 'public', 'app', name));
const Post = app('bank-preview-post.js');
const { bghRunYes } = app('bank-guess-yes.js');

const refused = (status) => Object.assign(new Error('Session expired'), { status });
const item = (key) => ({ key, i: 0, line: {}, event: { type: 'expense', date: '2026-07-01', amount: '1.00' }, party: null });
const opts = (many, post) => ({ currency: 'AUD', post: Object.assign(post || (async () => ({ ok: true })), { many, batchable: () => true }) });
const preview = () => ({ results: {}, billPick: {}, notBill: {}, dupAck: {}, ticks: {}, interest: {}, loan: {} });
const run = [item('a'), item('b')];

(async () => {
  let failed = 0;
  const check = async (name, body) => {
    try { await body(); console.log('  ok   ' + name); }
    catch (failure) { failed++; console.log('  FAIL ' + name + ' · ' + failure.message); }
  };

  await check('a part answered 401 is thrown up, never sent again one line at a time', async () => {
    await assert.rejects(Post.postRun(opts(async () => { throw refused(401); }), preview(), run), (failure) => failure.status === 401);
  });
  await check('a part answered 500 still goes line by line (as before)', async () => {
    assert.strictEqual(await Post.postRun(opts(async () => { throw refused(500); }), preview(), run), false);
  });
  await check('one line answered 401 is thrown up; another refusal stays on its line', async () => {
    const kept = preview();
    await assert.rejects(Post.postOne(opts(null, async () => { throw refused(401); }), kept, run[0]), (failure) => failure.status === 401);
    await Post.postOne(opts(null, async () => { throw refused(409); }), kept, run[0]);
    assert.strictEqual(kept.results.a.ok, false);
  });
  await check('the run stops at the first 401: two calls of three, no progress after it, the rest named as not sent yet', async () => {
    const calls = [], progressed = [];
    const deps = {
      chunk: 2,
      check: () => ({ ok: true }), settle: () => ({ ok: true }),
      many: async (keys) => { calls.push(keys.join()); if (calls.length === 2) throw refused(401); return {}; },
      done: (key) => ('abc'.includes(key) ? { added: 1 } : {}), /* c reached the books before the 401 came back */
      progress: async (done) => { progressed.push(done); }
    };
    const out = await bghRunYes(['a', 'b', 'c', 'd', 'e', 'f'], deps);
    assert.deepStrictEqual(calls, ['a,b', 'c,d']);
    assert.deepStrictEqual(progressed, [2]);
    assert.strictEqual(out.added, 3);
    assert.strictEqual(out.signedOut, true);
    assert.deepStrictEqual(out.skipped.map((one) => one.key), ['d', 'e', 'f']);
    assert.ok(out.skipped.every((one) => /Not sent yet/.test(one.why)), out.skipped[0].why);
  });

  console.log(failed ? '\n' + failed + ' failed' : '\n4 checks passed');
  process.exit(failed ? 1 : 0);
})();
