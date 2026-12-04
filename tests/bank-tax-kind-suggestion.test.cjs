'use strict';
/**
 * tests/bank-tax-kind-suggestion.test.cjs — W-18: a bank line that asks "Does this carry GST? Say what kind it is." shows the PACK's suggestion selected, with its reason; it never answers for the owner.
 * OWNS      both directions: a suggestion → that kind is `selected` and the reason is shown; no suggestion (or a kind the list lacks) → "Choose" stays selected and no reason; the button is still the only way to answer.
 * CALLED BY CI (tests/*.test.cjs). Offline: the painter is built on a hand ctx; the matcher itself (CBBankEntry.suggestTaxKind, the pack's bank.suggest rows) is tested in the engines repo (tests/bank-suggest-tax-kind.test.js).
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const assert = require('assert');
globalThis.CBBankPreview = {};
const Asks = require('../public/app/bank-preview-ui-asks.js');
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const kinds = [{ id: 'taxable', name: 'Taxable supply' }, { id: 'input_taxed', name: 'Input-taxed supply' }];
const options = (list, valueOf, nameOf, picked) => '<option value="">Choose</option>' + list.map((one) => '<option value="' + esc(valueOf(one)) + '"' + (picked && picked === valueOf(one) ? ' selected' : '') + '>' + esc(nameOf(one)) + '</option>').join('');
const ctxOf = (suggestion) => { const ctx = { cfg: {}, escapeHtml: esc, dataKey: () => '', taxWordOf: () => 'GST', chartOf: () => ({ taxKinds: kinds, expense: [], income: [] }), optionsOf: options, suggestionOf: () => suggestion }; Asks.build(ctx); return ctx; };
let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('  ok  ' + name); };
const item = { key: 'L1', line: { narration: 'ACCOUNT FEE' } };

t('a suggestion: its kind is selected and its reason is shown', () => {
  const html = ctxOf({ kind: 'input_taxed', why: 'A fee the bank charges to keep your account is input-taxed.' }).taxKindBox(item);
  assert.ok(/<option value="input_taxed" selected>/.test(html), 'input_taxed selected');
  assert.ok(!/<option value="taxable" selected>/.test(html) && !/<option value="" selected>/.test(html));
  assert.ok(/bd-tax-suggest/.test(html) && /input-taxed/.test(html), 'the reason is shown');
  assert.ok(/data-act="taxuse"/.test(html), 'the owner still presses Use this');
});
t('no suggestion: nothing is selected, no reason (as before)', () => {
  const html = ctxOf(null).taxKindBox(item);
  assert.ok(!/ selected>/.test(html) && !/bd-tax-suggest/.test(html));
});
t('a suggested kind the country list does not have is ignored', () => {
  const html = ctxOf({ kind: 'no_such_kind', why: 'x' }).taxKindBox(item);
  assert.ok(!/ selected>/.test(html) && !/bd-tax-suggest/.test(html));
});
t('an engine without the matcher (older vendored copy): no suggestion, no error', () => {
  const ctx = ctxOf(null); delete ctx.suggestionOf;
  assert.ok(!/ selected>/.test(ctx.taxKindBox(item)));
});
console.log('  ' + pass + ' checks');
