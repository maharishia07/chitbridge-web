/**
 * bank-tb-line-null-statement.test.cjs - bank web 1130 (api #1590): a statement with no closing figure sends statement_minor null; the Trial balance bank line shows it BLANK, never "0.00".
 * Hand cases: (1) a signed line with a figure still says it; (2) the same line with statement_minor null says no figure after "Statement"; (3) an earlier-moved line with null says none either.
 */
'use strict';
const path = require('path'), assert = require('assert');
const pub = (f) => path.join(__dirname, '..', 'public', f);
globalThis.window = globalThis; globalThis.esc = (v) => String(v);
require(pub('app/shop-time.js'));
require(pub('app/bank-tb-line.js'));
const Tb = globalThis.CBBankTbLine;
const options = { tx: (t) => t, txf: (t, o) => t.replace(/\{(\w+)\}/g, (m, k) => o[k]), day: (d) => d, money: (m, c) => c + ' ' + (m / 100).toFixed(2), codes: {}, account: () => '' };
const signed = { account_id: 'a', code: '1500', name: 'Bank', currency: 'AUD', state: 'reconciled', period_to: '2026-11-28', signed_to: '2026-11-28', books_signed_minor: 100, unexplained_minor: 0, evidence_words: true };
const withFigure = Tb.wordsOf(Object.assign({}, signed, { statement_minor: 2121250 }), options);
const blank = Tb.wordsOf(Object.assign({}, signed, { statement_minor: null }), options);
assert(/Statement\s+AUD 21212\.50/.test(withFigure), 'a statement figure is still said: ' + withFigure);
assert(!/Statement[^·]*0\.00/.test(blank), 'a null statement figure is never said as 0.00: ' + blank);
const moved = Tb.wordsOf(Object.assign({}, signed, { state: 'earlier', status: 'not_reconciled', moved_minor: 500, books_now_minor: 600, statement_minor: null }), options);
assert(!/Statement at [^ ]+ AUD 0\.00/.test(moved), 'an earlier-moved line says no 0.00 statement: ' + moved);
console.log('  ok  a null statement figure is blank, a real one is said');
