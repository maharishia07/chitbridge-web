/* tests/page-load-place-fallback-1228.test.cjs — a place whose views a later word takes is fetched only when it is needed as the fallback.
 * OWNS      the proof of placesStand in app/books-places.js
 * CALLED BY ci.yml
 * FLOW      the real books-places.js in a stand-in page, the words dueslist, paylist and duesrow on
 * CARD      16-finance/cb-accounts
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      ui
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const fetched = [], painted = [];
const head = { appendChild: (node) => {
  fetched.push(node.href || node.src);
  if (!node.src) return;
  Promise.resolve().then(() => {
    if (node.src === '/app/dues-list.js') ctx.duesListPage = () => painted.push('dues list');
    node.onload();
  });
} };
const ctx = { document: { createElement: () => ({}), head }, BK: { tab: 'dues', views: {} }, bookForm: (word) => ['dueslist', 'paylist', 'duesrow'].indexOf(word) >= 0,
  bkDues: () => painted.push('old'), bkPL: () => {}, bkLockView: () => {}, MENU_VIEWS: [], NAV_GROUPS: [['Period end', []]], KURAL_OF: {}, VIEW_ONLY_SHUT: {} };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-places.js'), 'utf8'), ctx);
(async () => {
  assert.deepStrictEqual(['/app/dues-list.js', '/app/place-paylist.js'].filter((name) => fetched.indexOf(name) >= 0), [], 'not at the start');
  assert.ok(fetched.indexOf('/app/place-duesrow.js') >= 0, 'the page that shows is');
  /* duesrow's file gives no painter here: the fallback is asked for, and paints */
  await ctx.BK.views.dues({ isConnected: true });
  assert.ok(fetched.indexOf('/app/dues-list.js') >= 0);
  assert.deepStrictEqual(painted, ['dues list']);
  console.log('page-load-place-fallback-1228: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
