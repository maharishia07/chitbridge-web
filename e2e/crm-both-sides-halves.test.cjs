/**
 * e2e/crm-both-sides-halves.test.cjs — CRM-PARTY-MONEY: a party on BOTH lists says each half beside the net, from the three figures the BOOKS made (dues.owes_us_minor, dues.we_owe_minor, dues.net_minor).
 * OWNS      the proof on the real cap-crm-record-log.js function crmHalvesLine (lifted into a vm sandbox). Nothing is added in the browser; a hidden or unread half says no line.
 * Run:      node e2e/crm-both-sides-halves.test.cjs
 */
'use strict';
const vm = require('vm');
const { liftFns } = require('./lib/lift-fn.cjs');
let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) failed++; };
const cx = vm.createContext({ tx: (s) => s, esc: (s) => String(s), bkMoney: (minor) => 'M' + minor, crmMoneyWord: (minor) => 'M' + (minor < 0 ? 0 - minor : minor), CRM: { currency: 'AUD' } });
vm.runInContext(liftFns('public/app/cap-crm-record-log.js', ['crmHalvesLine']), cx);
const party = (dues) => ({ party_id: 'p1', dues });
const both = party({ side: 'both', owes_us_minor: 100000, we_owe_minor: 61835, net_minor: 38165, net_label: 'they owe you' });
const line = cx.crmHalvesLine(both);
ok(/They owe you M100000 · You owe them M61835 · Net M38165 they owe you</.test(line), 'both lists: owed to us · we owe · net, the books\' three figures');
ok(/data-testid="party-due-halves-p1"/.test(line), 'the line has its own test id');
ok(/Net M0 settled/.test(cx.crmHalvesLine(party({ side: 'both', owes_us_minor: 500000, we_owe_minor: 500000, net_minor: 0, net_label: 'settled' }))), 'owed each way and netting to 0: both figures and Net 0');
ok(/Net M404040 you owe them/.test(cx.crmHalvesLine(party({ side: 'both', owes_us_minor: 63900, we_owe_minor: 467940, net_minor: -404040, net_label: 'you owe them' }))), 'P66: net negative reads "you\'ll give" with the books\' 404040');
ok(cx.crmHalvesLine(party({ side: 'customer', owes_us_minor: 700, we_owe_minor: 0, net_minor: 700 })) === '', 'a one-list party: no line');
ok(cx.crmHalvesLine(party({ side: 'both', cost_hidden: true, owes_us_minor: null, we_owe_minor: null, net_minor: null })) === '', 'fail-closed: a reader who may not see supplier money (the halves null) sees no line, never a half');
ok(cx.crmHalvesLine(party({ side: 'both', owes_us_minor: 1, we_owe_minor: null, net_minor: 1, unknown: true })) === '', 'fail-closed: a half the server did not read (null) is "not shown", never 0');
console.log(failed ? '\n' + failed + ' FAILED' : '\nall ok');
process.exit(failed ? 1 : 0);
