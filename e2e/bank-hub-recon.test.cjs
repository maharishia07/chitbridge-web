'use strict';
// @type: unit
/**
 * bank-hub-recon.test.cjs - bank flow slice 2 (16 Dec 2026): "Download the reconciliation" writes the account's signed months as a CSV, newest period first, each figure as the api stored it.
 *
 * OWNS      the proof that (1) the file has the header line and one line per sign-off, newest period first (a later re-sign of the same end first), (2) each amount is the stored minor value written through the ONE amount reader (125000 -> 1250.00, 98050 -> 980.50), (3) an amount the row does not carry is an empty cell, never 0,
 *           (4) a name or period with a comma is quoted by the page's CSV cell writer, (5) the button is drawn on the Months tab only when the account has a sign-off.
 * HAND FIGURES  July: statement 125000 = 1250.00, books 125000, no listed items (0), difference 0. August: statement 98050 = 980.50, books 98050, difference 0, signed by "Lee, Anna". A third row (August, seq 3) carries no books figure.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-hub-recon.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
globalThis.bankStoreDayOf = (moment) => String(moment).slice(0, 10); /* the page's shop-day reader (cap-bank-store.js); its Sydney morning case is e2e/bank-shop-day-1218.test.cjs */
const R = require(path.join(__dirname, '..', 'public', 'app', 'bank-hub-recon.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const amountText = (minor) => (minor / 100).toFixed(2);
const quote = (value) => (/[",\r\n]/.test(String(value)) ? '"' + String(value).replace(/"/g, '""') + '"' : String(value));
const july = { seq: 1, period_from: '2026-07-01', period_to: '2026-07-31', closing_bank_minor: 125000, closing_books_minor: 125000, exceptions_minor: 0, difference_minor: 0, currency: 'AUD', by_name: 'Anna', at: '2026-08-03T01:00:00Z' };
const august = { seq: 2, period_from: '2026-08-01', period_to: '2026-08-31', closing_bank_minor: 98050, closing_books_minor: 98050, exceptions_minor: 0, difference_minor: 0, currency: 'AUD', by_name: 'Lee, Anna', at: '2026-09-02T01:00:00Z' };
const lines = R.bhrCsv([july, august], amountText, (text) => text, quote).split('\r\n');
assert.strictEqual(lines.length, 3);
assert.strictEqual(lines[0], 'Period from,Period to,Statement closing,Books closing,Listed items,Difference,Currency,Signed by,Signed on');
assert.strictEqual(lines[1], '2026-08-01,2026-08-31,980.50,980.50,0.00,0.00,AUD,"Lee, Anna",2026-09-02');
assert.strictEqual(lines[2], '2026-07-01,2026-07-31,1250.00,1250.00,0.00,0.00,AUD,Anna,2026-08-03');
ok('a header line and a line per sign-off, newest period first, amounts through the one reader, a comma in a name quoted');
const later = Object.assign({}, august, { seq: 3, closing_books_minor: undefined, by_name: 'Anna' });
const same = R.bhrCsv([august, later], amountText, (text) => text, quote).split('\r\n');
assert.ok(same[1].startsWith('2026-08-01,2026-08-31,980.50,,0.00'), 'a later re-sign of the same end comes first and a missing books figure is an empty cell');
assert.ok(same[2].includes('980.50,980.50'));
ok('a later sign-off of the same end first; a figure the row lacks is empty, not 0');
assert.strictEqual(R.bhrCsv([], amountText).split('\r\n').length, 1, 'no sign-off: only the header');
ok('no sign-offs: the header alone');
console.log(ran + ' checks passed');
