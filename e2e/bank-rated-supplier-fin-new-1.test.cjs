'use strict';
// @type: unit
/**
 * bank-rated-supplier-fin-new-1.test.cjs - FIN-new-1 (circle 4 Dec 2026): a GST-registered INDIA shop posts a money-out line from the Bank sheet.
 *
 * OWNS      the proof that (1) the statement controller's supplier() answer asks the BOOKS (the post adapter's taxHeads) to split the tax and lays the books' bill on the line (opts.supplier and opts.heads
 *           reach the engine's next suggest); a refusal of the number is kept in words and lays nothing; "no number, no credit" lays { none: true } and asks nothing; a new answer (resolveLine) voids both;
 *           (2) cap-bank-post.js sends a bill-door line as the Books Pay-expense body (kind expense, the WHOLE figure as amount_minor, tax_rate, supplier_gstin, NO input_tax_minor, NO amount) and never batches it;
 *           (3) every other line's body is byte-for-byte what it was (a one-head AU line: net amount + input_tax_minor; the "no number" line: the whole figure, no tax keys).
 *           The engines are stand-ins here (the real split is the api's and is proved by the circle4c IN run on a SIT box).
 * CALLED BY ci.yml (the unit checks): node e2e/bank-rated-supplier-fin-new-1.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'),
  assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
require(pub('app/shop-time.js'));
const P = require(pub('app/bank-preview.js')),
  POST = require(pub('app/cap-bank-post.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const LINE = { date: '2026-10-05', narration: 'Zenith Stationers', debit_minor: 11800, credit_minor: 0 };
const REF = 'bank:' + 'a'.repeat(23) + '0-1';
const BILL = { taxable: 100, cgst: 9, sgst: 9, igst: 0, cess: 0, total: 118 };
/** the engine as the contract says it: a rated pack's proposal asks the number, then waits for the books' split, then is ready (the real rules are engines tests/bank-rated-pack-fin-new-1) */
function engines(seen) {
  return {
    recon: {
      parse: () => ({ ok: true, lines: [LINE], warnings: [], skipped: [], opening_minor: 0, closing_minor: -11800 }),
      match: () => ({ matched: [], unmatched_stmt: [Object.assign({ i: 0 }, LINE)], unmatched_ledger: [] }),
      suggest: (line, o) => {
        seen.suggest.push(o);
        const answered = o.supplier && (o.supplier.none ? 'none' : 'gstin');
        const tax = { kind: 'gst_18', rate: 18, tax_minor: o.heads ? 1800 : 0, door: 'bill', supplier_answer: answered || null, supplier_gstin: (o.supplier && o.supplier.gstin) || null, heads: o.heads ? { rate: 18, cgst: 9, sgst: 9 } : null, gross_minor: 11800 };
        const needs = !answered ? 'supplier_gstin' : answered === 'gstin' && !o.heads ? 'tax_heads' : undefined;
        return { event: { type: 'expense', class: 'electricity', date: line.date, amount: 118 }, tax, needs, basis: 'taught' };
      }
    },
    project: {
      refsOf: (lines) => lines.map(() => REF),
      project: (lines, proposals) => ({
        ok: true,
        currency: 'INR',
        lines: [{ i: 0, state: 'proposed', ready: !proposals[0].needs, blockers: proposals[0].needs ? [proposals[0].needs] : [], ref: REF, entry: { lines: [] }, party: null, tax: proposals[0].tax }],
        ledger: [],
        brs: null,
        totals: null,
        counts: { lines: 1, in_books: 0, proposed: 1, ready: proposals[0].needs ? 0 : 1, needs_you: 0 },
        parties_to_create: []
      })
    }
  };
}
const make = (taxHeads) => {
  const seen = { suggest: [], asked: [] };
  const post = async () => ({ ok: true });
  post.taxHeads = async (ask) => (seen.asked.push(ask), taxHeads(ask));
  const ctl = P.create({ engine: engines(seen), currency: 'INR', statementCurrency: () => 'INR', account: 'Demo', ledger: () => ({ lines: [], opening_minor: 0 }), post, lockedMonth: () => null });
  ctl.load('x', 'f.csv');
  return { ctl, seen };
};
const only = (ctl) => ctl.view().items[0];

(async () => {
  /* the controller */
  const a = make(async () => ({ ok: true, bill: BILL }));
  assert.strictEqual(only(a.ctl).needs, 'supplier_gstin', 'asks the number first');
  const said = await a.ctl.supplier(REF, { gstin: ' 27aakcs5678m1zx ' });
  assert.strictEqual(said.ok, true);
  assert.deepStrictEqual(a.seen.asked[0], { class: 'electricity', date: '2026-10-05', gross_minor: 11800, rate: 18, gstin: '27AAKCS5678M1ZX', ref: REF }, 'the books are asked with the whole figure, the rate and the trimmed upper-case number');
  const last = a.seen.suggest[a.seen.suggest.length - 1];
  assert.deepStrictEqual(last.supplier, { gstin: '27AAKCS5678M1ZX' });
  assert.deepStrictEqual(last.heads, BILL, "the books' bill reaches the engine as given");
  assert.strictEqual(only(a.ctl).ready, true);
  ok('supplier(): the books split the tax, the bill reaches the engine, the line is ready');

  const refused = make(async () => ({ ok: false, why: 'The supplier GSTIN is not right: the check character does not match. Nothing was posted.' }));
  const no = await refused.ctl.supplier(REF, { gstin: '27AAKCS5678M1ZX' });
  assert.strictEqual(no.ok, false);
  assert.ok(/not right/.test(no.why));
  assert.strictEqual(refused.seen.suggest[refused.seen.suggest.length - 1].supplier, undefined, 'a refused number lays nothing');
  assert.strictEqual(only(refused.ctl).needs, 'supplier_gstin');
  assert.strictEqual((await refused.ctl.supplier(REF, { gstin: '' })).ok, false);
  ok('a number the books refuse is said in the books\' words and lays nothing; a blank is asked for');

  const none = make(async () => assert.fail('"no number" asks the books nothing'));
  assert.strictEqual((await none.ctl.supplier(REF, { none: true })).ok, true);
  assert.deepStrictEqual(none.seen.suggest[none.seen.suggest.length - 1].supplier, { none: true });
  assert.strictEqual(only(none.ctl).ready, true);
  assert.strictEqual(none.seen.asked.length, 0);
  ok('no number, no credit: { none: true }, the books are not asked, the line is ready');

  assert.strictEqual((await make(async () => ({ ok: true, bill: BILL })).ctl.supplier('bank:unknown-1', { gstin: 'X' })).ok, false);
  ok('a line that is not on the statement is refused');

  /* the body */
  const billItem = { ref: REF, event: { type: 'expense', class: 'electricity', date: '2026-10-05', amount: 100, narration: 'n', paid_from: 'bank' }, tax: { door: 'bill', supplier_answer: 'gstin', supplier_gstin: '27AAKCS5678M1ZX', rate: 18, tax_minor: 1800, gross_minor: 11800 } };
  const body = POST.bodyOf(billItem, 'party-1', null);
  assert.deepStrictEqual(body, { kind: 'expense', date: '2026-10-05', narration: 'n', client_ref: REF, class: 'electricity', paid_from: 'bank', amount_minor: 11800, tax_rate: '18', supplier_gstin: '27AAKCS5678M1ZX' });
  assert.strictEqual(body.input_tax_minor, undefined);
  assert.strictEqual(POST.adapter({ api: async () => ({}) }).batchable(billItem), false);
  ok('a bill-door line is the Pay-expense body: the whole figure, the rate, the number; no tax figure, no amount; one at a time');

  const oneHead = { ref: REF, event: { type: 'expense', class: 'electricity', date: '2026-10-05', amount: 300, narration: 'n', paid_from: 'bank' }, tax: { kind: 'taxable', rate: 10, tax_minor: 3000, credit: true, direction: 'input', invoice_answer: 'held' } };
  assert.deepStrictEqual(POST.bodyOf(oneHead, null, null), { kind: 'expense', date: '2026-10-05', amount: 300, narration: 'n', client_ref: REF, class: 'electricity', paid_from: 'bank', input_tax_minor: 3000, tax_invoice: 'held' });
  const noCredit = { ref: REF, event: { type: 'expense', class: 'electricity', date: '2026-10-05', amount: 118, narration: 'n', paid_from: 'bank' }, tax: { door: 'bill', supplier_answer: 'none', rate: 18, tax_minor: 0, gross_minor: 11800 } };
  assert.deepStrictEqual(POST.bodyOf(noCredit, null, null), { kind: 'expense', date: '2026-10-05', amount: 118, narration: 'n', client_ref: REF, class: 'electricity', paid_from: 'bank' });
  ok('one-head (AU) and "no number" bodies are exactly what they were: net + input_tax_minor · the whole figure with no tax key');

  console.log(ran + ' checks passed');
})().catch((failure) => {
  console.error(failure);
  process.exit(1);
});
