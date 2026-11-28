'use strict';
/**
 * tests/books-sales-no-code-rule.test.cjs — DRIFT RC7 / RC4 guard (28 Nov 2026): the web never computes these two figures again.
 *  (1) the Day book group head's Sales is the sum of the server's entry.sales_minor — no account-code rule (/^4/) and no line sums for it;
 *  (2) the till day report's headline Tax goes through dayRepTaxOf (books figure, else labelled own sum) — no bare reduce of bill tax.
 * MIN mutation: put `/^4/.test(String(item.code))` back into bkDvGroupSummary, or `var tax = bills.reduce` into dayReportHTML: this fails.
 * Run: node tests/books-sales-no-code-rule.test.cjs
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const check = (what, fn) => { try { fn(); pass++; console.log('  ok  ' + what); } catch (e) { fail++; console.log('  FAIL ' + what + '\n      ' + e.message); } };
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
const books = read('app/cap-books.js');
const head = books.slice(books.indexOf('function bkDvGroupSummary('), books.indexOf('function bkDvBillCell('));
check('found the group head', () => assert.ok(head.length > 200));
check('Sales in the group head is the server\'s sales_minor', () => assert.ok(/e\.sales_minor/.test(head)));
check('no account-code rule picks Sales in the group head', () => assert.ok(!/\^4|\.code\)/.test(head) && !/dayBookKind\(e\) === 'Sales'/.test(head)));
const till = read('till.html');
const day = till.slice(till.indexOf('function dayReportHTML('), till.indexOf('function dayRepHead('));
check('the day report\'s headline tax goes through dayRepTaxOf', () => assert.ok(/dayRepTaxOf\(/.test(day) && !/var tax = bills\.reduce/.test(day)));
console.log(`\n  ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
