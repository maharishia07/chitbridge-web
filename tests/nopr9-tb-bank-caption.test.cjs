/**
 * tests/nopr9-tb-bank-caption.test.cjs — R5#16 (recheck R6, 29 Nov): the trial balance's sign-off caption named no bank account when the shop had one account. Every line names its account.
 * Hand figures: account "Business bank account", signed to 28 Nov 2026, statement period to 25 Oct 2026 -> the caption names the account, the sign-off day and the statement's period end.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const g = { esc: (v) => String(v) }; vm.createContext(g);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public/app/bank-tb-line.js'), 'utf8').replace(/\besc\(/g, 'ESC('), Object.assign(g, { ESC: (v) => String(v) }));
const L = g.CBBankTbLine;
const o = { tx: (w) => w, txf: (w, v) => w.replace(/\{(\w+)\}/g, (_, k) => v[k]), money: (m) => 'A$' + (m / 100).toFixed(2), day: (d) => d, codes: { note: 'n', open: 'o', at: 'a' }, ids: 'x', href: () => '' };
const one = [{ account_id: 'a1', name: 'Business bank account', code: '1110', currency: 'AUD', state: 'reconciled', signed_to: '2026-11-28', period_to: '2026-10-25', statement_minor: 100000, books_signed_minor: 100000 }];
const html = L.html(one, o);
assert.ok(/Business bank account<\/b> · Signed off to 2026-11-28 · statement to 2026-10-25 · Statement A\$1000\.00/.test(html), html);
assert.ok(/Business bank account/.test(L.html([Object.assign({}, one[0], { state: 'never' })], o)), 'an unsigned single account is named too');
console.log('nopr9-tb-bank-caption: ok');
