/* MSC-005 / MSC-006: the Bank page reads the server's figures. The saved opening's net for a ledger is by_account[code].net_minor (an integer, or null = a line has no amount = "not known", never 0); the months due are months_due (an integer, or null = "not known", no count made up on the page). An older server (no key) draws what it drew before. */
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8');
const opening = read('cap-bank-opening.js'), home = read('cap-bank-home.js');
const fn = (src, name) => { const at = src.indexOf('function ' + name + '('); assert(at >= 0, name); return src.slice(at, src.indexOf('\n}\n', at) + 3); };
const line = (src, name) => { const at = src.indexOf('const ' + name + ' ='); assert(at >= 0, name); return src.slice(at, src.indexOf('\n', at)); };

// MSC-005 · hand case (INR): bank ledger 1500 holds opening Dr 500000 and Cr 120000 = 380000 net
const box = { BANK_PAGE: { acct: '1500' }, CBMoney: require('../public/engine/money.js') };
vm.createContext(box);
vm.runInContext(fn(opening, 'bankOpeningNetOf') + fn(opening, 'openingNetOfLines'), box);
const net = (reply, own) => { box.reply = reply; box.own = own; return vm.runInContext('bankOpeningNetOf(reply, own)', box); };
const own = [{ dr_minor: 500000, cr_minor: 0, currency: 'INR' }, { dr_minor: 0, cr_minor: 120000, currency: 'INR' }];
assert.strictEqual(net({ by_account: { 1500: { net_minor: 380000 } } }, own), 380000, 'the server figure');
assert.strictEqual(net({ by_account: { 1500: { net_minor: 111 } } }, own), 111, 'the server figure wins over the lines');
assert.strictEqual(net({ by_account: { 1500: { net_minor: null } } }, own), null, 'a line with no amount: not known, not 0');
assert.strictEqual(net({ by_account: { 1500: {} } }, own), null, 'a figure that is not a whole number: not known');
assert.strictEqual(net({ lines: own }, own), 380000, 'an older server: netted from the lines as before');
assert.strictEqual(net(null, []), 0, 'no reply, no lines: nothing saved');
assert.strictEqual(net({ lines: own }, own.map((one) => ({ ...one, currency: null }))), null, 'CUR-1 D0: lines with no currency are not known, never netted as the shop\'s');

// MSC-006
const due = { bkhThisMonth: () => '2026-12', bkhBeforeBooks: () => false, bkhTally: () => ({ signed: 0, unfiled: 0 }) };
vm.createContext(due);
vm.runInContext(line(home, 'bkhMonthsDueHere') + '\n' + line(home, 'bkhMonthsDue'), due);
const months = (data) => { due.data = data; return vm.runInContext('bkhMonthsDue(data)', due); };
const shape = { months: ['2026-09', '2026-10', '2026-11', '2026-12'], accounts: [] };
assert.strictEqual(months({ ...shape, months_due: 3 }), 3, 'the server count');
assert.strictEqual(months({ ...shape, months_due: 0 }), 0, 'none due is a known nothing');
assert.strictEqual(months({ ...shape, months_due: null }), null, 'null: not known, no fallback count');
assert.strictEqual(months(shape), 3, 'an older server: counted from the months as before');
console.log('\n  ✓ 10 passed · 10 checks');
