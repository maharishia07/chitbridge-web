/* tests/page-load-view-1228.test.cjs — an Accounts view whose late file did not load says so with a Try again, never "Reading…" for ever.
 * OWNS      the proof of the late-view wrapper in app/accounts-page-views.js
 * CALLED BY ci.yml
 * FLOW      the wrapper's own lines over a stand-in page: the late scripts waited for, or already there; the painter throws or draws
 * CARD      16-finance/cb-accounts
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      ui
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'accounts-page-views.js'), 'utf8').replace(/\r\n/g, '\n');
const from = source.indexOf("['overview', 'risk',"), to = source.indexOf('/** the one api call of the grant screens');
assert.ok(from > 0 && to > from, 'the wrapper is where it was');
const tick = () => new Promise((done) => setTimeout(done, 0));
const NAMES = ['overview', 'risk', 'closingstock', 'assets', 'accruals', 'gstclose', 'yearclose', 'bank', 'bankrules', 'movein', 'compare', 'rates', 'delegate'];
/** the wrapper over painters that run `paint`; late = the deferred scripts are still coming */
function page(late, paint) {
  const views = {};
  NAMES.forEach((name) => { views[name] = paint; });
  const ctx = { setTimeout: () => 0 /* viewLate's 30 s card for the Bank: not what is checked here */, BK: { tab: 'bank', views },MENU_VIEWS: [['bank', 'Bank']], tx: (words) => words,
    scrErr: (failure, title, retry) => 'ERR|' + title + '|' + retry + '|' + failure.message };
  ctx.window = ctx;
  ctx.CBLate = { isReady: () => !late, ready: () => Promise.resolve({ failed: ['/app/cap-bank.js'] }) };
  vm.createContext(ctx);
  vm.runInContext(source.slice(from, to), ctx);
  return ctx;
}
(async () => {
  for (const late of [true, false]) {
    const broken = page(late, () => { throw new Error('bankView is not defined'); });
    const body = { isConnected: true, innerHTML: 'Reading…' };
    broken.BK.views.bank(body);
    await tick();
    assert.strictEqual(body.innerHTML, 'ERR|Bank|location.reload()|bankView is not defined', late ? 'after waiting' : 'at once');
  }
  const drawn = page(true, (body) => { body.innerHTML = 'the bank'; });
  const body = { isConnected: true, innerHTML: 'Reading…' };
  drawn.BK.views.bank(body);
  await tick();
  assert.strictEqual(body.innerHTML, 'the bank');
  console.log('page-load-view-1228: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
