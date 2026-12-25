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
/* bookwords-1224: the headline above already reads 'Still to pay' with this amount (still_total_minor), so a card with nothing paid does not say it again */
const unpaid = card({ still_to_pay_minor: 83000, still_total_minor: 83000 });
ok(!/still to pay/.test(unpaid) && /Nothing is paid yet/.test(unpaid), 'closed, nothing paid: the amount is said once, by the headline');
ok(/Paid AUD 7500 on 2026-11-05 · AUD 2500 still to pay/.test(card({ paid_minor: 7500, paid_on: '2026-11-05', still_to_pay_minor: 2500, still_total_minor: 2500 })), 'part paid: what was paid and what is left stay on one line');
ok(/AUD 900 still to pay/.test(card({ still_to_pay_minor: 900 })), 'an older server (no still_total_minor): the headline does not say it, so the card does');
/* the sweep: the list the person saw is what the confirm sends back; a changed figure repaints the new list with the server's words */
const html = {}, sent = [];
const cy = vm.createContext({
  tx: (x) => x, esc: (x) => String(x), periodState: {}, PE_RET: { r: { currency: 'AUD' } }, peMoney: (minor, currency) => currency + ' ' + minor,
  peEl: (id) => ({ set innerHTML(v) { html[id] = v; }, get innerHTML() { return html[id]; } }), peBtn: (tid) => '<button data-testid="' + tid + '">',
  bkOnce: async (key, btn, fn) => fn(), peBad: (id, e) => { html[id] = 'BAD ' + e.message; }, peGstPaintClose: (answer) => { html.closed = answer; },
  api: async (name, o) => { sent.push(o.body); return cy.reply; }
});
vm.runInContext(liftFns('public/app/cap-period-close.js', ['peGstAfterClose', 'peGstSweepAsk', 'peGstCloseFailed', 'peGstPaintSweep', 'peGstSweepConfirm']), cy);
const list = [{ period: '2026-10', label: 'October 2026', amount_minor: 10000 }, { period: '2026-11', label: 'November 2026', amount_minor: 10000 }];
const refusedWith = (code, periods, detail) => Object.assign(new Error(detail || 'refused'), { status: 409, data: { code, detail, periods } }); /* api() throws the problem answer: e.status, e.data */
ok(cy.peGstSweepAsk(refusedWith('BOOKS_CLOSE_ORDER', list), { period: '2026-11' }, {}) === true, 'a 409 BOOKS_CLOSE_ORDER is read as the list to confirm');
ok(cy.peGstSweepAsk(Object.assign(new Error('x'), { status: 422, data: { code: 'PERIOD_NOT_ENDED', periods: list } }), { period: '2026-11' }, {}) === false && cy.peGstSweepAsk(Object.assign(new Error('x'), { status: 409, data: { code: 'PERIOD_LOCKED' } }), { period: '2026-11' }, {}) === false, 'any other refusal is not the list (it goes to the red card)');
cy.peGstCloseFailed(refusedWith('BOOKS_CLOSE_ORDER', list, 'Earlier periods are still open.'), { period: '2026-11' }, {}, 'pg_out', 'pg_res');
ok(/BAD Earlier periods are still open/.test(html.pg_out) && html.pg_res === '' && !/pr-sweep/.test(html.pg_out || ''), 'the year-and-period close (cap-period.js peGstClose) shows the server sentence for a 409 BOOKS_CLOSE_ORDER, no list, no throw');
cy.peGstAfterClose({ needs_confirm: true, code: 'BOOKS_CLOSE_ORDER', periods: list }, { period: '2026-11' }, {}); /* an older server's 200 is still read */
ok(/pr-sweep/.test(html.pr_close_out) && !/pr-sweep-changed/.test(html.pr_close_out) && JSON.stringify(cy.periodState.sweep.previewed) === JSON.stringify([{ period: '2026-10', amount_minor: 10000 }, { period: '2026-11', amount_minor: 10000 }]), 'the list is painted and the figures shown are kept for the confirm');
const moved = [{ period: '2026-10', label: 'October 2026', amount_minor: 20000 }, { period: '2026-11', label: 'November 2026', amount_minor: 10000 }];
cy.api = async (name, o) => { sent.push(o.body); throw refusedWith('BOOKS_CLOSE_CHANGED', moved, 'The figures changed since you looked, so nothing was closed.'); };
/* ERROR ROUND 17 Dec: a shop whose pack reads its return from the rail (India, packRegForm.railReturn) never calls GET /returns: no request is answered for nothing */
const railCalls = [];
const rail = (country, registered, viewerCountry) => {
  const env = vm.createContext({
    tx: (x) => x, CBAvatar: { shopCountry: () => viewerCountry === undefined ? country : viewerCountry, booksCountry: () => country }, PE_RET: { why: '' }, PE_RAIL_WHY: "Your return is made from your bills, not from these books. Close and pay the month's {tax} here.",
    CBTaxReg: { read: async () => registered, showsTaxWords: (state) => state !== false }, packWord: () => 'GST', txf: (t, v) => t.replace('{tax}', v.tax),
    packRegForm: (cc) => ({ railReturn: cc === 'IN' }), peReturnQuery: () => ({}), peReturnNotFromLedgers: () => false, peReturnForget: () => false,
    api: async (name) => { railCalls.push(name + ':' + country); return { form: { boxes: [] } }; }
  });
  vm.runInContext(liftFns('public/app/cap-period.js', ['peReturnLoad']) + liftFns('public/app/cap-period-close.js', ['peReturnFromRail', 'peReturnWhyOf', 'peRailWords']), env);
  return env;
};
(async () => {
  const india = rail('IN'), none = await india.peReturnLoad();
  ok(none === null && !railCalls.includes('perReturn:IN') && /made from your bills/.test(india.PE_RET.why) && /month's GST here/.test(india.PE_RET.why), 'IN (railReturn): no GET /returns is made, the page still gets the rail sentence');
  const noTax = await rail('IN', false).peReturnLoad(), notReg = rail('IN', false); await notReg.peReturnLoad();
  ok(noTax === null && /not registered for GST, so there is no return to lodge/.test(notReg.PE_RET.why) && !/GSTR/.test(notReg.PE_RET.why), 'IN, owner said not registered: the no-return words, no GSTR sentence (G1)');
  const yes = rail('IN', true), unknown = rail('IN', null); await yes.peReturnLoad(); await unknown.peReturnLoad();
  ok(/made from your bills/.test(yes.PE_RET.why) && /made from your bills/.test(unknown.PE_RET.why), 'IN, registered or unknown: the rail sentence as before');
  const au = rail('AU'), got = await au.peReturnLoad();
  ok(got && got.form && railCalls.includes('perReturn:AU'), 'AU: the return is read from the server as before');
  /* BAS-FIRM-SEAT-1 (22 Dec): the mode keys on the BOOKS' country, never the viewer's /me. An AU client's books opened by an adviser or auditor whose own /me is an IN firm
     must still read the return (owner = firm seat = same G1/1A); an IN client's books opened by an AU-firm seat still say the rail sentence. */
  const seen = {};
  for (const seat of ['owner', 'adviser', 'auditor']) {
    const env = rail('AU', true, seat === 'owner' ? 'AU' : 'IN');
    seen[seat] = await env.peReturnLoad();
    ok(seen[seat] && seen[seat].form && env.PE_RET.why === '', seat + ': AU books, viewer /me ' + (seat === 'owner' ? 'AU' : 'IN') + ' -> GET /returns is read, no rail sentence');
  }
  ok(JSON.stringify(seen.adviser) === JSON.stringify(seen.owner) && JSON.stringify(seen.auditor) === JSON.stringify(seen.owner), 'owner, adviser and auditor are handed the SAME return (one reader)');
  const inFromAu = rail('IN', true, 'AU'); await inFromAu.peReturnLoad();
  ok(/made from your bills/.test(inFromAu.PE_RET.why) && !railCalls.includes('perReturn:IN'), 'IN books opened by an AU-firm seat: the rail sentence, no GET /returns');
  const unknownBooks = rail('', true, 'IN'), asked = await unknownBooks.peReturnLoad();
  ok(asked && asked.form, 'books country unknown: the viewer\'s own country is never used, the server decides');
})().then(() => {})
.then(async () => {
  await cy.peGstSweepConfirm({});
  ok(sent.length === 1 && sent[0].sweep === true && sent[0].through === '2026-11' && JSON.stringify(sent[0].previewed) === JSON.stringify(cy.periodState.sweep && [{ period: '2026-10', amount_minor: 10000 }, { period: '2026-11', amount_minor: 10000 }]), 'the confirm sends the figures the person saw: ' + JSON.stringify(sent[0]));
  ok(/pr-sweep-changed/.test(html.pr_close_out) && /nothing was closed/.test(html.pr_close_out) && /AUD 20000/.test(html.pr_close_out) && cy.periodState.sweep.previewed[0].amount_minor === 20000, 'a changed figure repaints the NEW list with the server words and keeps the new figures for the next confirm');
  process.exit(failed ? 1 : 0);
});
