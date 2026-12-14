'use strict';
/* Stored test of tools/money-codemod.cjs (the money-standard codemod, MONEY-STD-SWAP-PLAN section 1; laneMoneyCodemod1214).
 * Red first: every hostile fixture (sort comparator, SQL, string join, || 0, percent, mixed units, no currency, several shops, two rows with a late currency check ...) must be REFUSED and every plain
 * fixture rewritten EXACTLY; the write mode on a temp tree refuses while the helper is missing, imports once, keeps the file parsing, is idempotent and lowers the guard count by the right N.
 * Undo the matcher (make planFile give no refusals) and this fails. It never edits a product file. */
const assert = require('assert');
const codemod = require('../tools/money-codemod.cjs');
const { FIXTURES } = require('../tools/money-codemod-fixtures.cjs');
assert.ok(FIXTURES.length >= 50, 'the hostile and plain fixtures are all there');
assert.ok(FIXTURES.some((f) => /books-action\.js:331/.test(f.name)), 'the fixture that beats the matcher on purpose is stored');
codemod.selfTest();
/* both directions of the key rule: the same sum is refused with no currency in scope and rewritten with one */
const sum = (head) => codemod.planFile('lib/books-x.js', 'function f(' + head + ') { return rows.reduce((t, r) => t + r.x_minor, 0); }', 'api').sites.map((s) => s.status).join();
assert.strictEqual(sum('rows'), 'REFUSE', 'no currency in scope is refused');
assert.strictEqual(sum('rows, currency'), 'REWRITE', 'a currency in scope is rewritten');
console.log('money-codemod.test: ok (' + FIXTURES.length + ' fixtures)');
