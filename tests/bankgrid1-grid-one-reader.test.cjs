/**
 * tests/bankgrid1-grid-one-reader.test.cjs - BANKGRID1 (sit-au one-reader probe Q1): the Bank month grid said "unexplained 0" where statement-files said A$148.50 (books moved since the sign-off).
 * The grid reads the ONE status the api lays on each sign-off row of GET /bank/log (status/why/apart_now_minor), never the carried difference_minor alone.
 * Fails when bkhUnexplainedIn goes back to difference_minor only. Run: node tests/bankgrid1-grid-one-reader.test.cjs
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-bank-home.js'), 'utf8');
const box = { window: { addEventListener() {} }, document: { addEventListener() {} }, console };
vm.createContext(box);
vm.runInContext(src, box);
const un = vm.runInContext('bkhUnexplainedIn', box), words = vm.runInContext('bkhUnexplainedWords', box);
box.txf = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]);
box.bkMoney = (m) => 'A$' + (m / 100).toFixed(2);
const account = { account_id: 'A' };
const set = (rows) => { box.window.BKH.signed = { A: rows }; };
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
/* the sit-au walk: Oct-28 Nov signed clean (difference 0), books moved +14850 since: the api's row says books_moved */
set([{ seq: 303, period_from: '2026-10-01', period_to: '2026-11-28', difference_minor: 0, currency: 'AUD', status: 'not_reconciled', why: 'books_moved', apart_now_minor: 14850 }]);
const moved = un(account, '2026-10');
ok(moved && moved.minor === 14850 && moved.why === 'books_moved', 'October reads A$148.50 books moved, not 0: ' + JSON.stringify(moved));
ok(/Books changed since the sign-off: A\$148\.50/.test(words(moved)), words(moved));
set([{ seq: 303, period_from: '2026-10-01', period_to: '2026-11-28', difference_minor: 0, currency: 'AUD', status: 'reconciled', why: null, apart_now_minor: 0 }]);
ok(un(account, '2026-10') === null, 'a reconciled row reads clean');
set([{ seq: 295, period_to: '2026-10-31', difference_minor: 7500, currency: 'AUD', status: 'not_reconciled', why: 'unexplained', apart_now_minor: 7500 }]);
ok(un(account, '2026-10').minor === 7500 && /A\$75\.00 unexplained/.test(words(un(account, '2026-10'))), 'a carried difference is still unexplained');
set([{ seq: 303, period_to: '2026-11-28', difference_minor: 0, currency: 'AUD', status: 'not_reconciled', why: 'earlier_untied', apart_now_minor: 7500 }]);
ok(un(account, '2026-11') === null, "an earlier month's difference is said on that month's own cell, not repeated here");
set([{ seq: 295, period_to: '2026-10-31', difference_minor: 7500, currency: 'AUD' }]);
ok(un(account, '2026-10').minor === 7500, 'a row from an older api (no status) falls back to the carried difference');
console.log(n + ' checks');
