'use strict';
// @type: unit
/**
 * bank-signed-now-1218.test.cjs - P1 (walk bank-fable-1217 row 15): after Sign off the hub shows the signed state AT ONCE.
 * OWNS      the proof that bhtSignedNow (bank-hub-tabs.js) puts the sign-off reply's statement into BANK_HOME.signed for its account and paints the hub once, never twice for the same reply, and that cap-bank-store.js
 *           bankStorePaintLine (the screen after the sign-off, NOT the writer bankStoreSignOff) is what calls it.
 * CALLED BY ci.yml (the unit checks)
 * FLOW      a sign-off reply is the newest of bankStoreState.statements -> bhtSignedNow -> BANK_HOME.signed[account] -> bankStmtPaint
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8').split('\r\n').join('\n');
const tabs = read('bank-hub-tabs.js'), at = tabs.indexOf('function bhtSignedNow()');
assert.ok(at > 0, 'bhtSignedNow exists');
const fn = tabs.slice(at, tabs.indexOf('\n}\n', at) + 2);
let paints = 0;
const sandbox = { BANK_HOME: { signed: { 'acc-1': [{ period_to: '2026-09-30' }] } }, bankStoreState: { statements: [{ account: '1500', period_from: '2026-10-01', period_to: '2026-10-31' }] }, bkhAccountByCode: (code) => (code === '1500' ? { account_id: 'acc-1' } : null), bankStmtPaint: () => { paints++; } };
vm.createContext(sandbox);
sandbox.bkhSignedAdd = (account, statement) => { sandbox.BANK_HOME.signed[account.account_id] = [statement].concat(sandbox.BANK_HOME.signed[account.account_id] || []); }; /* the cap-bank-home.js helper, as written there */
assert.ok(/BANK_HOME\.signed\[account\.account_id\] = \[statement\]\.concat\(BANK_HOME\.signed\[account\.account_id\] \|\| \[\]\)/.test(read('cap-bank-home.js')), 'the helper in cap-bank-home.js is the one the stand-in copies');
vm.runInContext(fn + '; this.run = bhtSignedNow;', sandbox);
sandbox.run();
assert.strictEqual(sandbox.BANK_HOME.signed['acc-1'].length, 2, 'the reply joined the account\'s signed list');
assert.strictEqual(sandbox.BANK_HOME.signed['acc-1'][0].period_to, '2026-10-31', 'newest first');
assert.strictEqual(paints, 1, 'the hub painted once');
sandbox.run();
assert.strictEqual(sandbox.BANK_HOME.signed['acc-1'].length, 2, 'the same reply is not added twice');
assert.strictEqual(paints, 1, 'and does not paint again');
console.log('ok  the sign-off reply is on the hub at once, once');
const store = read('cap-bank-store.js'), paintAt = store.indexOf('function bankStorePaintLine()'), signAt = store.indexOf('function bankStoreSignOff(');
assert.ok(/bhtSignedNow/.test(store.slice(paintAt, paintAt + 400)), 'the screen after the sign-off (bankStorePaintLine) calls it');
assert.ok(!/bhtSignedNow/.test(store.slice(signAt, paintAt > signAt ? paintAt : signAt + 2000)) || paintAt < signAt, 'the writer bankStoreSignOff does not');
console.log('ok  only the paint after the sign-off calls it, never the writer');
console.log('2 passed');
