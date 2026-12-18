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
console.log(failures ? failures + ' FAILED' : 'all ok');
process.exitCode = failures ? 1 : 0;
