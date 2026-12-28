'use strict';
// @type: unit
/**
 * bank-address-forms-1228.test.cjs - the Bank's address is one in both its forms, '#bank…' and '#/bank…' (the form the firm and auditor doors write), 28 Dec 2026.
 * OWNS      a parked line that arrives after the first paint repaints the page in both forms; Back and reload on an account page work in the firm's form; no Bank file tests the narrow form.
 * CALLED BY node tests/bank-address-forms-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const src = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name + '.js'), 'utf8');

async function paintsAfterRead(hash) {
  let painted = 0;
  const box = { window: { addEventListener() {} }, location: { hash }, tx: (words) => words, bkQuiet() {}, bankStmtPaint: () => { painted += 1; }, scrErr: () => '',
    CBPageMore: { readAllByPage: () => Promise.resolve({ currency: 'AUD', parked: [] }) }, CBMoney: { sumMinor: () => 0 } };
  vm.createContext(box);
  vm.runInContext(src('bank-suspense') + '\nthis.read = bsuRead;', box);
  await box.read(true);
  return painted;
}

/* the account page's route and its way back, cut out of the file */
const tabs = src('bank-hub-tabs');
const piece = (name) => { const at = tabs.indexOf('\nfunction ' + name + '('); return tabs.slice(at, tabs.indexOf('\n}\n', at) + 3); };
function route(hash, open) {
  const seen = { painted: 0, back: 0 }, hub = { acct: open, tab: 'statements' };
  const box = { location: { hash }, BANK_HUB: hub, bkhAccountByCode: () => true, bankStmtPaint: () => { seen.painted += 1; }, bhtAutoRead() {}, bankHubBack: () => { seen.back += 1; } };
  vm.createContext(box);
  vm.runInContext(piece('bankHubRoute') + '\nbankHubRoute();', box);
  return Object.assign(seen, { acct: hub.acct, tab: hub.tab });
}

(async () => {
  for (const form of ['#bank', '#/bank', '']) assert.ok((await paintsAfterRead(form)) > 0, 'repainted at ' + (form || 'no address'));
  console.log('ok  parked lines that arrive after the first paint are painted in both forms');
  for (const form of ['#bank/acct/1500/all', '#/bank/acct/1500/all']) assert.deepStrictEqual(route(form, null), { painted: 1, back: 0, acct: '1500', tab: 'all' }, 'reload and Back open the account page at ' + form);
  assert.strictEqual(route('#/bank', '1500').back, 1, 'Back to the Bank leaves the account page');
  console.log('ok  Back and reload on an account page in the firm\'s form');
  for (const name of ['bank-add-page', 'bank-flow', 'bank-hub-tabs', 'bank-suspense', 'trouble-door']) assert.ok(!src(name).includes('/^#bank'), name + ' tests only one form of the address');
  console.log('ok  no Bank file takes one form only');
})().catch((error) => { console.error(error); process.exitCode = 1; });
