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
/* the sweep: the list the person saw is what the confirm sends back; a changed figure repaints the new list with the server's words */
const html = {}, sent = [];
const cy = vm.createContext({
  tx: (x) => x, esc: (x) => String(x), PE: {}, PE_RET: { r: { currency: 'AUD' } }, peMoney: (minor, currency) => currency + ' ' + minor,
  peEl: (id) => ({ set innerHTML(v) { html[id] = v; }, get innerHTML() { return html[id]; } }), peBtn: (tid) => '<button data-testid="' + tid + '">',
  bkOnce: async (key, btn, fn) => fn(), peBad: (id, e) => { html[id] = 'BAD ' + e.message; }, peGstPaintClose: (answer) => { html.closed = answer; },
  api: async (name, o) => { sent.push(o.body); return cy.reply; }
});
vm.runInContext(liftFns('public/app/cap-period-close.js', ['peGstAfterClose', 'peGstPaintSweep', 'peGstSweepConfirm']), cy);
const list = [{ period: '2026-10', label: 'October 2026', amount_minor: 10000 }, { period: '2026-11', label: 'November 2026', amount_minor: 10000 }];
cy.peGstAfterClose({ needs_confirm: true, code: 'BOOKS_CLOSE_ORDER', periods: list }, { period: '2026-11' }, {});
ok(/pr-sweep/.test(html.pr_close_out) && !/pr-sweep-changed/.test(html.pr_close_out) && JSON.stringify(cy.PE.sweep.previewed) === JSON.stringify([{ period: '2026-10', amount_minor: 10000 }, { period: '2026-11', amount_minor: 10000 }]), 'the list is painted and the figures shown are kept for the confirm');
const moved = [{ period: '2026-10', label: 'October 2026', amount_minor: 20000 }, { period: '2026-11', label: 'November 2026', amount_minor: 10000 }];
cy.reply = { ok: false, needs_confirm: true, code: 'BOOKS_CLOSE_CHANGED', words: 'The figures changed since you looked, so nothing was closed.', periods: moved };
(async () => {
  await cy.peGstSweepConfirm({});
  ok(sent.length === 1 && sent[0].sweep === true && sent[0].through === '2026-11' && JSON.stringify(sent[0].previewed) === JSON.stringify(cy.PE.sweep && [{ period: '2026-10', amount_minor: 10000 }, { period: '2026-11', amount_minor: 10000 }]), 'the confirm sends the figures the person saw: ' + JSON.stringify(sent[0]));
  ok(/pr-sweep-changed/.test(html.pr_close_out) && /nothing was closed/.test(html.pr_close_out) && /AUD 20000/.test(html.pr_close_out) && cy.PE.sweep.previewed[0].amount_minor === 20000, 'a changed figure repaints the NEW list with the server words and keeps the new figures for the next confirm');
  process.exit(failed ? 1 : 0);
})();

