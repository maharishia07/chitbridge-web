/**
 * crm-both-sides-halves.test.cjs — net-gross sweep #4 (29 Nov 2026): a party on BOTH lists says each half beside the net (Xero contact "They owe you / You owe them"; MYOB card: receivable and payable apart).
 * OWNS      the proof on the real cap-crm.js function crmHalvesLine (lifted into a vm sandbox).
 * CALLED BY .github/workflows/ci.yml (Offline guards). No browser, no network.
 *   node e2e/crm-both-sides-halves.test.cjs
 */
'use strict';
const vm = require('vm');
const { liftFns } = require('./lib/lift-fn.cjs');
let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) failed++; };
const cx = vm.createContext({ tx: (s) => s, esc: (s) => String(s), bkMoney: (minor) => 'M' + minor, CRM: { currency: 'AUD' } });
vm.runInContext(liftFns('public/app/cap-crm-record-log.js', ['crmHalvesLine']), cx);
const party = (dues, balance) => ({ party_id: 'p1', balance_minor: balance, dues });
const both = party({ side: 'both', balance_minor: 38165, sides: { customer: { balance_minor: 100000 }, supplier: { balance_minor: -61835 } } }, 38165);
const line = cx.crmHalvesLine(both);
ok(/They owe you M100000 · You owe them M61835 · Net M38165 you'll get</.test(line), 'both lists: owed to us · we owe · net, the server\'s three figures');
ok(/data-testid="party-due-halves-p1"/.test(line), 'the line has its own test id');
ok(/Net M0 you'll get/.test(cx.crmHalvesLine(party({ sides: { customer: { balance_minor: 500000 }, supplier: { balance_minor: -500000 } } }, 0))) && /They owe you M500000 · You owe them M500000/.test(cx.crmHalvesLine(party({ sides: { customer: { balance_minor: 500000 }, supplier: { balance_minor: -500000 } } }, 0))), 'owed each way, net 0: the halves still say 5,000.00 each way');
ok(/Net M10000 you'll give/.test(cx.crmHalvesLine(party({ sides: { customer: { balance_minor: 20000 }, supplier: { balance_minor: -30000 } } }, -10000))), 'net negative reads "you\'ll give"');
ok(cx.crmHalvesLine(party({ side: 'customer', balance_minor: 700 }, 700)) === '', 'a one-list party: no line');
ok(cx.crmHalvesLine(party({ side: 'both', cost_hidden: true, sides: null }, null)) === '', 'fail-closed: a reader who may not see supplier money (sides null) sees no line, never a half');
ok(cx.crmHalvesLine(party({ sides: { customer: { balance_minor: 1 }, supplier: { balance_minor: null } } }, 1)) === '', 'fail-closed: a half the server did not read is not drawn');
process.exit(failed ? 1 : 0);
