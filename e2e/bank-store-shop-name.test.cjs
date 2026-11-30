'use strict';
// @type: unit
/**
 * bank-store-shop-name.test.cjs - P-P (a call to a function nothing defines), R8-06: the bank sign-off says "(owner)" for the session's own shop name.
 * OWNS      the proof that bankStoreIsShopName (cap-bank-store.js) asks the ONE session test (cap-books.js bkIsShopName) and so says yes for the shop's own name when not acting; it called bkShopName(), defined nowhere
 * CALLED BY ci.yml (the unit checks): node e2e/bank-store-shop-name.test.cjs
 * FLOW      lift both REAL functions out of their files (no mock of the call under test) -> a session shaped as the sign-in reply shapes it (entity, role) -> ask
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
const lift = (text, from, to) => { const a = text.indexOf(from), b = text.indexOf(to, a); assert(a >= 0 && b > a, from); return text.slice(a, b); };
const store = read('cap-bank-store.js'), books = read('cap-books.js');
const code = lift(books, 'function bkIsShopName(n)', '/** the bill\'s number as a link') + '\n' + lift(store, 'function bankStoreIsShopName(name)', '/** the sign-off of THIS statement');
const run = (SESSION, acting, name) => {
  const sandbox = { SESSION, CBBooksActing: { current: () => acting } };
  vm.createContext(sandbox); vm.runInContext(code + '\nthis.f = bankStoreIsShopName;', sandbox);
  return sandbox.f(name);
};
assert.strictEqual(run({ entity: 'Moonee Valley Traders', role: 'owner' }, null, 'Moonee Valley Traders'), true, 'the shop\'s own name is the shop');
assert.strictEqual(run({ entity: 'Moonee Valley Traders', role: 'owner' }, null, 'Pat Lee'), false, 'a person is not the shop');
assert.strictEqual(run({ role: 'entity', name: 'Bean Co' }, null, ' Bean Co '), true, 'a company sign-in carries its name in SESSION.name');
assert.strictEqual(run({ entity: 'Moonee Valley Traders' }, { store: { name: 'Client Pty Ltd' } }, 'Client Pty Ltd'), true, 'acting: the client\'s name');
assert.strictEqual(run({ entity: 'Moonee Valley Traders' }, { store: { name: 'Client Pty Ltd' } }, 'Moonee Valley Traders'), false, 'acting: the firm\'s own name is not the client');
console.log('ok  bank-store-shop-name: 5 checks');
