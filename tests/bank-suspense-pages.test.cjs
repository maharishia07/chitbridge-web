'use strict';
// @type: unit
/**
 * bank-suspense-pages.test.cjs - 25 Dec 2026: a long list of parked lines never shows a part as the whole.
 * Decided 28 Dec 2026: parked lines left the Bank page. The Suspense ledger's list (books-suspense-list.js) shows the server's own total over the whole list and says how many are still to come.
 *
 * OWNS      the proof that a first page of 200 out of 250 shows the server's total (never the page's) and "and 50 more"; one reader of the list; the page adds no money; the rules ask for a page the api gives.
 *           Reading further pages: tests/suspense-list-moved-1229; a failing page: tests/suspense-list-retry-1229.
 * Gone by decision (28 Dec 2026): the count and total made on the page by reading every page first, for the strip and the card on the Bank.
 * HAND      250 lines of 10.00 = 2,500.00 = 250,000 minor
 * CALLED BY ci.yml (the unit checks): node tests/bank-suspense-pages.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8');

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(app('books-suspense-list.js'), ctx);
const firstPage = Array.from({ length: 200 }, (_, at) => ({ entry_no: 'MJ/' + (at + 1), date: '2026-10-03', side: 'dr', amount_minor: 1000, open_minor: 1000, state: 'open', days_open: 1 }));
const answer = { currency: 'AUD', parked: firstPage, items_total: 250, total_minor: 250000, balance_minor: 250000, balanced: true };
const options = { tx: (words) => words, txf: (words, vars) => words.replace(/\{(\w+)\}/g, (_, key) => vars[key]), money: (minor) => 'A$' + (minor / 100).toFixed(2), day: String, code: 'BKS004-P03' };
const html = ctx.CBSuspenseList.html(answer, options);
assert.ok(html.includes('Open total A$2500.00 = Suspense balance A$2500.00') && !html.includes('A$2000.00'), 'the total is the server\'s, over the whole list');
assert.ok(html.includes('and 50 more'), 'the lines still to come are said');
console.log('ok  a first page of a long list: the whole total, and how many are still to come');

const readers = fs.readdirSync(path.join(__dirname, '..', 'public', 'app')).filter((file) => /\.js$/.test(file) && app(file).includes('booksSuspenseItems'));
assert.deepStrictEqual(readers, ['books-suspense-list.js'], 'ONE reader of the parked lines');
assert.ok(!/sumMinor|\.reduce\([^)]*open_minor/.test(app('books-suspense-list.js')), 'the aged list adds no money of its own');
assert.ok(/const BANK_RULES_PAGE = 200;/.test(app('cap-bank-rules.js')), 'the rules ask for a page the api gives');
console.log('ok  one reader; no page asked above 200');
