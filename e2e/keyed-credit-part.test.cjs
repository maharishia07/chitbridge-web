'use strict';
// @type: unit
/**
 * keyed-credit-part.test.cjs - CREDITNOTE-1223 (the owner, 23 Dec 2026; Fable walk 7 picture 117): a sale typed into the books offered only "Reverse this entry"; there was no way to credit part of it.
 *
 * OWNS      the proof that the Day book row of a TYPED sale (event sale_bill, no chit) offers "Credit part of this", opening the entry sheet at "Credit a customer" with the customer and the invoice number filled
 *           (the server's cap and may/why decide the rest); a chit sale keeps the till's return sheet; a reversed entry, a reversal or an entry with no customer line offers nothing.
 * CALLED BY ci.yml (the unit checks): node e2e/keyed-credit-part.test.cjs
 * FLOW      read the functions out of public/app/cap-books.js into a vm → call them on each shape of entry → read the one action list
 * CARD      14-accounting (Day book)
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0;
const check = (condition, message) => { console.log((condition ? '  ok ' : '  FAIL ') + message); if (!condition) failures++; };
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8').replace(/\r\n/g, '\n');
const slice = (name) => { const start = source.indexOf('\nfunction ' + name + '('); if (start < 0) return ''; const end = source.indexOf('\n}\n', start); return source.slice(start, end + 3); };
const opened = [];
const sheet = { creditNote: () => null };
const sandbox = { enOpen: (preset) => opened.push(preset), bkRef: () => 'ref-1', bkSeatWhy: () => '', enReverse: () => null, window: { CBSheet: sheet }, CBSheet: sheet, tx: (words) => words, bkTab: () => null };
vm.createContext(sandbox);
const creditWay = (source.match(/^function bkDvCreditWay.*$/m) || [''])[0];
vm.runInContext([creditWay].concat(['bkDvKeyedCustomer', 'bkDvKeyedInvoice', 'bkDvCreditPart', 'bkDvCreditPartAction', 'bkDvActions'].map(slice)).join('\n') +';this.actions = bkDvActions; this.keyed = bkDvKeyedInvoice;', sandbox);
const typed = { entry_id: 'e1', entry_no: 'MJ/2026-27/000001', event_type: 'sale_bill', source_chit_id: null, lines: [{ code: '1100', party_id: 'cust-1', dr_minor: 220000, cr_minor: 0 }, { code: '4000', dr_minor: 0, cr_minor: 200000 }] };
const row = (id) => sandbox.actions().filter((a) => a.id === id)[0];

check(!!row('credit_part') && row('credit_part').label === 'Credit part of this', 'the action list carries "Credit part of this"');
check(row('credit_part').when(typed) === true, 'a typed sale (no chit, a customer line) offers it');
check(row('credit_part').when(Object.assign({}, typed, { source_chit_id: 'chit-1' })) === false, 'a chit sale does not (the till return sheet is its door)');
check(row('credit_part').when(Object.assign({}, typed, { reversed_by: 'MJ/2' })) === false, 'a reversed entry does not');
check(row('credit_part').when(Object.assign({}, typed, { reverses_entry_id: 'e0' })) === false, 'a reversal does not');
check(row('credit_part').when(Object.assign({}, typed, { lines: [{ code: '4000', cr_minor: 200000, dr_minor: 0 }] })) === false, 'an entry with no customer line does not');
check(row('credit_part').when(Object.assign({}, typed, { event_type: 'manual' })) === false, 'a hand journal does not');
row('credit_part').run(typed);
check(opened.length === 1 && opened[0].kind === 'sale_credit_note' && opened[0].v.customer === 'cust-1' && opened[0].v.against_ref === 'MJ/2026-27/000001' && opened[0].ref === 'ref-1', 'pressing it opens the entry sheet at "Credit a customer" with the customer and the invoice number: ' + JSON.stringify(opened[0]));
check(!!row('credit') && !!row('reverse'), 'the till Credit note and Reverse this entry stay as they were');
/* ACC-617: the till's Credit note is open on a counter bill, greyed with its reason on a sent invoice, absent elsewhere */
const counterBill = { entry_id: 'e2', event_type: 'sale_bill', source: { chit_id: 'chit-1', kind: 'bill', counter: 'C2' } }, sentInvoice = { entry_id: 'e3', event_type: 'sale_bill', source: { chit_id: 'chit-2', kind: 'bill', counter: null } };
check(row('credit').when(counterBill) === true && row('credit').why(counterBill) === '', 'a counter bill: the Credit note button, open');
check(row('credit').when(sentInvoice) === true && row('credit').why(sentInvoice) === 'This invoice was sent, so it cannot be credited here yet.', 'a sent invoice: the button greyed with the sentence');
check(row('credit').when(Object.assign({}, counterBill, { reversed_by: 'JV/2' })) === false, 'a reversed entry: no Credit note button');
check(row('credit').when(Object.assign({}, sentInvoice, { reverses_entry_id: 'e0' })) === false, 'a reversal: no Credit note button');
check(row('credit').when(typed) === false, 'a typed sale: no till Credit note button');
process.exit(failures ? 1 : 0);
