/* tests/accounts-start-order.test.cjs — ACCOUNTS-START-RACE-1 (22 Dec 2026): the Accounts page starts only when books-acting.js is WHOLE.
   sit-grund showed a skeleton for ever with `CBBooksActing.isFirm is not a function` (seatClosed). The scripts are loaded OUT OF ORDER here:
   object absent, object without isFirm, whole at once, whole only after the load event, never whole. start() must wait, then say it (failedCard), never throw.
   Fails when the waitActing line is taken out of start(): the source check and the never-whole run both go red. */
'use strict';
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path');
const { liftFns } = require('../e2e/lib/lift-fn.cjs');
const file = 'public/app/accounts-page-start.js';
const code = liftFns(file, ['actingReady', 'waitActing'], '');
const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
/* start() asks waitActing() before it touches CBBooksActing, and says a failure with the shared card */
const startAt = src.indexOf('async function start()');
const body = src.slice(startAt, src.indexOf('\n}\n', startAt));
assert(/await waitActing\(\)\) \? startWhole\(\) : failedCard\(/.test(body), 'start() waits for books-acting, then starts; a books-acting that never completes is said with failedCard');
assert(src.indexOf('async function startWhole()') > startAt && src.indexOf('CBBooksActing.fromAddress') > src.indexOf('async function startWhole()'), 'the first use of CBBooksActing is inside startWhole, behind the wait');
function sandbox(readyState) {
  const listeners = [];
  const window = { addEventListener: (name, fn) => listeners.push([name, fn]) };
  const document = { readyState };
  const ctx = vm.createContext({ window, document });
  vm.runInContext(code, ctx);
  return { ctx, window, fire: () => { document.readyState = 'complete'; listeners.filter((entry) => entry[0] === 'load').forEach((entry) => entry[1]()); } };
}
(async () => {
  let a = sandbox('complete'); a.window.CBBooksActing = { isFirm() { return false; } };
  assert.strictEqual(await vm.runInContext('waitActing()', a.ctx), true, 'whole at once: no wait');
  a = sandbox('complete'); a.window.CBBooksActing = { current() {} };
  assert.strictEqual(await vm.runInContext('waitActing()', a.ctx), false, 'object without isFirm (the sit-grund case): false, not a throw');
  a = sandbox('complete');
  assert.strictEqual(await vm.runInContext('waitActing()', a.ctx), false, 'object absent: false');
  a = sandbox('loading'); a.window.CBBooksActing = { current() {} };
  const pending = vm.runInContext('waitActing()', a.ctx);
  a.window.CBBooksActing = { isFirm() { return true; } }; a.fire();
  assert.strictEqual(await pending, true, 'whole only after the load event: the wait sees it');
  a = sandbox('loading'); const never = vm.runInContext('waitActing()', a.ctx); a.fire();
  assert.strictEqual(await never, false, 'never whole after load: false');
  console.log('accounts-start-order.test: ok (5 orders + 2 source checks)');
})().catch((e) => { console.error(e); process.exit(1); });
