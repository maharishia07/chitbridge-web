'use strict';
/* CRM-265 (auditor walk, 11 Dec 2026): the Add party sheet takes ONE optional tax number, labelled by the pack's word (ABN · GSTIN · TRN), and saves it through the
   party's own edit route (supPatch / custGroup, body.tax_ids) with the phone and e-mail. A refusal from the server stays in the sheet under the box. Drives the real sheet in node.
   Sample numbers only: 12 345 679 016 and 98 765 432 122. Run: node tests/crm-add-tax-number.test.cjs */
const assert = require('assert');
let sent, boxes, html, closed, toasts, word;
const node = (id) => ({
  get value() { return boxes[id] || ''; },
  set value(v) { boxes[id] = v; },
  innerHTML: '',
  focus() {},
  addEventListener() {},
  closest: () => node.sheet,
  get textContent() { return boxes[id + ':text'] || ''; },
  set textContent(v) { boxes[id + ':text'] = v; }
});
node.sheet = { addEventListener(type, fn) { node.press = fn; } };
globalThis.document = { getElementById: (id) => node(id), querySelectorAll: () => [], querySelector: () => null };
globalThis.ui = { dialog(spec) { html = spec.body; } };
globalThis.esc = (text) => String(text);
globalThis.tx = (text) => text;
globalThis.closeModal = () => { closed = true; };
globalThis.toast = (text) => toasts.push(text);
globalThis.taxIdWord = () => word;
/* the server's side of the contract, only as far as the sheet reads it: a bad ABN is a refusal sentence, a spaced one is accepted */
globalThis.api = async (name, args) => {
  sent.push({ name, body: args && args.body });
  if (name === 'supPatch' && args.body.tax_ids && args.body.tax_ids[0].value.replace(/\s+/g, '') === '12345678901') {
    throw new Error('ABN: The ABN check digits do not match — a digit is wrong or two are swapped.');
  }
  if (name === 'supAdd') return { supplier: { supplier_list_id: 's1', name: 'x' } };
  if (name === 'custAdd') return { customer: { customer_list_id: 'c1', name: 'x' } };
  return { parties: [] };
};
const add = require(__dirname + '/../public/app/cap-crm-add.js');
const press = () => node.press({ target: { closest: () => ({ getAttribute: (key) => (key === 'data-pa' ? 'local' : null) }) } });
async function run(role, tax, packWord) {
  sent = [];
  boxes = { crm_addtax: tax, crm_addphone: '', crm_addemail: '' };
  closed = false;
  toasts = [];
  word = packWord;
  add.open({ q: 'Harbour Traders', role, found: false });
  await press();
  await new Promise((resolve) => setTimeout(resolve, 20));
}
(async () => {
  await run('supplier', '12 345 679 016', 'ABN');
  assert(/id="crm_addtax"/.test(html) && />ABN </.test(html), 'AU: one box labelled ABN');
  assert.strictEqual((html.match(/id="crm_addtax"/g) || []).length, 1, 'one tax box');
  const patch = sent.filter((one) => one.name === 'supPatch')[0];
  assert(patch && patch.body.tax_ids[0].scheme === 'ABN' && patch.body.tax_ids[0].value === '12 345 679 016', 'the spaced ABN goes to supPatch as tax_ids, the server cleans it: ' + JSON.stringify(patch));
  assert(closed, 'the sheet closes on a saved number');

  await run('supplier', '12 345 678 901', 'ABN');
  assert(!closed, 'a bad ABN keeps the sheet open');
  assert(/check digits/.test(boxes['crm_addtaxwhy:text'] || ''), 'the refusal sentence shows under the box: ' + boxes['crm_addtaxwhy:text']);

  await run('supplier', '', 'ABN');
  assert(!sent.some((one) => one.name === 'supPatch'), 'no number, no patch');
  assert(closed, 'optional: the add goes through without it');

  await run('customer', '98 765 432 122', 'ABN');
  assert(sent.some((one) => one.name === 'custGroup' && one.body.tax_ids[0].value === '98 765 432 122'), 'a customer takes it through the customer edit route');

  await run('both', '98 765 432 122', 'ABN');
  assert.strictEqual(sent.filter((one) => one.body && one.body.tax_ids).length, 2, 'both roles: the number is written on both lists');

  await run('supplier', '', 'GSTIN');
  assert(/>GSTIN </.test(html), 'IN: the box is labelled GSTIN');
  await run('supplier', '', 'TRN');
  assert(/>TRN </.test(html), 'AE: the box is labelled TRN');
  await run('supplier', '', 'Tax number');
  assert(!/id="crm_addtax"/.test(html), 'no stored kind for the pack (neutral / NZ): no box drawn');
  console.log('  ok  CRM-265: ABN/GSTIN/TRN label, spaced ABN saved via the edit route, bad ABN refused in the sheet, optional, both roles, no box without a stored kind');
  process.exit(0);
})().catch((error) => { console.log(error.stack || error); process.exit(1); });
