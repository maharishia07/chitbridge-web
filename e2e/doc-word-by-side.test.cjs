'use strict';
// @type: unit
/**
 * doc-word-by-side.test.cjs - FW-11 (Fable walk 18 Dec 2026): a sales invoice was called a "bill" on Receivables ("settles 2 bills", column BILL) and in the CRM ("Bill · Invoice SV/...").
 *
 * OWNS      the proof of ONE document word (day-book-kind.js docWordOfSide / docWordOfRoles; crmDocWord reads it): what the shop issues is an Invoice, what it receives is a Bill, a list that
 *           mixes both says Invoice or bill; and the guard that the places which named a sale a "bill" call it (the payment dialog's header and "settles N", the party bills column, the Day book's
 *           column, the CRM row's icon word) and that no literal Bill label is left beside them.
 * CALLED BY ci.yml (the unit checks): node e2e/doc-word-by-side.test.cjs
 * FLOW      load day-book-kind.js in a vm -> word by side and by roles -> read the callers' source
 * CARD      29-qa-test-tooling-ux-locale-and-design-system (words), 14-accounting
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0;
const check = (condition, message) => { console.log((condition ? '  ok ' : '  FAIL ') + message); if (!condition) failures++; };
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const sandbox = {}; vm.createContext(sandbox);
vm.runInContext(app('day-book-kind.js') + ';this.side = docWordOfSide; this.roles = docWordOfRoles;', sandbox);
['customer', 'rcv', 'in'].forEach((side) => check(sandbox.side(side) === 'Invoice', side + ' (the shop issues it) is an Invoice'));
['supplier', 'pay', 'out'].forEach((side) => check(sandbox.side(side) === 'Bill', side + ' (the shop receives it) is a Bill'));
check(sandbox.side('') === 'Invoice or bill' && sandbox.side(undefined) === 'Invoice or bill', 'a list that mixes both says Invoice or bill');
check(sandbox.roles(['customer']) === 'Invoice' && sandbox.roles(['supplier']) === 'Bill' && sandbox.roles(['customer', 'supplier']) === 'Bill' && sandbox.roles([]) === 'Bill' && sandbox.roles(null) === 'Bill', 'by roles: a customer is an Invoice; a supplier, both, or none is a Bill (the CRM rule kept)');
const books = app('cap-books.js'), crmTimeline = app('cap-crm-timeline.js'), crmRecord = app('cap-crm-record.js');
check((books.match(/docWordOfSide\(/g) || []).length >= 4, 'cap-books.js asks the one word in its places (payment header, settles / part-pays, party bills column, Day book column)');
check(/function crmDocWord\(\) \{\s*return docWordOfRoles\(/.test(crmTimeline), 'crmDocWord reads the one word (by roles)');
check(/e\.kind === 'bill' \? crmDocWord\(\)/.test(crmRecord) && /word = crmKindWord\(e, k\)/.test(crmRecord), 'the CRM row icon word is the same word as its line (no "Bill" beside "Invoice SV/...")');
check(!/label: 'Bill'/.test(books) && (books.match(/tx\('Bill'\)/g) || []).length === 1, 'no literal Bill label is left in cap-books.js except the number fallback bkBillNo (the side is not known there)');
check(!/function bkEntryWord\(/.test(books) && (books.match(/dayBookRowParts\(entry\)\.head/g) || []).length === 1, 'the head word has one function (FW-10 follow-up: bkEntryHeadWord reads dayBookRowParts)');
/* FW3-03 (22 Dec): the pattern, not the four strings. The sales side (what the shop issues) never says "bill" in a string a person reads: the Receive popup, the terms hint, the CRM customer's count/last/none/verdicts, the pay-pattern. One noun helper (docNounOfSide / docNounOfRoles) feeds each. */
check(sandbox.side('customer') === 'Invoice', 'baseline above');
const dbk = vm.runInNewContext(app('day-book-kind.js') + ';({ noun: docNounOfSide, roles: docNounOfRoles })', {});
check(dbk.noun('customer') === 'invoice' && dbk.noun('customer', true) === 'invoices' && dbk.noun('supplier') === 'bill' && dbk.noun('supplier', true) === 'bills' && dbk.noun('') === 'invoice or bill' && dbk.noun('', true) === 'invoices or bills', 'the noun reads the one word: invoice(s) for what is issued, bill(s) for what is received, both for a mixed list');
check(dbk.roles(['customer']) === 'invoice' && dbk.roles(['supplier']) === 'bill', 'the noun by roles');
const crm = app('cap-crm.js'), crmAdd = app('cap-crm-add.js'), terms = app('cap-finance-terms.js'), partySheet = app('cap-books-party.js');
check(!/Oldest bill first/.test(books) && /Oldest \{doc\} first/.test(books) && /docNounOfSide\(PAY_FORM\.kind\)/.test(books), 'the Receive popup says Oldest invoice first / Oldest bill first by the side (one noun)');
check(!/applies to new bills/.test(terms + partySheet) && /applies to new \{docs\}/.test(terms) && /applies to new \{docs\}/.test(partySheet), 'the terms hint names invoices for a customer, bills for a supplier');
const SALES_SIDE = { 'cap-crm.js': crm, 'cap-crm-add.js': crmAdd, 'cap-crm-record.js': crmRecord };
Object.keys(SALES_SIDE).forEach((name) => {
  const text = SALES_SIDE[name];
  check(!/[Bb]ills are yours only/.test(text) && !/crmKV\('(Bills|Last bill)'/.test(text) && !/No bills yet/.test(text) && !/Oldest bill'/.test(text) && !/Bills for them/.test(text) && !/bills, orders and messages|Bills and messages reach/.test(text), name + ': no sales-side string says bill (a customer is owed an invoice)');
});
check(/crmKV\('Invoices'/.test(crm) && /crmKV\('Last invoice'/.test(crm), 'the CRM customer section counts Invoices and shows Last invoice');
console.log(failures ? failures + ' FAILED' : 'all ok');
process.exitCode = failures ? 1 : 0;
