'use strict';
// @guard
/**
 * tests/basowed-1224-one-figure.test.cjs — basowed-1224 (rehearse-1224 R01 + critic C01): for ONE shop the Dashboard's tax tile, the BAS page headline of each quarter and the To do row
 * show the SAME amounts, and every one is the server's own figure (nothing is added on the page).
 * The answers below are the api's, read on sit-grund from the demo cafe (demo5 round bo1, api develop 6eb285c2 + branch basowed-1224, 25 Dec 2026). Hand figures (AUD):
 *   FY27 Q1, CLOSED and never paid: GST 830.00 (no PAYG on a BAS before 1 Oct 2026, the AU pack's rule) due 28 Oct 2026
 *   FY27 Q2, open: GST 616.00 + PAYG withheld 1,000.00 = 1,616.00 due 28 Feb 2027
 *   PAYG withheld Jul-Sep 1,500.00: owed in the ledger, on no return. The ledgers owe 3,946.00 in all = 830.00 + 1,500.00 + 1,616.00.
 * Runs the REAL painters (lifted into a vm sandbox): cap-books-overview.js ovOwesEarlier · ovOwedParts · ovOwedPart, cap-period-close.js peReturnToPay and its helpers. No browser, no network.
 */
const vm = require('vm');
const assert = require('assert');
const { liftFns } = require('../e2e/lib/lift-fn.cjs');

const money = (minor) => 'A$' + (minor / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 });
const sandbox = vm.createContext({
  tx: (text) => text, txf: (text, values) => text.replace(/\{(\w+)\}/g, (match, key) => values[key]), esc: (text) => String(text),
  ovMoney: money, peMoney: money, bkMinorText: (minor) => (minor / 100).toFixed(2), peTaxWord: () => 'GST',
  CBLocale: { date: (ms, how) => new Date(ms).toLocaleDateString('en-AU', Object.assign({ timeZone: 'UTC' }, how)) }
});
vm.runInContext(liftFns('public/app/helpers.js', ['shopDay']), sandbox); /* the page's own day writer, not a copy of it */
vm.runInContext(liftFns('public/app/cap-books-overview.js', ['ovOwesEarlier', 'ovOwedPart', 'ovOwedParts']), sandbox);
vm.runInContext(liftFns('public/app/cap-period-close.js', ['peReturnToPay', 'peToPayParts', 'peToPayWords', 'peToPayCopyLines', 'peReturnClosedCard']), sandbox);
sandbox.bkDate = (day) => day; /* the closed card's day writer: the day itself is enough here */

/* the api's answers for the one shop */
const taxLine = { payable_minor: 161600, owed_total_minor: 394600, period_label: 'FY27 Q2 (Oct–Dec 2026)', due_date: '2027-02-28', form: 'BAS', short: 'BAS', net_minor: 61600, gst_minor: 61600,
  earlier: { payable_minor: 233000, before: '2026-10-01', counted: false, returns: [{ period: '2026-Q1', label: 'FY27 Q1 (Jul–Sept 2026)', due_date: '2026-10-28', payable_minor: 83000, overdue: true }], overdue_minor: 83000, other_minor: 150000 } };
const returnQ1 = { currency: 'AUD', payable_minor: 83000, net_minor: 83000, payg_payable_minor: 0, total_payable_minor: 83000, closed_state: { closed: true, paid_minor: 0, paid_on: null, still_to_pay_minor: 83000, still_payg_minor: 0, still_total_minor: 83000 } };
const returnQ2 = { currency: 'AUD', payable_minor: 61600, net_minor: 61600, payg_payable_minor: 100000, total_payable_minor: 161600 };
const todoRow = { kind: 'gst_due', count: 1, items: [{ period: '2026-Q1', name: 'FY27 Q1 (Jul–Sept 2026)', due: '2026-10-28', overdue: true, owed_minor: 83000, currency: 'AUD' }] };

let pass = 0;
const it = (name, run) => { run(); pass++; console.log('  ok   ' + name); };
const parts = sandbox.ovOwedParts(taxLine).split('<br>');

it('the Dashboard tile shows what the ledgers owe in all (the api total 3,946.00) once something is owed from before this period', () => {
  assert.strictEqual(sandbox.ovOwesEarlier(taxLine), true);
  assert.strictEqual(sandbox.ovOwesEarlier(Object.assign({}, taxLine, { earlier: undefined })), false, 'nothing earlier: the tile stays the period figure, as before');
  assert.strictEqual(sandbox.ovOwesEarlier(Object.assign({}, taxLine, { owed_total_minor: undefined })), false, 'an older api sends no total: the tile stays as before');
});
it('each part is named with its own due day: the closed, unpaid Q1 (overdue), what no return holds, then this period', () => {
  assert.deepStrictEqual(parts, ['FY27 Q1 (Jul–Sept 2026) A$830.00 due 28 Oct 2026 · overdue', 'On no return A$1,500.00', 'FY27 Q2 (Oct–Dec 2026) A$1,616.00 due 28 Feb 2027']);
});
it('C01: the BAS headline of the open Q2 is GST + PAYG withheld (the api total_payable_minor), its parts named; Copy carries the same lines', () => {
  const toPay = sandbox.peReturnToPay(returnQ2);
  assert.strictEqual(toPay.label + ' ' + money(toPay.minor), 'To pay A$1,616.00');
  assert.strictEqual(sandbox.peToPayWords(returnQ2, money), 'GST A$616.00 + PAYG withheld A$1,000.00');
  assert.deepStrictEqual(Array.from(sandbox.peToPayCopyLines(returnQ2)), ['To pay\t1616.00', 'GST\t616.00', 'PAYG withheld\t1000.00']);
});
it('the BAS headline of the CLOSED Q1 says what is still to pay (closed_state.still_total_minor): a close is not a payment', () => {
  const toPay = sandbox.peReturnToPay(returnQ1);
  assert.strictEqual(toPay.label + ' ' + money(toPay.minor), 'Still to pay A$830.00');
});
it('closed AND paid (after the Q1 payment, still 0): the headline is the amount of the return again, never "Still to pay A$0.00"; Copy and Print always carry the amount of the return', () => {
  const paid = Object.assign({}, returnQ1, { closed_state: { closed: true, paid_minor: 83000, paid_on: '2026-12-25', still_to_pay_minor: 0, still_payg_minor: 0, still_total_minor: 0 } });
  assert.strictEqual(sandbox.peReturnToPay(paid).label + ' ' + money(sandbox.peReturnToPay(paid).minor), 'To pay A$830.00');
  assert.deepStrictEqual(Array.from(sandbox.peToPayCopyLines(returnQ1)), ['To pay\t830.00', 'GST\t830.00', 'PAYG withheld\t0.00']);
  /* a GST refund beside PAYG (HAND: 1A 26.50 - 1B 40.00 = 13.50 back; PAYG 520.00 to pay): Copy names the refund, as Print and both files do */
  const refundBeside = Object.assign({}, returnQ1, { closed_state: null, net_minor: -1350, payable_minor: 0, payg_payable_minor: 52000, total_payable_minor: 52000 });
  assert.deepStrictEqual(Array.from(sandbox.peToPayCopyLines(refundBeside)), ['To pay\t520.00', 'GST\t0.00', 'PAYG withheld\t520.00', 'GST refund due\t13.50']);
});
it('ONE figure per quarter on the three screens: Dashboard part = BAS headline = To do item (Q1 830.00), Dashboard part = BAS headline (Q2 1,616.00)', () => {
  const dashboardQ1 = taxLine.earlier.returns[0].payable_minor, dashboardQ2 = taxLine.payable_minor;
  assert.strictEqual(dashboardQ1, sandbox.peReturnToPay(returnQ1).minor);
  assert.strictEqual(dashboardQ1, todoRow.items[0].owed_minor);
  assert.strictEqual(dashboardQ2, sandbox.peReturnToPay(returnQ2).minor);
  assert.ok(parts[0].includes(money(sandbox.peReturnToPay(returnQ1).minor)) && parts[2].includes(money(sandbox.peReturnToPay(returnQ2).minor)), 'the painted text carries the same amounts');
});
it('a return with one figure (NZ, AE, India: no total_payable_minor) keeps its headline: To pay, or Refund due below zero; a BAS with nothing to pay and a refund stays Refund due', () => {
  assert.deepStrictEqual([sandbox.peReturnToPay({ net_minor: 235000 }).label, sandbox.peReturnToPay({ net_minor: 235000 }).minor, sandbox.peToPayWords({ net_minor: 235000 }, money)], ['To pay', 235000, '']);
  assert.deepStrictEqual([sandbox.peReturnToPay({ net_minor: -38400 }).label, sandbox.peReturnToPay({ net_minor: -38400 }).minor], ['Refund due', 38400]);
  assert.strictEqual(sandbox.peReturnToPay({ net_minor: -38400, payable_minor: 0, payg_payable_minor: 0, total_payable_minor: 0 }).label, 'Refund due');
  const withheld = { currency: 'AUD', net_minor: -38400, payable_minor: 0, payg_payable_minor: 100000, total_payable_minor: 100000 };
  assert.strictEqual(sandbox.peReturnToPay(withheld).minor, 100000, 'PAYG is still to pay; the GST refund is said beside it, never taken off');
  assert.strictEqual(sandbox.peToPayWords(withheld, money), 'GST A$0.00 + PAYG withheld A$1,000.00 · GST refund due A$384.00');
});
it('ACC-626: a closed, paid quarter with another quarter owing says the server total for all periods, and nothing when the server sends none', () => {
  const card = (state) => sandbox.peReturnClosedCard({ currency: 'AUD', period: { label: 'Q1' }, closed_state: Object.assign({ closed: true, paid_minor: 83000, paid_on: '2026-12-25', still_to_pay_minor: 0 }, state) });
  assert.ok(card({ still_all_periods_minor: 161600 }).includes('A$1,616.00 still to pay for all periods'));
  assert.ok(!card({}).includes('for all periods'));
});
it('guard: the pages add nothing: no sum of the parts in either painter (the totals are the api keys owed_total_minor, total_payable_minor, still_total_minor)', () => {
  const text = liftFns('public/app/cap-books-overview.js', ['ovOwesEarlier', 'ovOwedPart', 'ovOwedParts']) + liftFns('public/app/cap-period-close.js', ['peReturnToPay', 'peToPayParts', 'peToPayWords']);
  assert.ok(!/reduce\(|_minor\s*\+\s*|\+\s*Number\(/.test(text), 'no addition of money on the page');
  assert.ok(/owed_total_minor/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-books-overview.js'), 'utf8')));
});
console.log(pass + ' passed');
