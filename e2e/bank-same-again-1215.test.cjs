'use strict';
// @type: unit
/**
 * bank-same-again-1215.test.cjs - BANK-TICK-SAME-AGAIN-1: a bank line is never told "yes, I know it is a second payment" for the person.
 *
 * OWNS      the proof that (1) a ticked line sends NO acknowledge (the old code sent same_again for any tick), while a real twin (two identical lines on this statement) still does;
 *           (2) the api's 409 ALREADY_PAID is the line's question (needs same_again, the api's own words), nothing is marked added and the line is not counted failed;
 *           (3) "A second payment" resends with exactly the codes the person saw, as { code, over_minor }, and the same client_ref; (4) "Same money" posts nothing and says which entry holds it;
 *           (5) a bulk of 3 lines with 1 asking posts 2 and reports { added: 2, asking: 1, failed: 0 }; (6) a changed answer on who the line is forgets the second-payment choice.
 * HAND FIGURES  AUD: three lines of 500.00 / 700.00 / 900.00 in from Harbour Cafe on different days. The api asks about the 700.00 line only: added 2 (RC-1, RC-3), asking 1, failed 0.
 *               After "A second payment" the resend carries acknowledge [{ code: 'same_again' }] and posts one more: added 3 in all.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-same-again-1215.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
require(pub('app/shop-time.js'));
const P = require(pub('app/bank-preview.js')), POST = require(pub('app/cap-bank-post.js')), PARTS = require(pub('app/bank-preview-ui-parts.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const CID = '33333333-3333-4333-8333-333333333333';
const LINES = [
  { date: '2026-11-05', narration: 'Harbour Cafe', credit_minor: 50000, debit_minor: 0 },
  { date: '2026-11-06', narration: 'Harbour Cafe', credit_minor: 70000, debit_minor: 0 },
  { date: '2026-11-07', narration: 'Harbour Cafe', credit_minor: 90000, debit_minor: 0 }
];
const REFS = LINES.map((l, i) => 'bank:' + 'a'.repeat(23) + '0-' + (i + 1));
const money = (minor) => ({ amount_minor: minor, currency: 'AUD' });
function engines() {
  return {
    recon: {
      parse: () => ({ ok: true, lines: LINES, warnings: [], skipped: [], opening_minor: 0, closing_minor: 0 }),
      match: () => ({ matched: [], unmatched_stmt: LINES.map((l, i) => Object.assign({ i }, l)), unmatched_ledger: [] }),
      nearMatches: () => ({}),
      suggest: (line) => ({ event: { type: 'payment_received', date: line.date, amount: line.credit_minor / 100, party: CID }, amount_minor: line.credit_minor, open_bills: [] })
    },
    entry: { resolve: () => ({ ok: true }) },
    project: {
      refsOf: () => REFS,
      project: (lines) => ({
        ok: true, currency: 'AUD',
        lines: lines.map((l, i) => ({ i, state: 'proposed', ready: true, blockers: [], ref: REFS[i], entry: { lines: [] }, party: null, tax: null })),
        ledger: [], brs: null, totals: { entries: 3, in: money(210000), out: money(0), tax: money(0), from: '2026-11-05', to: '2026-11-07' },
        counts: { lines: 3, in_books: 0, proposed: 3, ready: 3, needs_you: 0 }, parties_to_create: []
      })
    }
  };
}
const WARNING = { code: 'same_again', mode: 'bank', account_code: '1010', words: 'Already paid? A$700.00 from Harbour Cafe was recorded as RC-9 an hour ago.', entry_no: 'RC-9', payment_id: 'p-9' };
function conflict() {
  const failure = new Error('Already paid?');
  failure.status = 409;
  failure.data = { code: 'ALREADY_PAID', error: 'Already paid?', message: 'Already paid?', warnings: [WARNING] };
  return failure;
}
function setup(askFor) {
  const calls = [];
  const api = async (key, o) => {
    const body = JSON.parse(JSON.stringify(o.body));
    calls.push(body);
    if (askFor === body.amount_minor && !body.acknowledge) throw conflict();
    return { payment: {}, posted: { entry_no: 'RC-' + calls.length } };
  };
  const ctl = P.create({ engine: engines(), currency: 'AUD', statementCurrency: () => 'AUD', account: 'Demo', ledger: () => ({ lines: [], opening_minor: 0 }), post: POST.adapter({ api, who: { role: 'owner' }, statementCode: () => '1010' }), lockedMonth: null });
  assert.ok(ctl.load('ok', 'x.csv').ok);
  return { ctl, calls };
}
(async () => {
  /* 1 - a tick alone answers nothing; a twin still does */
  const body = (item) => POST.paymentBodyOf(Object.assign({ ref: 'bank:t', event: { type: 'payment_received', mode: 'bank', date: '2026-11-05' }, line: LINES[0], party: { status: 'existing', id: CID, name: 'Harbour Cafe', kind: 'customer' } }, item), CID, (b) => Object.assign({}, b, { paid_from: 'bank' }));
  assert.ok(!('acknowledge' in body({ ticked: true })), 'a tick sends no acknowledge');
  assert.deepStrictEqual(body({ twin: true }).acknowledge, ['same_again'], 'two identical lines on one statement: the twin still answers');
  assert.deepStrictEqual(body({ ack: [{ code: 'same_again' }, { code: 'excess', over_minor: 5000 }] }).acknowledge, ['same_again', { code: 'excess', over_minor: 5000 }], 'the codes the person saw, with the figure when there is one');
  assert.ok(!/item\.ticked \|\| item\.twin/.test(fs.readFileSync(pub('app/cap-bank-post.js'), 'utf8')), 'guard: a tick may never answer same_again again');
  ok('a ticked line sends no acknowledge; a twin and the seen codes do');

  /* 2 - the 409 is the line's question; 3 of 3: 2 posted, 1 asking, 0 failed */
  const run = setup(70000);
  const done = await run.ctl.postReady();
  assert.strictEqual(done.added, 2, 'added: the 500.00 and the 900.00 lines');
  assert.strictEqual(done.asking, 1, 'the 700.00 line is asking');
  assert.strictEqual(done.failed, 0, 'asking is not failed');
  assert.strictEqual(run.calls.length, 3);
  assert.ok(run.calls.every((one) => !one.acknowledge), 'nothing was acknowledged for the person');
  const asked = run.ctl.view().results[run.ctl.view().items[1].key];
  assert.strictEqual(asked.needs, 'same_again');
  assert.deepStrictEqual(asked.warnings, [WARNING]);
  ok('a bulk of 3 with the api asking about 1: 2 added, 1 asking, 0 failed, nothing acknowledged for the person');

  /* the box paints the api's own words and the two answers */
  const ctx = { cfg: { currency: 'AUD' }, escapeHtml: String, amountText: (m) => 'A$' + (m.amount_minor / 100).toFixed(2), dataKey: (i) => ' data-key="' + i.key + '"' };
  const html = PARTS.alreadyPaidBox(ctx, { key: 'k' }, asked);
  assert.ok(html.includes(WARNING.words) && html.includes('data-act="dupsame"') && html.includes('data-act="dupsecond"') && html.includes('BKS017-B55') && html.includes('BKS017-B56'), html);
  ok('the question carries the api words, "Same money" and "A second payment"');

  /* a CASH receipt (or one whose mode the api did not say) is never "already recorded": no Same money, the sentence, the line stays open */
  /* the statement's ledger is 1010: a receipt in mode bank on ANOTHER ledger (a second bank account, 1020) or one whose ledger the api did not name is not the same money either */
  for (const [mode, account] of [['cash', '1010'], [undefined, '1010'], ['bank', '1020'], ['bank', undefined]]) {
    const cash = setup(70000);
    const cashWarning = Object.assign({}, WARNING, { mode, account_code: account });
    const cashApi = async (key, o) => { if (o.body.amount_minor === 70000 && !o.body.acknowledge) { const failure = conflict(); failure.data.warnings = [cashWarning]; throw failure; } return { payment: {}, posted: { entry_no: 'RC-1' } }; };
    const cashCtl = P.create({ engine: engines(), currency: 'AUD', statementCurrency: () => 'AUD', account: 'Demo', ledger: () => ({ lines: [], opening_minor: 0 }), post: POST.adapter({ api: cashApi, who: { role: 'owner' }, statementCode: () => '1010' }), lockedMonth: null });
    assert.ok(cashCtl.load('ok', 'x.csv').ok);
    await cashCtl.postReady();
    const cashKey = cashCtl.view().items[1].key, cashAsked = cashCtl.view().results[cashKey];
    assert.strictEqual(cashAsked.onBank, false, 'mode ' + mode + ' on ledger ' + account + ' is not this bank');
    const cashHtml = PARTS.alreadyPaidBox(ctx, { key: cashKey }, cashAsked);
    assert.ok(!cashHtml.includes('dupsame') && cashHtml.includes('cash banked') && cashHtml.includes('dupsecond'), cashHtml);
    assert.strictEqual(cashCtl.sameMoney(cashKey).ok, false, 'Same money is refused for a receipt not on the bank');
    assert.strictEqual(cashCtl.view().results[cashKey].needs, 'same_again', 'the line stays open and asking');
    assert.ok(cash.ctl);
  }
  ok('a cash, unknown-mode, other-ledger or unnamed-ledger receipt: no "Same money", the line says why and stays open');

  /* 3 - a second payment: the resend carries the seen codes and the same client_ref */
  const key = run.ctl.view().items[1].key;
  assert.deepStrictEqual(run.ctl.secondPayment(key), { ok: true });
  const first = run.calls[1].client_ref;
  const again = await run.ctl.postReady();
  assert.strictEqual(again.added, 1, 'one more line goes: the 700.00');
  assert.deepStrictEqual(run.calls[run.calls.length - 1].acknowledge, [{ code: 'same_again' }].map((one) => one.code), 'the seen code');
  assert.strictEqual(run.calls[run.calls.length - 1].client_ref, first, 'the same ref: a lost answer cannot double-post');
  assert.strictEqual(run.calls.length, 4);
  ok('"A second payment" resends the seen codes with the same client_ref and posts the one line');

  /* 4 - same money: nothing posted, the entry named */
  const same = setup(70000);
  await same.ctl.postReady();
  const sameKey = same.ctl.view().items[1].key;
  assert.deepStrictEqual(same.ctl.sameMoney(sameKey), { ok: true });
  const kept = same.ctl.view().results[sameKey];
  assert.ok(kept.same && kept.why.includes('RC-9'), kept.why);
  const before = same.calls.length;
  const next = await same.ctl.postReady();
  assert.strictEqual(same.calls.length, before, 'nothing is sent for "Same money"');
  assert.ok(!next.tried, 'the line is no longer ready');
  ok('"Same money" posts nothing and says which entry already holds it');

  /* 4b - twins: two identical lines are a second payment only when the statement's printed balances PROVE it (each follows the one before by its own amount, either sort order) */
  const KIT = require(pub('app/bank-preview-post.js'));
  const row = (credit, balance) => ({ date: '2026-11-05', credit_minor: credit, debit_minor: 0, balance_minor: balance });
  const asItems = (lines) => lines.map((line, i) => ({ key: 'k' + i, i, party: { id: CID }, line }));
  const twinFlags = (lines) => KIT.markTwins(asItems(lines), { parsed: { lines } }).map((one) => !!one.twin);
  /* hand figures: opening 100.00, two receipts of 50.00 on one day: 150.00 then 200.00 */
  assert.deepStrictEqual(twinFlags([row(5000, 15000), row(5000, 20000)]), [false, true], 'a true second payment (oldest first): the balances add up');
  assert.deepStrictEqual(twinFlags([row(5000, 20000), row(5000, 15000)]), [false, true], 'a true second payment (newest first)');
  assert.deepStrictEqual(twinFlags([row(5000, 15000), row(5000, 15000)]), [false, false], 'a pasted copy prints the SAME balance: asked');
  assert.deepStrictEqual(twinFlags([row(5000, null), row(5000, null)]), [false, false], 'no balance: asked');
  assert.deepStrictEqual(twinFlags([row(0, 15000), row(0, 15000)]), [false, false], 'an amount of nothing proves nothing: asked');
  const between = [row(5000, 15000), { date: '2026-11-05', credit_minor: 0, debit_minor: 1200, balance_minor: 13800 }, row(5000, 18800)];
  assert.deepStrictEqual(twinFlags([between[0], between[1], between[2]]), [false, false, true], 'not neighbours: the chain between them adds up (150.00, minus 12.00, plus 50.00 = 188.00)');
  const broken = [between[0], { date: '2026-11-05', credit_minor: 0, debit_minor: 1200, balance_minor: 13000 }, row(5000, 18000)];
  assert.deepStrictEqual(twinFlags(broken), [false, false, false], 'the line between does not add up (150.00 minus 12.00 is not 130.00): asked');
  /* a row of the statement TEXT the parser leaves out (a heading, a subtotal, an empty row) never enters parsed.lines, so item.i is the row's place in parsed.lines and the chain compares the right lines */
  const placed = setup(null);
  assert.ok(placed.ctl.view().items.every((item) => placed.ctl.view().parsed.lines[item.i] === item.line), 'every item.i points at its own row of parsed.lines');
  ok('item.i is the place of the line in parsed.lines (the proof compares the right lines)');
  ok('a repeat is a twin only when the printed balances prove it: true second payment (both sort orders), pasted copy, no balance, zero amount, a chain between');

  /* 5 - a changed answer on who the line is forgets the second-payment choice */
  const edit = setup(70000);
  await edit.ctl.postReady();
  const editKey = edit.ctl.view().items[1].key;
  edit.ctl.secondPayment(editKey);
  edit.ctl.editParty(editKey, { status: 'existing', id: CID, name: 'Harbour Cafe' });
  await edit.ctl.postReady();
  assert.ok(!edit.calls[edit.calls.length - 1].acknowledge, 'a new answer on who it is asks the api again');
  ok('a changed party forgets the second-payment choice');

  console.log(ran + ' passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
