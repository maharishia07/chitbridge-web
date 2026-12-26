'use strict';
// @type: unit
/**
 * overview-tile-address.test.cjs - no browser, no api: every address a tile or line of "How we are doing" links to is a page the Accounts page knows.
 *
 * OWNS      the proof that each '#page' in cap-books-overview.js and cap-books-findings.js is in MENU_VIEWS or HASH_ALIAS (26 Dec 2026: the "BAS owed" tile linked '#returns', which opened To do).
 * CALLED BY ci.yml (the unit checks) · by hand: node e2e/overview-tile-address.test.cjs
 * CARD      16-finance/cb-accounts
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const literal = (src, start, end) => {
  const from = src.indexOf(start), to = src.indexOf(end, from);
  assert.ok(from >= 0 && to > from, 'not found: ' + start);
  return vm.runInNewContext('(' + src.slice(from + start.length, to + end.length - 1) + ')');
};
const menu = literal(app('accounts-page-chrome.js'), 'const MENU_VIEWS = ', '\n];').map((item) => item[0]);
const alias = literal(app('accounts-page-views.js'), 'const HASH_ALIAS = ', '};');
const known = new Set(menu.concat(Object.keys(alias)));

let linked = 0;
for (const file of ['cap-books-overview.js', 'cap-books-findings.js']) {
  for (const found of app(file).matchAll(/['"]#([a-z][a-z-]*)['"]/g)) {
    linked++;
    assert.ok(known.has(found[1]), file + " links '#" + found[1] + "', which the Accounts page does not know");
  }
}
assert.ok(linked >= 8, 'the links were found (' + linked + ')');
assert.ok(/ovTile\('gst',[^\n]*'#gstclose'\)/.test(app('cap-books-overview.js')), 'the tax tile opens the menu\'s tax page');
console.log('ok  ' + linked + ' tile addresses, all known');
