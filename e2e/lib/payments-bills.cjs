'use strict';
/**
 * payments-bills.cjs - the supplier's open bills of the payment walk, and the case of a bill that was typed.
 *
 * OWNS      CHIT (the ids of the three bills that came on the rail) · KT() (the spec's four open bills, 1,120.00 · 560.00 · 1,050.00 · 990.12 = 3,720.12) · typedBillRemind
 * CALLED BY e2e/payments.cjs
 * CARD      14-accounting/books
 */
/* a bill sent on the rail is held under its chit's id (that is what gives it a thread); the fourth was typed and is held under its own number */
const CHIT = { a: 'aaaaaaaa-0000-4000-8000-000000000001', b: 'bbbbbbbb-0000-4000-8000-000000000002', c: 'cccccccc-0000-4000-8000-000000000003' };
const KT = () => ([['a', 'KT-0007', '2026-09-01', 112000], ['b', 'KT-0008', '2026-09-05', 56000], ['c', 'KT-0010', '2026-09-10', 105000], ['d', 'KT-0011', '2026-09-12', 99012]]
  .map((x) => ({ against_ref: CHIT[x[0]] || x[1], bill_no: x[1], due_date: x[2], open_minor: x[3], disputed: false })));

/** Remind on a row whose oldest open bill was typed: its own window, no chit read and no message posted */
async function typedBillRemind(p, S, ok) {
  S.pay.bills = KT().slice(3);
  S.msgPosts.length = 0;
  S.calls.length = 0;
  await p.click('[data-testid="dues-remind-c1"]');
  await p.waitForSelector('[data-testid="remind_draft"]', { timeout: 8000 });
  const thread = await p.locator('[data-testid="msg-body"]').count();
  const words = await p.inputValue('[data-testid="remind_draft"]');
  ok(thread === 0 && /KT-0011/.test(words) && S.msgPosts.length === 0 && !S.calls.some((c) => /\/api\/chits/.test(c)), 'E10 a typed bill\'s Remind opens the window without a thread: no chit is read and no message is posted');
}

module.exports = { CHIT, KT, typedBillRemind };
