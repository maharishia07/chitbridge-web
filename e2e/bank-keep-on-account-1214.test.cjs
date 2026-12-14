'use strict';
// @type: unit
/**
 * bank-keep-on-account-1214.test.cjs - BANK-PICK-PARTY-1 (Fable walk rows 37 and 38, 14 Dec 2026): a customer receipt from a named customer who has open bills is never settled or parked by a guess.
 *
 * OWNS      the proof that (1) money in from a named customer with open bills and no bill chosen is HELD ("Which invoice did they pay?"), so a whole-statement Add sends nothing for it;
 *           (2) the person presses "Keep A$x on account for <name>": the line is ready and posts allocate 'none' (nothing allocated), the row says it stays on the account;
 *           (3) the person picks a bill instead: the line posts that ONE allocation, capped at what is open, the rest stays on account;
 *           (4) a customer with NO open bill is not held (nothing to choose); (5) changing who the line is with forgets the keep.
 * HAND FIGURES  AUD: Harbour Cafe has INV-7 open 1,100.00 and INV-8 open 300.00; the bank line is 500.00 in. Kept: one POST with amount_minor 50000, allocate 'none'. Picked INV-8: allocation 30000, 20000 stays on account.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-keep-on-account-1214.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
require(pub('app/shop-time.js'));
const P = require(pub('app/bank-preview.js')), POST = require(pub('app/cap-bank-post.js')), ASKS = require(pub('app/bank-preview-ui-asks.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const CID = '33333333-3333-4333-8333-333333333333';
const LINES = [{ date: '2026-11-05', narration: 'Harbour Cafe', credit_minor: 50000, debit_minor: 0 }];
const REFS = ['bank:' + 'a'.repeat(23) + '0-1'];
const money = (minor) => ({ amount_minor: minor, currency: 'AUD' });
const BILLS = [{ ref: 'INV-7', bill_no: 'INV-7', open_minor: 110000 }, { ref: 'INV-8', bill_no: 'INV-8', open_minor: 30000 }];
function engines(bills) {
  return {
    recon: {
      parse: () => ({ ok: true, lines: LINES, warnings: [], skipped: [], opening_minor: 0, closing_minor: 0 }),
      match: () => ({ matched: [], unmatched_stmt: LINES.map((l, i) => Object.assign({ i }, l)), unmatched_ledger: [] }),
      nearMatches: () => ({}),
      suggest: (line) => ({ event: { type: 'payment_received', date: line.date, amount: line.credit_minor / 100, party: CID }, amount_minor: line.credit_minor, open_bills: bills })
    },
    entry: { resolve: () => ({ ok: true }) },
    project: {
      refsOf: () => REFS,
      project: (lines, proposals) => {
        const held = proposals.map((one) => (one && one.needs) || null);
        return {
          ok: true, currency: 'AUD',
          lines: lines.map((l, i) => ({ i, state: held[i] ? 'needs_you' : 'proposed', ready: !held[i], blockers: held[i] ? [held[i]] : [], ref: REFS[i], entry: { lines: [] }, party: null, tax: null })),
          ledger: [], brs: null, totals: { entries: 1, in: money(50000), out: money(0), tax: money(0), from: '2026-11-05', to: '2026-11-05' },
          counts: { lines: 1, in_books: 0, proposed: 1, ready: held[0] ? 0 : 1, needs_you: held[0] ? 1 : 0 }, parties_to_create: []
        };
      }
    }
  };
}
function setup(bills) {
  const calls = [];
  const api = async (key, o) => (calls.push([key, JSON.parse(JSON.stringify(o.body))]), { payment: {}, posted: { entry_no: 'RC-' + calls.length } });
  const ctl = P.create({ engine: engines(bills), currency: 'AUD', statementCurrency: () => 'AUD', account: 'Demo', ledger: () => ({ lines: [], opening_minor: 0 }), post: POST.adapter({ api, who: { role: 'owner' } }), lockedMonth: () => null, suggestOpts: { parties: [{ id: CID, name: 'Harbour Cafe', kind: 'customer' }] } });
  assert.ok(ctl.load('ok', 'x.csv').ok);
  return { ctl, calls };
}
(async () => {
  /* 1 - held until the person says which */
  const held = setup(BILLS);
  let item = held.ctl.view().items[0];
  assert.strictEqual(item.needs, 'which_invoice', 'open bills and no choice: the line asks');
  await held.ctl.postReady();
  assert.strictEqual(held.calls.length, 0, 'nothing is sent for a line that still asks which invoice');
  ok('money in from a customer with open bills and no choice is held; Add sends nothing');

  /* 2 - keep on account: explicit, then posts allocate none */
  assert.deepStrictEqual(held.ctl.keepOnAccount(item.key), { ok: true });
  item = held.ctl.view().items[0];
  assert.ok(!item.needs && item.kept === true, 'kept: no longer asking, and the row knows it');
  const ctx = { cfg: { currency: 'AUD' }, escapeHtml: String, amountText: (m) => 'A$' + (m.amount_minor / 100).toFixed(2), dataKey: (i) => ' data-key="' + i.key + '"' };
  ASKS.addReceiptAsks(ctx);
  const asking = ctx.invoiceBox(Object.assign({}, held.ctl.view().items[0], { kept: false, needs: 'which_invoice', openBills: BILLS, party: { name: 'Harbour Cafe' } }), true);
  assert.ok(asking.includes('Keep A$500.00 on account for Harbour Cafe') && asking.includes('data-act="invoicekeep"') && asking.includes('data-cbsid="BKS017-B54"'), asking);
  const keptHtml = ctx.invoiceBox(Object.assign({}, item, { openBills: BILLS, party: { name: 'Harbour Cafe' } }));
  assert.ok(keptHtml.includes("A$500.00 stays on Harbour Cafe's account. Nothing is settled.") && !keptHtml.includes('invoicekeep'), keptHtml);
  await held.ctl.postReady();
  assert.strictEqual(held.calls.length, 1);
  assert.strictEqual(held.calls[0][1].allocate, 'none');
  assert.strictEqual(held.calls[0][1].amount_minor, 50000);
  assert.ok(!('allocations' in held.calls[0][1]), 'nothing allocated by guess');
  ok('Keep on account is an explicit press: the line posts 500.00 with allocate none and the row says it stays on the account');

  /* 3 - pick a bill instead */
  const picked = setup(BILLS);
  const key = picked.ctl.view().items[0].key;
  assert.deepStrictEqual(picked.ctl.pickBill(key, 'INV-8'), { ok: true });
  await picked.ctl.postReady();
  assert.strictEqual(picked.calls.length, 1);
  assert.deepStrictEqual(picked.calls[0][1].allocations, [{ against_ref: 'INV-8', amount_minor: 30000 }], '500.00 against an open 300.00: capped');
  assert.ok(!('allocate' in picked.calls[0][1]));
  ok('picking INV-8 posts one allocation of 300.00 (what is open); the other 200.00 stays on account');

  /* 4 - nothing to choose: not held */
  const none = setup([]);
  assert.ok(!none.ctl.view().items[0].needs, 'a customer with no open bill: the line is not held');
  ok('no open bill: not held');

  /* 5 - a new answer for who it is forgets the keep */
  const again = setup(BILLS);
  const k2 = again.ctl.view().items[0].key;
  again.ctl.keepOnAccount(k2);
  assert.strictEqual(again.ctl.view().items[0].kept, true);
  again.ctl.editParty(k2, { status: 'existing', id: CID, name: 'Harbour Cafe' });
  assert.strictEqual(again.ctl.view().items[0].kept, false, 'a changed answer on who it is asks again');
  assert.strictEqual(again.ctl.view().items[0].needs, 'which_invoice');
  ok('a new answer for who it is forgets the keep and asks again');
  console.log(ran + ' passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
