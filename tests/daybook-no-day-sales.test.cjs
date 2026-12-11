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
for (const gone of ['bkDayClose', 'bkNoCloseNotice', 'bkEvCounts', 'bkEvSummary', 'bkMarkChips', 'bkNothingWaiting', 'bkTodoNone', 'bkDvSides']) assert(!src.includes(gone), gone + ' is gone: totals and needs come from the api (DAYBOOK ONE READER, api #1780)');
const total = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'day-book-kind.js'), 'utf8').split('function dayBookTotal(')[1] || '';
assert(/total_minor/.test(total) && !/reduce|\+=|lines/.test(total), 'an entry total is the api total_minor, never a sum of the lines');
assert(!/CBAttention\.mount\(document\.getElementById\('bk_attn_db'\)/.test(src) && !src.includes("bk_attn_db"), 'the Day book mounts no second needs strip');
const needs = fn('bkDvNeeds');
assert(/r\.needs/.test(needs) && /null/.test(needs) && !/forEach|filter\(|reduce/.test(needs.slice(0, needs.indexOf('match'))), 'the needs count is the api needs (absent: null, drawn as nothing), never counted from rows');
assert(/day_close/.test(fn('bkDvHead')), 'the day-not-closed item is the api day_close');
assert(/extra:/.test(needs) && /day_close/.test(needs) && /e\.close/.test(needs), 'Next steps onto the api day_close item too: one strip, one flow');
const list = require('fs').readFileSync(__dirname + '/../public/app/list-ctl.js', 'utf8');
assert(/spec\.extra/.test(list), 'the shared needs pill carries the page\'s extra items in its Next flow');
console.log('daybook-no-day-sales: ok');
