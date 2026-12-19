/* tests/money-std-1219a-bank-opening-net.test.cjs: bankOpeningNetOf (public/app/cap-bank-opening.js) nets one bank ledger's saved opening lines through CBMoney.addMinor / diffMinor in the lines' own
 * currency; a line with no currency, or two currencies in one ledger, is NOT KNOWN (null) and never summed as if in the shop's (CUR-1 D0). Hand figures, made up.
 * CALLED BY ci.yml (web check). Pure: no page, no network. CARD 16-finance/bank-reconciliation-and-bank-rail */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-opening.js'), 'utf8').split('\r\n').join('\n');
const start = source.indexOf('function bankOpeningNetOf'), end = source.indexOf('/** the opening already saved for THIS bank ledger');
assert.ok(start > 0 && end > start, 'the functions are where the test reads them');
const ctx = { CBMoney: require('../public/engine/money.js'), BANK_PAGE: { acct: '1010' } };
vm.runInNewContext(source.slice(start, end) + ';this.net = bankOpeningNetOf;', ctx);
const net = ctx.net;
const line = (dr, cr, currency) => ({ dr_minor: dr, cr_minor: cr, currency });
assert.strictEqual(net(null, [line(100000, 0, 'AUD'), line(0, 25050, 'AUD')]), 74950, '1000.00 Dr less 250.50 Cr = 749.50');
assert.strictEqual(net(null, []), 0, 'no lines nets 0, as before');
assert.strictEqual(net(null, [line(500, 0, 'AUD'), line(0, 0, 'AUD')]), 500);
assert.strictEqual(net(null, [line(500, 0, 'AUD'), line(0, 200, null)]), null, 'a line with no currency is not known, never added');
assert.strictEqual(net(null, [line(500, 0, 'AUD'), line(0, 200, 'NZD')]), null, 'two currencies in one ledger are not known');
assert.strictEqual(net({ by_account: { 1010: { net_minor: 123 } } }, [line(9, 0, 'AUD')]), 123, 'the server net wins when it sends one');
assert.strictEqual(net({ by_account: { 1010: { net_minor: 1.5 } } }, []), null, 'a figure that is not whole is not known');
console.log('money-std-1219a-bank-opening-net: 7 ok');
