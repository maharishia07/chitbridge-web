'use strict';
// @type: unit
/**
 * bank-add-kept-words-1218.test.cjs - the Add page's Done sentence names what was kept (a "Kept." that did not say which statement looked like a lost file: sit-in 18 Dec).
 *
 * OWNS      the proof that bkaKeptWords (bank-add-page.js) says "Kept: March 2026 statement (before your books start)." for a statement ending before the books start, "Kept: November 2026 statement."
 *           for one inside them, and a plain "Kept." when the server named no period.
 * HAND FIGURES  made-up statements ending 2026-03-20 and 2026-11-30; books start 2026-10-01.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-add-page.js'), 'utf8');
const found = /function bkaKeptWords\(kept, booksStart\) \{[\s\S]*?\n\}\n/.exec(source);
assert.ok(found, 'bank-add-page.js carries bkaKeptWords');
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const sandbox = { tx: (text) => text, txf: (text, bits) => text.replace(/\{(\w+)\}/g, (_, key) => bits[key]), bkhMonthLong: (month) => months[Number(month.slice(5)) - 1] + ' ' + month.slice(0, 4), String };
vm.createContext(sandbox);
vm.runInContext(found[0] + '\nthis.bkaKeptWords = bkaKeptWords;', sandbox);
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const words = (to, start) => sandbox.bkaKeptWords({ file: { period_to: to } }, start);
assert.strictEqual(words('2026-03-20', '2026-10-01'), 'Kept: March 2026 statement (before your books start).');
ok('a statement before the books start says so');
assert.strictEqual(words('2026-11-30', '2026-10-01'), 'Kept: November 2026 statement.');
assert.strictEqual(words('2026-11-30', ''), 'Kept: November 2026 statement.');
ok('a statement inside the books, or with no books start known, is named plainly');
assert.strictEqual(sandbox.bkaKeptWords({}, '2026-10-01'), 'Kept.');
assert.strictEqual(sandbox.bkaKeptWords(null, '2026-10-01'), 'Kept.');
ok('no period from the server: plain "Kept."');
console.log(ran + ' passed');
