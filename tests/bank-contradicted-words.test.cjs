/**
 * tests/bank-contradicted-words.test.cjs - FABLE-1130C-01 (cold walk C, 30 Nov): the web says what the api's ONE status says. A sign-off a later kept statement was worked after (why contradicted) is named with that file and
 * carries NO money figure: 148.50 (the walk's three-answers figure) is said on no screen; A$130.00 is the October statement view's own figure, drawn there only.
 * Fails when a door goes back to printing the moved figure, or falls into "{a} unexplained" with a blank amount. Run: node tests/bank-contradicted-words.test.cjs
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
require('../public/app/bank-tb-line.js');
const W = globalThis.CBBankTbLine;
const fmt = (minor) => 'A$' + (minor / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const o = { tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), money: fmt, day: (d) => d };
const line = { currency: 'AUD', state: 'unexplained', period_to: '2026-11-28', signed_to: '2026-11-28', statement_minor: 2121250, books_signed_minor: 2121250, books_now_minor: 2136100, moved_minor: null, status: 'not_reconciled', why: 'contradicted', later_statement: { name: 'cafe-oct-2026-circle.csv' }, earlier_untied_minor: 7500 };
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const now = W.wordsOf(line, o), earlier = W.wordsOf(Object.assign({}, line, { state: 'earlier' }), o);
ok(/cafe-oct-2026-circle\.csv/.test(now) && !/148\.50|\{file\}|\{a\}|unexplained A\$/.test(now), now);
ok(/cafe-oct-2026-circle\.csv/.test(earlier) && !/148\.50|75\.00|nothing unexplained/.test(earlier), earlier);
ok(/cafe-oct-2026-circle\.csv/.test(W.laterWords(o.txf, { name: 'cafe-oct-2026-circle.csv' })), 'laterWords names the file');
/* GUARD: the three doors that print an account's difference ask the one helper for contradicted */
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public/app', f), 'utf8');
ok(/laterWords/.test(read('cap-bank-home.js')) && /laterWords/.test(read('accounts-start.js')) && /why === 'contradicted'/.test(read('books-practice-cells.js')), 'cap-bank-home, accounts-start and the practice cells handle contradicted');
console.log(n + ' checks');
