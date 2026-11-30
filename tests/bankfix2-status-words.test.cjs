/**
 * tests/bankfix2-status-words.test.cjs - BANKFIX2 (cold walk 30 Nov, FABLE-1130-2): the trial balance's bank line never says "nothing unexplained" or "no difference shown" over books that moved after the sign-off.
 * Hand figures of the walk: statement A$21,212.50, books now A$21,361.00, booked since the sign-off A$148.50 (14850); October carries A$75.00 (7500).
 * Fails when bank-tb-line.js goes back to the carried-difference-only words. Run: node tests/bankfix2-status-words.test.cjs
 */
'use strict';
const assert = require('assert');
require('../public/app/bank-tb-line.js');
const W = globalThis.CBBankTbLine;
const fmt = (minor) => 'A$' + (minor / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const o = { tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), money: fmt, day: (d) => d };
const base = { currency: 'AUD', period_to: '2026-11-28', signed_to: '2026-11-28', statement_minor: 2121250, books_signed_minor: 2121250, books_now_minor: 2136100, moved_minor: 14850, status: 'not_reconciled', why: 'books_moved' };
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const at30 = W.wordsOf(Object.assign({}, base, { state: 'earlier' }), o);
ok(/A\$21,212\.50/.test(at30) && /A\$21,361\.00/.test(at30) && /A\$148\.50 booked since the sign-off/.test(at30), at30);
ok(!/no difference shown|nothing unexplained/.test(at30), 'default date: never "no difference" over moved books');
const at28 = W.wordsOf(Object.assign({}, base, { state: 'unexplained' }), o);
ok(/books now A\$21,361\.00, A\$148\.50 booked since the sign-off/.test(at28) && !/nothing unexplained/.test(at28), at28);
const oct = W.wordsOf(Object.assign({}, base, { state: 'unexplained', why: 'earlier_untied', moved_minor: 0, earlier_untied_minor: 7500 }), o);
ok(/earlier month is signed with A\$75\.00 unexplained/.test(oct), oct);
ok(/nothing unexplained/.test(W.wordsOf({ state: 'reconciled', currency: 'AUD', period_to: '2026-11-28', signed_to: '2026-11-28', statement_minor: 2121250, books_signed_minor: 2121250, moved_minor: 0, status: 'reconciled' }, o)), 'a clean sign-off still reads clean');
ok(/could not be compared/.test(W.wordsOf({ state: 'not_comparable', currency: 'USD' }, o)), 'another currency says so');
console.log(n + ' checks');
