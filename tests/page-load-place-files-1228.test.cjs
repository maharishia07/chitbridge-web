/* tests/page-load-place-files-1228.test.cjs — a file two words name is asked for once; one that did not come is asked again.
 * OWNS      the proof of placeFile / placeStyle / placeScript in app/books-places.js
 * CALLED BY ci.yml
 * FLOW      the real books-places.js in a stand-in page
 * CARD      16-finance/cb-accounts
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      ui
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-places.js'), 'utf8');
function page(words, lost) {
  const fetched = [];
  const head = { appendChild: (node) => {
    fetched.push(node.href || node.src);
    if (node.src) Promise.resolve().then(() => (lost && lost(node.src) ? node.onerror() : node.onload()));
  } };
  const ctx = { document: { createElement: () => ({}), head }, BK: { tab: '', views: {} }, bookForm: (word) => words.indexOf(word) >= 0,
    bkDues: () => {}, bkPL: () => {}, bkLockView: () => {}, MENU_VIEWS: [], NAV_GROUPS: [['Period end', []]], KURAL_OF: {}, VIEW_ONLY_SHUT: {} };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  return { ctx, fetched };
}
const tick = () => new Promise((done) => setTimeout(done, 0));
const times = (list, name) => list.filter((one) => one === name).length;
(async () => {
  const two = page(['risk-credit', 'risk-cash']);
  await tick();
  assert.deepStrictEqual([times(two.fetched, '/app/figure-page.js'), times(two.fetched, '/app/figure-page.css')], [1, 1]);
  assert.deepStrictEqual([times(two.fetched, '/app/place-risk-credit.js'), times(two.fetched, '/app/place-risk-cash.js')], [1, 1]);
  let first = true;
  const lost = page(['plmonths'], (src) => { const gone = first && src === '/app/place-plmonths.js'; if (gone) first = false; return gone; });
  await tick();
  vm.runInContext("placeScript('place-plmonths')", lost.ctx);
  assert.strictEqual(times(lost.fetched, '/app/place-plmonths.js'), 2, 'a file that did not come is asked again');
  console.log('page-load-place-files-1228: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
