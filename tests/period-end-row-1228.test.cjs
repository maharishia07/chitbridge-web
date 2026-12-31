/* tests/period-end-row-1228.test.cjs — Period end's row of old entries leaves out the tax page where the menu leaves it out.
 * OWNS      the proof of periodEndOwed in app/place-periodend.js
 * CALLED BY ci.yml
 * FLOW      the real place-periodend.js in a stand-in page with the short menu on
 * CARD      16-finance/cb-accounts
 * ID        BKS031
 * OWNER     cb-finance
 * RISK      ui
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'place-periodend.js'), 'utf8');
const row = (notRegistered) => {
  const ctx = { MENU_VIEWS: [['lock', 'Month lock'], ['gstclose', 'BAS']], TITLES: {}, tx: (words) => words, esc: String,
    placeHides: () => true, taxNavHid: () => notRegistered };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  return vm.runInContext('periodEndOthers()', ctx);
};
assert.ok(row(false).includes('pe-open-gstclose') && row(false).includes('pe-open-lock'));
assert.ok(!row(true).includes('pe-open-gstclose') && row(true).includes('pe-open-lock'));
console.log('period-end-row-1228: ok');
