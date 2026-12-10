'use strict';
/* Day book redesign (Athi 10 Dec 2026, "no duplicate calculation"): the Day book shows NO per-day sales and NO per-tender chips. The day heading is the date and the
   server's ONE total (drcr_by_day); the till's day close keeps the per-tender view. A guard against a second calculation coming back:
   no sales/tender sum in cap-books.js, no sales or tender word in the group head, and the day-close notice reads presence only (no amount).
   Run: node tests/daybook-no-day-sales.test.cjs */
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../public/app/cap-books.js', 'utf8').replace(/\r\n/g, '\n');
const fn = (name) => { const i = src.indexOf('\nfunction ' + name + '('); if (i < 0) return ''; const j = src.slice(i + 1).indexOf('\n}\n'); return src.slice(i, i + 1 + j + 2); };
for (const gone of ['bkDaySales', 'bkDvGroupSales', 'bkDayEntryTotal', 'bkDayAddTender', 'sales_by_day']) assert(!src.includes(gone), gone + ' is gone: the Day book sums no sales');
const head = fn('bkDvGroupSummary');
assert(head && !/Sales|tender|bkMoney\(x\.amount_minor/.test(head), 'the group head says entries, Dr and Cr only');
const head2 = src.slice(src.indexOf('\nfunction bkDvHead('), src.indexOf('\nfunction bkDvHead(') + 3000);
assert(!/strip-counter|strip-tender|\.tenders|amount_minor/.test(head2), 'the head draws no per-counter or per-tender chip');
const close = fn('bkDayClose');
assert(close && !/amount_minor|dr_minor|\+=/.test(close), 'bkDayClose reads presence only, no amount');
console.log('daybook-no-day-sales: ok');
