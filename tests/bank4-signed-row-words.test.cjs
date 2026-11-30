/**
 * tests/bank4-signed-row-words.test.cjs - bank4 (bankgrid1 P3): the Bank page's "Signed off" record row says the api's ONE status word, never "Tied" over books that moved after the sign-off.
 * Hand figures of the 30 Nov walk: signed clean (difference 0), books booked since the sign-off A$148.50 (14850); October carries A$75.00 (7500).
 * Fails when cap-bank-store.js goes back to the as-signed difference_minor / tied alone. Run: node tests/bank4-signed-row-words.test.cjs
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
require('../public/app/bank-tb-line.js');
const W = globalThis.CBBankTbLine;
const fmt = (minor) => 'A$' + (minor / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const o = { tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), money: fmt };
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const row = { currency: 'AUD', difference_minor: 0, tied: false };
const moved = W.rowWords(Object.assign({}, row, { status: 'not_reconciled', why: 'books_moved', apart_now_minor: 14850 }), o);
ok(!moved.tied && /Books changed since the sign-off: A\$148\.50 apart/.test(moved.words) && !/Tied/.test(moved.words), moved.words);
const carried = W.rowWords(Object.assign({}, row, { difference_minor: 7500, status: 'not_reconciled', why: 'unexplained', apart_now_minor: 7500 }), o);
ok(!carried.tied && carried.words === 'A$75.00 unexplained', carried.words);
const earlier = W.rowWords(Object.assign({}, row, { status: 'not_reconciled', why: 'earlier_untied', apart_now_minor: 7500 }), o);
ok(/earlier month is signed with A\$75\.00 unexplained/.test(earlier.words), earlier.words);
ok(/could not be compared/.test(W.rowWords(Object.assign({}, row, { status: 'not_comparable' }), o).words), 'another currency says so');
const clean = W.rowWords(Object.assign({}, row, { tied: true, status: 'reconciled' }), o);
ok(clean.tied && clean.words === 'Tied', clean.words);
ok(W.rowWords({ currency: 'AUD', difference_minor: 7500, tied: false }, o).words === 'Difference A$75.00', 'an older api (no status) says what it carried');
ok(W.rowWords({ currency: 'AUD', difference_minor: 0, tied: true }, o).words === 'Tied', 'an older api, clean');
const store = fs.readFileSync(require('path').join(__dirname, '../public/app/cap-bank-store.js'), 'utf8');
ok(/CBBankTbLine\.rowWords\(item/.test(store) && !/item\.tied \? tx\('Tied'\)/.test(store), 'the signed row reads the one status word');
console.log(n + ' checks');
