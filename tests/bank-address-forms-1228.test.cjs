'use strict';
// @type: unit
/**
 * bank-address-forms-1228.test.cjs - the Bank's address is one in both its forms, '#bank…' and '#/bank…' (the form the firm and auditor doors write), 28 Dec 2026.
 * Decided 28 Dec 2026: parked lines left the Bank page; the old address #bank/suspense opens the Suspense ledger once.
 * OWNS      the old parked address opens the Suspense ledger once, in both forms; Back and reload on an account page work in the firm's form; no Bank file tests the narrow form.
 * Gone by decision (28 Dec 2026): the Bank repainting itself when parked lines arrived late.
 * CALLED BY node tests/bank-address-forms-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const src = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name + '.js'), 'utf8');

/* the account page's route and its way back, cut out of the file; the one address reader beside them */
const tabs = src('bank-hub-tabs');
const piece = (name) => { const at = tabs.indexOf('\nfunction ' + name + '('); return tabs.slice(at, tabs.indexOf('\n}\n', at) + 3); };
function route(hash, open) {
  const seen = { painted: 0, back: 0 }, hub = { acct: open, tab: 'statements' };
  const box = { location: { hash }, BANK_HUB: hub, bkhAccountByCode: () => true, bankStmtPaint: () => { seen.painted += 1; }, bhtAutoRead() {}, bankHubBack: () => { seen.back += 1; }, bhtOneScreen: () => false /* the one-screen switch off: the account page is its own */ };
  vm.createContext(box);
  vm.runInContext(src('bank-address') + piece('bhtSavedHandsOver') + piece('bankHubRoute') + '\nbankHubRoute();', box);
  return Object.assign(seen, { acct: hub.acct, tab: hub.tab });
}

/* the drawing of the hub, twice at the old address: it is replaced on the first, so the ledger is opened once */
function drawnAt(hash) {
  const seen = { suspense: 0, replaced: [] }, location = { hash };
  const box = { location, bankHubPageHtml: () => '', history: { replaceState: (state, title, address) => { seen.replaced.push(address); location.hash = address; } }, bkSuspenseOpen: () => { seen.suspense += 1; } };
  vm.createContext(box);
  vm.runInContext(src('bank-address') + piece('bankHubDrawn') + '\nbankHubDrawn({}); bankHubDrawn({});', box);
  return seen;
}
for (const form of ['#bank/suspense', '#/bank/suspense']) assert.deepStrictEqual(drawnAt(form), { suspense: 1, replaced: ['#bank'] }, 'the Suspense ledger is opened once at ' + form);
console.log('ok  the old parked address opens the Suspense ledger once, in both forms');
for (const form of ['#bank/acct/1500/all', '#/bank/acct/1500/all']) {
  const seen = route(form, null);
  assert.deepStrictEqual([seen.painted, seen.back, seen.acct, seen.tab], [1, 0, '1500', 'all'], 'reload and Back open the account page at ' + form);
}
assert.strictEqual(route('#/bank', '1500').back, 1, 'Back to the Bank leaves the account page');
console.log('ok  Back and reload on an account page in the firm\'s form');
for (const name of ['bank-add-page', 'bank-flow', 'bank-hub-tabs', 'trouble-door']) assert.ok(!src(name).includes('/^#bank'), name + ' tests only one form of the address');
console.log('ok  no Bank file takes one form only');
