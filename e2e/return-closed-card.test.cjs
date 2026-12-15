/**
 * return-closed-card.test.cjs - BAS-CLOSED-STATE-1 (15 Dec 2026): a closed month's card says what the server knows, and never "nothing is paid" when the payments could not be read.
 * OWNS      the proof on the real cap-period-close.js peReturnClosedCard (lifted into a vm sandbox): paid 0 · paid unknown (null) · paid above 0.
 * CALLED BY .github/workflows/ci.yml (Offline guards). No browser, no network.
 *   node e2e/return-closed-card.test.cjs
 */
'use strict';
const vm = require('vm');
const { liftFns } = require('./lib/lift-fn.cjs');
let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) failed++; };
const cx = vm.createContext({
  tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), esc: (s) => String(s),
  peMoney: (minor, currency) => currency + ' ' + minor, bkDate: (day) => day
});
vm.runInContext(liftFns('public/app/cap-period-close.js', ['peReturnClosedCard']), cx);
const card = (state) => cx.peReturnClosedCard({ currency: 'AUD', period: { label: 'October 2026' }, closed_state: Object.assign({ closed: true, paid_minor: 0, paid_on: null, still_to_pay_minor: 0 }, state) });
ok(/Closed\. Nothing is paid yet/.test(card({ paid_minor: 0 })), 'paid 0: "Closed. Nothing is paid yet"');
ok(/Closed\. What was paid could not be read\./.test(card({ paid_minor: null, still_to_pay_minor: null })) && !/Nothing is paid/.test(card({ paid_minor: null, still_to_pay_minor: null })), 'paid null: says it could not be read, never "Nothing is paid"');
ok(/Paid AUD 10000 on 2026-11-05/.test(card({ paid_minor: 10000, paid_on: '2026-11-05' })) && !/could not be read|Nothing is paid/.test(card({ paid_minor: 10000, paid_on: '2026-11-05' })), 'paid above 0: "Paid AUD 10000 on 2026-11-05"');
ok(/AUD 2500 still to pay/.test(card({ paid_minor: 7500, paid_on: '2026-11-05', still_to_pay_minor: 2500 })), 'part paid: the rest is said');
process.exit(failed ? 1 : 0);
