/* e2e/books-doc.test.cjs — public/app/books-doc.js (W-17): the one simple form for a sales invoice or a supplier bill
 * OWNS      the unit proof for CBBooksDoc: the form asks for the party, the day, the amount and the tax (the pack's one rate is the smart default, several rates ask), the rest sits behind More;
 *           Save sends ONE event with the typed price tax-inclusive and the chosen tax rate, adds nothing up, and a refusal is the server's own sentence; a seat that may not post is told why;
 *           every label goes through the string layer (tx) and the module sets no colour of its own
 * CALLED BY node e2e/books-doc.test.cjs (offline, no browser: a fake page and a fake api)
 * FLOW      load the module into a fake page -> open -> fill the fake fields -> press Save -> read the call that was sent and the words shown
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * MIN walk (no browser walk of this form yet: this file drives the same functions on a fake page; the clicks are counted below from the form's own controls)
 * MIN cream-and-dark-1366-390 (only the shared ui parts draw; the refusal sentence wears the shared pe-bad class)
 * MIN aa-contrast (the shared select, field and action parts carry the contrast; the refusal wears the shared error class)
 * MIN could-not-read-words (a failed read says "Could not open the form."; a refusal is the server's sentence)
 * MIN string-layer (every label is passed through tx)
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-doc.js'), 'utf8').split('\r\n').join('\n');
const picker = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'state-pick.js'), 'utf8'); /* the one state list, loaded beside the form as books-start.js does */
const lines = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-doc-lines.js'), 'utf8'); /* the form's lines, loaded beside it as books-start.js does */
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

function page(replyOverride, crmParties) {
  const calls = [], said = [], values = {}, dialogs = [];
  const world = {
    calls, said, values, dialogs, tabs: [],
    tx: (words) => words, esc: (text) => String(text),
    BK: { dues: { c1: { party_id: 'c1', name: 'Harbour Walk Trading', side: 'customer' }, s1: { party_id: 's1', name: 'Kumar Traders', side: 'supplier' } } },
    bkPartyLabel: (id, name) => name, bkToday: () => '2026-10-05', bkCur: () => 'AUD', bkMoney: (minor) => String(minor),bkRef: () => 'ref-1', bkUncheckedWords: () => 'Could not check this entry',bkWhy: (failure, fallback) => (failure && failure.message) || fallback,
    bkMoneyInput: (o) => '<input id="' + o.id + '">', bkMoneyRead: () => world.minor,
    CBUiMoney: { minorText: (minor) => String(minor).replace(/(\d\d)$/, '.$1') },
    toast: (words) => said.push(words), closeModal: () => said.push('closed'), bkTab: (tab) => world.tabs.push(tab),
    booksDuesLoad: async () => null,
    ...(crmParties ? { crmPartiesAll: async () => ({ parties: crmParties }) } : {}),
    api: async (key, opts) => {
      calls.push([key, opts ? JSON.stringify(opts.body || null) : null]);
      if (key === 'profileGet') return { invoice_party: { state_code: world.shopState || null } };
      if (key === 'booksEvents') return replyOverride || { may: { post: { ok: true } }, picks: { expense_class: [{ role: 'rent', name: 'Rent' }, { role: 'sundry_expense', name: 'Sundry expense' }] }, events: [{ kind: 'expense', fields: [{ key: 'tax_rate', options: [{ v: '0', l: 'No GST' }, { v: '10', l: '10% GST included' }] }] }] };
      if (world.refuse) throw Object.assign(new Error(world.refuse), { data: world.needs ? { needs: world.needs } : world.code ? { code: world.code } : null }); /* the shape core-answers.errorFacts gives: the answer's body is e.data */
      return { ok: true, entry_no: 'SAL/2026-27/000001' };
    },
    ui: {
      select: (o) => '<select id="' + o.id + '" data-value="' + o.value + '">' + (o.options || []).map((item) => '<option value="' + item.value + '">' + item.label + '</option>').join('') + '</select>',
      field: (o) => '<input id="' + o.id + '" data-kind="' + o.kind + '"' + (o.value === true ? ' checked' : '') + '>',
      action: (name, o) => { assert.strictEqual(typeof name, 'string', 'ui.action(name, options)'); return '<button data-testid="' + (o.testid || name) + '"></button>'; },
      dialog: (o) => { dialogs.push(o); }
    },
    document: { getElementById: (id) => (id in values ? { value: values[id], checked: values[id] === true } : (id === 'bd_said' ? { set textContent(v) { said.push('said:' + v); } } : null)), querySelector: () => world.more },
    more: { open: false },
    minor: 110000
  };
  world.ui.field.read = (id) => ({ value: /^bd_amount/.test(id) ? String(world.minor / 100) : String(values[id] === undefined ? '' : values[id]) }); /* the price box is read as a number, every decimal kept */
  vm.createContext(world);
  vm.runInContext(picker, world);
  vm.runInContext(lines, world);
  world.setTimeout = setTimeout;
  world.clearTimeout = clearTimeout;
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-doc-save.js'), 'utf8'), world);
  vm.runInContext(source + '\nthis.CBBooksDoc = CBBooksDoc;', world);
  return world;
}
const press = (world) => world.dialogs[0].actions[1].options.onPress();

(async () => {
  /* the smart defaults and the pure helpers */
  const helpers = page().CBBooksDoc;
  const one = helpers.taxChoicesOf({ events: [{ kind: 'expense', fields: [{ key: 'tax_rate', options: [{ v: '0', l: 'No GST' }, { v: '10', l: '10% GST included' }] }] }] });
  assert.strictEqual(helpers.defaultRate(one), '10', 'one taxed rate is the default');
  assert.strictEqual(helpers.defaultRate(one.concat([{ value: '5', label: '5%' }])), '', 'several rates ask, nothing is guessed');
  /* ACC-514: the shop's own start (the server's tax_rate.default) wins; a bill whose pack says the start needs the supplier's number starts on No tax until it is on file; an unregistered shop starts on "0"; no server start = the old rule */
  const india = one.concat([{ value: '5', label: '5%' }, { value: '18', label: '18%' }]);
  const readDefault = (def, needs) => helpers.taxDefaultOf({ events: [{ kind: 'expense', fields: [{ key: 'tax_rate', default: def, default_needs_supplier_number: needs, options: [] }] }] });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(readDefault('18', true))), { value: '18', needsNumber: true }, 'the field carries the start and the bill rule');
  assert.strictEqual(helpers.taxDefaultOf({ events: [{ kind: 'expense', fields: [{ key: 'tax_rate', options: [] }] }] }), null, 'no start named: null');
  assert.strictEqual(helpers.defaultRate(india, readDefault('18', false), true), '18', 'IN invoice: the shop start 18 (several rates no longer fall to No GST)');
  assert.strictEqual(helpers.defaultRate(india, readDefault('18', true), true), '18', 'IN bill, supplier number on file: 18');
  assert.strictEqual(helpers.defaultRate(india, readDefault('18', true), false), '0', 'IN bill, no supplier number: No tax (0), never 18');
  assert.strictEqual(helpers.defaultRate(india, readDefault('0', false), true), '0', 'a shop that is not registered starts on No tax');
  assert.strictEqual(helpers.defaultRate(india, readDefault('12.5', false), true), '', 'a start that is not one of the choices is never used: the person picks');
  assert.strictEqual(helpers.defaultRate(one, readDefault('10', false), true), '10', 'AU: the same rule gives its one rate');
  assert.strictEqual(helpers.defaultRate(one, null, true), '10', 'no server start: the old rule, unchanged');
  assert.strictEqual(helpers.numberOnFile('sale_invoice', 'x', ''), true, 'an invoice never asks for a supplier number');
  assert.strictEqual(helpers.numberOnFile('supplier_bill', 'x', '27AAPFU0939F1ZV'), true, 'a typed number counts');
  assert.strictEqual(helpers.numberOnFile('supplier_bill', 'x', ''), false, 'no party, no number: not on file');
  ok('ACC-514: the starting tax is the server start, a bill waits for the supplier number, an unregistered shop starts on No tax');
  assert.strictEqual(helpers.defaultAccount([{ role: 'rent' }, { role: 'sundry_expense' }]), 'sundry_expense');
  assert.strictEqual(helpers.dueDay('terms', '2026-10-05'), undefined);
  assert.strictEqual(helpers.dueDay('receipt', '2026-10-05'), '2026-10-05');
  assert.strictEqual(helpers.dueDay('30', '2026-10-05'), '2026-11-04');
  ok('smart defaults: the one taxed rate, the sundry account, their terms; several rates ask');

  /* ACC-493: a party on file who owes nothing is in the pick list (the first bill / invoice of a new shop); both directions */
  const onFile = [
    { party_id: 's2', name: 'Fresh Start Supplies', kind: 'business', roles: { supplier: true } },
    { party_id: 'c2', name: 'New Customer Pty', kind: 'business', roles: { customer: true } },
    { party_id: 'w1', name: 'Walk-in', kind: 'walk-in', roles: { customer: true } },
    { party_id: 's1', name: 'Kumar Traders', kind: 'business', roles: { supplier: true } }
  ];
  const firstBill = page(undefined, onFile);
  await firstBill.CBBooksDoc.open('supplier_bill', 'payables');
  const billBody = firstBill.dialogs[0].body;
  assert.ok(/<option value="s2">Fresh Start Supplies/.test(billBody), 'a supplier who owes nothing is offered');
  assert.strictEqual((billBody.match(/<option value="s1">/g) || []).length, 1, 'a supplier with dues is named once');
  assert.ok(!/value="c2"|value="w1"/.test(billBody), 'a customer or a walk-in is not offered on a bill');
  const firstInvoice = page(undefined, onFile);
  await firstInvoice.CBBooksDoc.open('sale_invoice', 'receivables');
  assert.ok(/<option value="c2">New Customer Pty/.test(firstInvoice.dialogs[0].body) && !/value="w1"|value="s2"/.test(firstInvoice.dialogs[0].body), 'a customer who owes nothing is offered; a walk-in is not');
  const dueOnly = page();
  await dueOnly.CBBooksDoc.open('supplier_bill', 'payables');
  assert.ok(/<option value="s1">Kumar Traders/.test(dueOnly.dialogs[0].body) && !/value="s2"/.test(dueOnly.dialogs[0].body), 'with no party list the dues list still stands');
  ok('ACC-493: every supplier/customer on file is pickable (no dues needed), once each, no walk-ins');
  /* ACC-514, twin order: against an api that does not send `default` / `default_needs_supplier_number` yet (several rates, no start named) the form opens with no error, no hint and no guessed rate: it keeps today's behaviour */
  const olderApi = page({ may: { post: { ok: true } }, picks: { expense_class: [{ role: 'sundry_expense', name: 'Sundry expense' }] }, events: [{ kind: 'expense', fields: [{ key: 'tax_rate', options: [{ v: '0', l: 'No GST' }, { v: '5', l: '5%' }, { v: '18', l: '18%' }] }] }] });
  await olderApi.CBBooksDoc.open('sale_invoice', 'receivables');
  assert.strictEqual(olderApi.said.length, 0, 'no toast, no error: ' + JSON.stringify(olderApi.said));
  assert.ok(olderApi.dialogs.length === 1 && /id="bd_tax" data-value=""/.test(olderApi.dialogs[0].body), 'several rates and no start from the server: nothing is guessed, the person picks');
  ok('ACC-514: an api that sends no start leaves the form as today (no error, no guessed rate)');

  /* the invoice: one dialog, one main action, the rest behind More */
  const invoice = page();
  await invoice.CBBooksDoc.open('sale_invoice', 'receivables');
  const dialog = invoice.dialogs[0];
  assert.ok(dialog && /^POP\d{3}$/.test(dialog.pop) && dialog.actions.length === 2, 'one dialog: Cancel and one main action');
  assert.ok(dialog.actions[1].options.label === 'Save invoice' && dialog.actions[1].options.verb === 'SAVE');
  assert.ok(/<details/.test(dialog.body) && /bd_party/.test(dialog.body) && /bd_amount/.test(dialog.body) && /bd_tax/.test(dialog.body), 'party, amount and tax are on the form');
  assert.ok(!/bd_account/.test(dialog.body), 'an invoice has no account to pick');
  assert.ok(dialog.body.indexOf('<details') > dialog.body.indexOf('bd_tax'), 'the detail (number, due, what for) is behind More');
  ok('the invoice is one dialog with Cancel and one main action; the detail opens on demand');

  /* Save with a missing answer says so and sends nothing */
  Object.assign(invoice.values, { bd_party: '', bd_date: '2026-10-05', bd_tax: '10', bd_what: 'Services', bd_due: 'terms', bd_no: '' });
  await press(invoice);
  assert.ok(invoice.said.some((words) => /Pick the customer first/.test(words)));
  assert.ok(!invoice.calls.some((call) => call[0] === 'booksEventPost'), 'nothing is sent without a customer');
  ok('a missing answer is said in words and nothing is sent');

  /* Save sends one event: the typed price (tax-inclusive) and the chosen rate, nothing added up here */
  invoice.values.bd_party = 'c1';
  invoice.values.bd_due = '30';
  invoice.values.bd_no = 'INV-1';
  await press(invoice);
  const sent = JSON.parse(invoice.calls.filter((call) => call[0] === 'booksEventPost').pop()[1]);
  assert.deepStrictEqual(sent, { event: 'sale_invoice', client_ref: 'ref-1', date: '2026-10-05', price_includes_tax: 'true', lines: [{ name: 'Services', qty: 1, unit_price: 1100, gst_rate: 10 }], customer: 'c1', doc_no: 'INV-1', due_date: '2026-11-04' });
  assert.deepStrictEqual(invoice.tabs, ['receivables'], 'the list it was opened from reads again');
  assert.ok(invoice.said.some((words) => /Invoice saved\. SAL\/2026-27\/000001/.test(words)));
  ok('Save sends ONE sale_invoice: the typed price, tax-inclusive, the chosen rate, the due day; the list reads again');

  /* a refusal is the server's sentence and the form stays */
  const refused = page();
  await refused.CBBooksDoc.open('sale_invoice', 'receivables');
  Object.assign(refused.values, { bd_party: 'c1', bd_date: '2026-10-05', bd_tax: '10', bd_what: 'Services', bd_due: 'terms', bd_no: '' });
  refused.refuse = 'This customer is connected to you on ChitBridge. Send the invoice to them instead.';
  await press(refused);
  assert.ok(refused.said.some((words) => /said:This customer is connected to you/.test(words)));
  assert.ok(!refused.said.includes('closed'), 'the form stays open as typed');
  ok('a refusal (PARTY_ON_RAIL) is the server\'s own sentence under the button; the form stays');

  /* ACC-524 (Athi 11 Dec 2026, "ask for state"): the api says PARTY_STATE_MISSING; the picker (the one state table) shows, the answer is saved on the customer's list row, then the same press posts again */
  const stated = page(undefined, [{ party_id: 'c3', name: 'Local Customer', kind: 'business', roles: { customer: true }, customer: { list_id: 'L3' } }]);
  stated.shopState = '27';
  stated.CBProfileMap = { STATE_NAMES: { '27': 'Maharashtra', '29': 'Karnataka' } };
  const pickerBox = { hidden: true }, stateBox = { value: '' }, plain = stated.document.getElementById;
  stated.document.getElementById = (id) => (id === 'bd_state_ask' ? pickerBox : id === 'bd_state' ? stateBox : plain(id));
  await stated.CBBooksDoc.open('sale_invoice', 'receivables');
  assert.ok(/id="bd_state_ask"[^>]*hidden/.test(stated.dialogs[0].body) && /<option value="29">29 Karnataka/.test(stated.dialogs[0].body) && /<option value="27">27 Maharashtra/.test(stated.dialogs[0].body), 'the state picker is on the form, hidden, built from the one state table');
  Object.assign(stated.values, { bd_party: 'c3', bd_date: '2026-10-05', bd_tax: '18', bd_what: 'Goods', bd_due: 'terms', bd_no: '', bd_state: '' });
  stated.refuse = "Local Customer's state is not known. Choose the customer's state, then save the invoice again. Nothing was posted.";
  stated.code = 'PARTY_STATE_MISSING';
  await press(stated);
  assert.strictEqual(pickerBox.hidden, false, 'the picker shows when the api asks for the state');
  await new Promise((done) => setTimeout(done, 0));
  assert.strictEqual(stateBox.value, '27', "the picker opens on the shop's own state (Athi 11 Dec: default to the shop's state); the owner still presses Save to confirm");
  assert.ok(stated.said.some((words) => /said:Local Customer's state is not known/.test(words)), "the api's own sentence stays under the button");
  stateBox.value = ''; /* the owner clears the pre-selected state */
  const before = stated.calls.length;
  await press(stated);
  assert.strictEqual(stated.calls.length, before, 'no state chosen: nothing is saved and nothing is sent');
  assert.ok(stated.said.some((words) => /Choose the customer's state first/.test(words)));
  stateBox.value = '29'; /* the owner changes it to Karnataka */
  stated.values.bd_state = '29';
  stated.refuse = null;
  await press(stated);
  const after = stated.calls.slice(before).filter((call) => call[0] !== 'booksPreview').map((call) => call[0] + ' ' + call[1]);
  assert.deepStrictEqual(after, ['custGroup {"state_code":"29"}', after[1]], 'the state is saved on the customer first, then the invoice is sent again');
  assert.ok(/^booksEventPost /.test(after[1]) && stated.said.some((words) => /Invoice saved/.test(words)));
  const another = page();
  another.refuse = 'Some other refusal.';
  await another.CBBooksDoc.open('sale_invoice', 'receivables');
  Object.assign(another.values, { bd_party: 'c1', bd_date: '2026-10-05', bd_tax: '10' });
  await press(another);
  assert.ok(!another.calls.some((call) => call[0] === 'custGroup'), 'any other refusal saves no state');
  ok('PARTY_STATE_MISSING: the picker shows, the state is saved on the customer once, the same press posts again; no pick = nothing sent');

  /* a bill: the account has its smart default, the supplier number is behind More */
  const bill = page();
  await bill.CBBooksDoc.open('supplier_bill', 'payables');
  assert.ok(/bd_account/.test(bill.dialogs[0].body) && /data-value="sundry_expense"/.test(bill.dialogs[0].body) && /bd_taxno/.test(bill.dialogs[0].body));
  Object.assign(bill.values, { bd_party: 's1', bd_date: '2026-11-05', bd_tax: '10', bd_what: 'Supplies', bd_due: 'receipt', bd_no: 'B-77', bd_account: 'rent', bd_taxno: '88100000109', bd_held: true });
  bill.minor = 33000;
  await press(bill);
  const billSent = JSON.parse(bill.calls.filter((call) => call[0] === 'booksEventPost').pop()[1]);
  assert.deepStrictEqual(billSent, { event: 'supplier_bill', client_ref: 'ref-1', date: '2026-11-05', price_includes_tax: 'true', lines: [{ name: 'Supplies', qty: 1, unit_price: 330, gst_rate: 10 }], supplier: 's1', doc_no: 'B-77', due_date: '2026-11-05', class: 'rent', supplier_gstin: '88100000109', tax_invoice: 'held' });
  ok('the bill sends supplier_bill with the account and the supplier number from More');

  /* ACC-517: the api asks for the supplier's number (the answer's body names the field): the hidden box opens, the sentence stays under the button */
  const asked = page();
  await asked.CBBooksDoc.open('supplier_bill', 'payables');
  Object.assign(asked.values, { bd_party: 's1', bd_date: '2026-11-05', bd_tax: '10', bd_what: 'Supplies', bd_due: 'receipt', bd_no: '' });
  asked.minor = 22000;
  asked.refuse = "The supplier's ABN is needed to claim GST. Type it in the supplier number box above.";
  asked.needs = 'supplier_gstin';
  await press(asked);
  assert.strictEqual(asked.more.open, true, 'More opens so the box the sentence points at is visible');
  const other = page();
  await other.CBBooksDoc.open('supplier_bill', 'payables');
  Object.assign(other.values, { bd_party: 's1', bd_date: '2026-11-05', bd_tax: '10' });
  other.minor = 22000;
  other.refuse = 'Some other refusal.';
  await press(other);
  assert.strictEqual(other.more.open, false, 'a refusal that is not about the number leaves More shut');
  ok('a supplier-number question opens More (the hidden box), another refusal does not');

  /* the tick starts UNTICKED in the form and without it no tax_invoice word is sent (the credit waits); ticked it sends 'held' */
  assert.ok(/id="bd_held"[^>]*>/.test(bill.dialogs[0].body) && !/checked/.test((bill.dialogs[0].body.match(/<input id="bd_held"[^>]*>/) || [''])[0]), 'the tick is not pre-ticked');
  bill.values.bd_held = false;
  bill.values.bd_party = 's1';
  await press(bill);
  const unticked = JSON.parse(bill.calls.filter((call) => call[0] === 'booksEventPost').pop()[1]);
  assert.ok(!('tax_invoice' in unticked), 'unticked: no tax invoice word is sent');
  ok('I hold their tax invoice is unticked by default and sends nothing until the owner ticks it');

  /* a seat that may not post is told why */
  const denied = page({ may: { post: { ok: false, why: 'Only the owner may record this.' } }, picks: {}, events: [] });
  await denied.CBBooksDoc.open('sale_invoice', 'receivables');
  assert.ok(denied.said.includes('Only the owner may record this.') && !denied.dialogs.length);
  ok('a seat that may not post gets the server\'s sentence and no form');

  assert.ok(!/#[0-9a-fA-F]{3,6}\b|rgb\(/.test(source), 'no colour of its own');
  console.log('\n' + ran + ' passed');
})().catch((failure) => { console.log('FAIL ' + (failure && failure.stack ? failure.stack : failure)); process.exit(1); });
