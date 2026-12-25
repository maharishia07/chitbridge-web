/* tests/ledger-address-1225.test.cjs — UX-282: a link to one ledger (#ledgers/<code>) opens that ledger, on a phone too; Back shows the list; an unknown code says so over the list.
 * module under test: public/app/cap-books-ltree.js (bkLtAskedByAddress · bkLtBackPressed · the popstate step). Pure: a fake window and history, no browser. */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-ltree.js'), 'utf8');

function page(hash) {
  const heard = {}, wrote = [], said = [], backs = [], shown = [];
  const history = {
    state: null,
    replaceState: (state, t, url) => { history.state = state; location.hash = url; wrote.push('replace ' + url); },
    pushState: (state, t, url) => { history.state = state; location.hash = url; wrote.push('push ' + url); },
    back: () => backs.push(1)
  };
  const location = { hash };
  const BK = { lt: { sel: null, go: false } };
  const box = { location, history, BK, window: { addEventListener: (name, run) => { heard[name] = run; } },
    esc: (s) => String(s), txf: (s, values) => s.replace('{code}', values.code),
    bkLtAcct: (code) => (code === '6100' ? { code } : null), bkLtBack: () => shown.push('list') };
  vm.createContext(box);
  vm.runInContext(SRC, box);
  const root = { insertAdjacentHTML: (where, html) => said.push(where + ' ' + html) };
  return { box, BK, location, history, heard, wrote, said, backs, shown, root };
}

// 1. a link to one ledger: chosen for the view to open, the list under it in history
let p = page('#ledgers/6100');
p.box.bkLtAskedByAddress(p.root);
assert.deepStrictEqual([p.BK.lt.sel && p.BK.lt.sel.code, p.BK.lt.go], ['6100', true]);
assert.deepStrictEqual(p.wrote, ['replace #ledgers', 'push #ledgers/6100']);
assert.strictEqual(p.said.length, 0);
// a repaint of the same view does not choose or write again
p.BK.lt.sel = null;
p.box.bkLtAskedByAddress(p.root);
assert.strictEqual(p.BK.lt.sel, null);
assert.strictEqual(p.wrote.length, 2);
console.log('  ok  #ledgers/6100 chooses 6100 once, with the list one step under it');

// 2. Back: the page's button is the browser's own step; the step back to #ledgers shows the list
p.BK.lt.sel = { code: '6100' };
p.box.bkLtBackPressed();
assert.strictEqual(p.backs.length, 1);
p.location.hash = '#ledgers';
p.heard.popstate();
assert.deepStrictEqual(p.shown, ['list']);
console.log('  ok  Back from a linked ledger shows the list');

// 3. a ledger opened from the list keeps the old Back
p = page('#ledgers');
p.box.bkLtAskedByAddress(p.root);
assert.strictEqual(p.wrote.length, 0);
p.box.bkLtBackPressed();
assert.deepStrictEqual([p.backs.length, p.shown.length], [0, 1]);
console.log('  ok  without a code nothing changes');

// 4. an unknown code: one line over the list, nothing chosen
p = page('#ledgers/9999');
p.box.bkLtAskedByAddress(p.root);
assert.strictEqual(p.BK.lt.sel, null);
assert.strictEqual(p.wrote.length, 0);
assert(p.said.length === 1 && /^beforebegin .*bk-lt-unknown.*There is no ledger 9999 in these books\./.test(p.said[0]), p.said[0]);
console.log('  ok  an unknown code says so over the list');
// 5. a ledger opened from the list is not the address's to close: the phone's Back leaves it
p = page('#ledgers');
p.BK.lt.sel = { code: '6100' };
p.heard.popstate();
assert.deepStrictEqual(p.shown, []);
p.history.state = { cbLedger: '6010' }; // the address opened another one earlier: the page's own Back closes this one itself
p.box.bkLtBackPressed();
assert.deepStrictEqual([p.backs.length, p.shown.length], [0, 1]);
console.log('  ok  a ledger opened from the list stays on the phone\'s Back');

// 6. a broken code does not throw: it is a ledger the books do not have
p = page('#ledgers/%');
p.box.bkLtAskedByAddress(p.root);
assert.strictEqual(p.BK.lt.sel, null);
assert(p.said.length === 1 && p.said[0].includes('There is no ledger % in these books.'), p.said[0]);
console.log('  ok  #ledgers/% says there is no such ledger');
console.log('6 passed');
