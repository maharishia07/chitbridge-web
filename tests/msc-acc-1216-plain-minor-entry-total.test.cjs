/* tests/msc-acc-1216-plain-minor-entry-total.test.cjs: money standard 16 Dec 2026 (cap-books.js, books-grant-drill.js).
 * (1) a CSV cell / search text amount is bkPlainMinor (string arithmetic in CBUiMoney.minorText, "." mark), never a divide and toFixed.
 * HAND CASE: 123456 minor in INR (2 places) = "1234.56"; 5 minor = "0.05"; JPY (0 places) 500 = "500"; -250 INR = "-2.50".
 * (2) the entry drill's Total debit and Total credit are the api entry head's total_minor; the differ tag follows the api's `balanced` flag (false only). No reduce over the lines.
 * CI only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
const books = app('cap-books.js'), drill = app('books-grant-drill.js'), ui = app('ui-money.js');
const at = books.indexOf('function bkPlainMinor('); assert.ok(at >= 0, 'bkPlainMinor exists');
const box = { decimals: { INR: 2, JPY: 0 } };
vm.createContext(box);
vm.runInContext(ui.slice(0, 0) + 'var CBUiMoney = { minorText: function (m, c, marks) { var p = ({ INR: 2, JPY: 0 })[c], w = Math.trunc(Number(m || 0)), s = w < 0 ? "-" : "", t = String(Math.abs(w)); if (!p) return s + t; t = t.padStart(p + 1, "0"); return s + t.slice(0, -p) + marks.mark + t.slice(-p); } };' + books.slice(at, books.indexOf('\n}\n', at) + 3), box);
const plain = (m, c) => vm.runInContext('bkPlainMinor(' + m + ',"' + c + '")', box);
assert.strictEqual(plain(123456, 'INR'), '1234.56');
assert.strictEqual(plain(5, 'INR'), '0.05');
assert.strictEqual(plain(500, 'JPY'), '500');
assert.strictEqual(plain(-250, 'INR'), '-2.50');
assert.ok(/CBUiMoney\.minorText\(minor, currency, \{ mark: "\." \}\)/.test(books.slice(at, at + 200)), 'the helper reads the one minorText');
assert.ok(!/\.toFixed\(bkDec/.test(books.replace(/function bkMoney\([\s\S]*?\n}\n/, '')), 'no toFixed(bkDec(..)) left in cap-books.js outside bkMoney');
assert.ok(!/function (drOf|crOf)\(/.test(drill) && !/\.reduce\(/.test(drill), 'books-grant-drill.js adds no lines');
assert.ok(/fact\('Total debit', totalText/.test(drill) && /fact\('Total credit', totalText/.test(drill) && /totalText = total == null \? '' : root\.CBBooksActing\.figure\(total, shown\)/.test(drill) && /total = root\.dayBookTotal\(entry\)/.test(drill), 'both totals are the api total_minor');
assert.ok(/entry\.balanced !== false/.test(drill), 'the differ tag follows the api flag');
console.log('msc-acc-1216-plain-minor-entry-total ok');
