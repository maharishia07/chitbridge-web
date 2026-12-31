'use strict';
/**
 * payments-dues.cjs - the Dues page in the payment walk: what the stand-in answers for it, the way a person gets to a line, and the walk of the list.
 *
 * OWNS      DUES (Ravi Stores owes 3,000.00; Agro Mills is owed 1,500.00 and Kavi Traders 1,000.00) · BAND_TOTALS · PAY_LIST · toDues · toSide · openLine · duesListWalk
 * CALLED BY e2e/payments.cjs
 * CARD      14-accounting/books
 */
const DUES = [
  { party_id: 'c1', party_no: 'P-00001', name: 'Ravi Stores', side: 'customer', balance_minor: 300000, oldest_due: '2026-08-01', disputed_minor: 0, age_minor: { not_due: 0, d0_30: 0, d31_60: 300000, over60: 0 }, days_late: 45, bill_nos: ['RS-1'], buckets: { not_due: 0, lt_6m: 300000 }, follow_up: { not_due: 0, d0_30: 0, d31_60: 0, d61_90: 300000, d90_plus: 0, worst: 'd61_90', no_terms_minor: 0, terms: 'ok' } },
  { party_id: 's1', party_no: 'P-00003', name: 'Agro Mills', side: 'supplier', balance_minor: -150000, oldest_due: '2026-09-03', disputed_minor: 0, buckets: { not_due: -150000 } },
  { party_id: 's2', party_no: 'P-00004', name: 'Kavi Traders', side: 'supplier', balance_minor: -100000, oldest_due: '2026-09-04', disputed_minor: 0, buckets: { not_due: -100000 } }];
/* what GET /dues?list=1 adds for the one-line Dues page: the customers' four figures (Ravi Stores, 3,000.00) and the suppliers' bills (1,500.00 + 1,000.00 = 2,500.00, both late) */
const FIG = (minor, count) => ({ minor, count });
const BAND_TOTALS = { not_due: FIG(0, 0), d0_30: FIG(0, 0), d31_60: FIG(300000, 1), over60: FIG(0, 0) };
const PAY_BILL = (party_id, name, bill_no, due_date, amount_minor, after_minor) => ({ kind: 'bill', ref: bill_no, party_id, name, bill_no, due_date, amount_minor, after_minor, tile: 'late' });
const PAY_LIST = { money_minor: 550000, cheques_counted: true, rows: [PAY_BILL('s1', 'Agro Mills', 'AM-1', '2026-09-03', 150000, 400000), PAY_BILL('s2', 'Kavi Traders', 'KV-1', '2026-09-04', 100000, 300000)],
  next: null, held: [], tiles: { late: FIG(250000, 2), week: FIG(0, 0), month: FIG(0, 0), later: FIG(0, 0) } };

/* the way a person goes to Dues now (the one-line page, always on): the menu's Dues, then whose side; a line is opened for what can be done */
const toDues = async (p) => { await p.click('[data-testid="acc-nav-dues"]'); await p.waitForSelector('[data-testid="duesrow-list"]', { timeout: 15000 }); };
/* "Whose" is the one dropdown of the top row: its ticked choice is the side, and a person changes it by opening it and pressing the other */
const sideShown = (p) => p.locator('[data-testid^="duesrow-side-"][aria-checked="true"]').first().getAttribute('data-value', { timeout: 8000 });
const toSide = async (p, side) => {
  if (await sideShown(p) !== side) { await p.click('[data-testid="duesrow-side"]'); await p.click('[data-testid="duesrow-side-' + side + '"]'); }
  await p.waitForSelector('[data-testid="' + (side === 'pay' ? 'dues-s1' : 'dues-c1') + '"]', { timeout: 8000 });
};
const openLine = async (p, id) => {
  await toSide(p, id.charAt(0) === 's' ? 'pay' : 'rcv');
  if (!await p.locator('[data-testid="dues-pay-' + id + '"]').count()) await p.locator('[data-testid="dues-' + id + '"]').press('Enter');
  await p.waitForSelector('[data-testid="dues-pay-' + id + '"]', { timeout: 8000 });
};

/** E9 on the Dues list of accounts.html (no minus sign on either side), then the two old addresses open their side of Dues */
async function duesListWalk({ open, standIn, ok, bodyText, MINUS }) {
  {
    const S = standIn(), { ctx, p } = await open('/accounts.html', S);
    await toDues(p);
    ok(!MINUS.test(await bodyText(p)), 'E9 accounts.html Dues, customers: no minus sign in front of a figure');
    await toSide(p, 'pay');
    const text = await bodyText(p);
    ok(/Agro Mills/.test(text) && /1,500\.00/.test(text), 'accounts.html Dues: a supplier you owe shows 1,500.00, plain');
    ok(!MINUS.test(text), 'E9 accounts.html Dues, suppliers: no minus sign in front of a figure (the side says "You owe suppliers")');
    await openLine(p, 's1');
    await p.waitForTimeout(500);
    ok(!MINUS.test(await bodyText(p)), 'E9 accounts.html Dues: a party opened, still no minus');
    await ctx.close();
  }
  for (const [hash, side, line] of [['#receivables', 'rcv', 'dues-c1'], ['#payables', 'pay', 'dues-s1']]) {
    const S = standIn(), { ctx, p } = await open('/accounts.html' + hash, S);
    const came = await p.waitForSelector('[data-testid="' + line + '"]', { timeout: 15000 }).then(() => true, () => false);
    ok(came && await sideShown(p) === side,'the old address ' + hash + ' opens Dues on its side (' + side + ')');
    await ctx.close();
  }
}

module.exports = { DUES, BAND_TOTALS, PAY_LIST, toDues, toSide, openLine, duesListWalk };
