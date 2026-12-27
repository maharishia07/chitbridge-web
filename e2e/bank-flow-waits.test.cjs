/* bank-flow-waits.test.cjs - a ticked line with no tax invoice to hand keeps its tax and is posted as not asked, so the return holds the credit (walk 27 Dec).
 * HAND  118.50 and 131.00 carry 10.77 and 11.91 of GST: 22.68 waits, neither is claimed and neither is lost. A line the pack asks nothing of (64.20) is unchanged.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert');
const kit = require('../public/app/bank-preview-line.js');

const line = (tax_minor, invoice_answer) => ({ tax: { tax_minor, credit: true, invoice_answer } });

test('an empty tick: the tax stays on the entry and is marked not asked', () => {
  const out = [1077, 1191].map((tax) => kit.waitingInvoice(line(tax, 'held'), 'waits').tax);
  assert.deepStrictEqual(out.map((tax) => tax.invoice_answer), ['not_asked', 'not_asked']);
  assert.strictEqual(out[0].tax_minor + out[1].tax_minor, 2268);
});
test('a ticked box stays held, and a line that was asked nothing is not touched', () => {
  assert.strictEqual(kit.waitingInvoice(line(1077, 'held'), 'held').tax.invoice_answer, 'held');
  assert.strictEqual(kit.waitingInvoice(line(584, null), 'waits').tax.invoice_answer, null);
});
