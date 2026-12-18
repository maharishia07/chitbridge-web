'use strict';
// @type: unit
/**
 * bank-shop-day-1218.test.cjs - a stored moment on the Bank screens shows the SHOP's day, not the UTC cut (guard-app-utc-today: walk AU-R5).
 *
 * OWNS      the proof, with the real shop clock set to Sydney (AEDT, UTC+11), that (1) a taught rule's source date (cap-bank-rules.js bkrEngineRule) and (2) the sign-off CSV's
 *           "signed" cell (bank-hub-recon.js bhrCells) show 11 Nov for a moment stamped 2026-11-10T22:30:00Z (9:30 on the morning of the 11th in Sydney), where a text cut said 10 Nov.
 * HAND FIGURES  2026-11-10T22:30:00Z = 11 Nov 09:30 AEDT; a moment at 2026-11-10T08:00:00Z = 10 Nov 19:00 AEDT (the same day either way).
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const sandbox = { console, CB_SHOP_TZ: 'Australia/Sydney', Intl, Date, String, Number, Object, Array, Math, RegExp, JSON, parseInt, isFinite, bkQuiet() {}, tx: (text) => text };
sandbox.window = sandbox; sandbox.self = sandbox; vm.createContext(sandbox);
vm.runInContext(app('shop-time.js'), sandbox, { filename: 'shop-time.js' });
const storeSource = app('cap-bank-store.js'), dayOf = /const bankStoreDayOf = [^\n]*\n/.exec(storeSource);
assert.ok(dayOf, 'cap-bank-store.js carries bankStoreDayOf, the one day-of-a-moment reader the bank pages call');
vm.runInContext(dayOf[0] + '\nthis.bankStoreDayOf = bankStoreDayOf;', sandbox);
vm.runInContext(app('cap-bank-rules.js') + '\nthis.bkrEngineRule = bkrEngineRule;', sandbox, { filename: 'cap-bank-rules.js' });
vm.runInContext(app('bank-hub-recon.js') + '\nthis.bhrCells = bhrCells;', sandbox, { filename: 'bank-hub-recon.js' });

const rule = (at) => sandbox.bkrEngineRule({ id: 'out:ACCOUNT FEE', side: 'out', key: 'ACCOUNT FEE', answer: {}, max_minor: 1500, on: true, by_name: 'Ravi', at });
assert.strictEqual(rule('2026-11-10T22:30:00Z').source.date, '2026-11-11', 'AEDT morning: the shop day is the 11th');
assert.strictEqual(rule('2026-11-10T08:00:00Z').source.date, '2026-11-10');
assert.strictEqual(rule(undefined).source.date, null, 'no moment, no day');
ok('a taught rule carries the shop day of when it was taught');

const cells = (at) => sandbox.bhrCells({ period_from: '2026-11-01', period_to: '2026-11-30', currency: 'AUD', by_name: 'Ravi', at }, (minor) => String(minor));
assert.strictEqual(Array.from(cells('2026-11-10T22:30:00Z')).pop(), '2026-11-11');
assert.strictEqual(Array.from(cells(undefined)).pop(), '');
ok('the sign-off CSV shows the shop day of the sign-off, and nothing when there is none');
console.log(ran + ' passed');
