'use strict';
/**
 * tests/books-sales-no-code-rule.test.cjs — DRIFT RC7 / RC4 guard (28 Nov 2026): the web never computes these two figures again.
 *  (1) the Day book group head draws no Sales sum of its own (10 Dec, ACC-467: the per-day Sales chip is gone; it was the server's entry.sales_minor) — no account-code rule (/^4/) and no line sums;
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
check('the group head carries no Sales figure of its own: count, and the Dr and Cr the caller passes (ACC-467 deleted the per-day Sales chip; tests/daybook-no-day-sales.test.cjs)', () => assert.ok(!/sales/i.test(head) && /drcr\.dr/.test(head) && /drcr\.cr/.test(head)));
check('no account-code rule picks Sales in the group head', () => assert.ok(!/\^4|\.code\)/.test(head) && !/dayBookKind\(e\) === 'Sales'/.test(head)));
const till = read('till.html');
const day = till.slice(till.indexOf('function dayReportHTML('), till.indexOf('function dayRepHead('));
check('the day report\'s headline tax goes through dayRepTaxOf', () => assert.ok(/dayRepTaxOf\(/.test(day) && !/var tax = bills\.reduce/.test(day)));
console.log(`\n  ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
