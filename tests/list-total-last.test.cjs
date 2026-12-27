/* tests/list-total-last.test.cjs - the shared list's order (public/app/list-ctl.js inOrder): a line flagged _total is no item and stays last, whichever column and whichever way the list is sorted.
 * OWNS      the proof of inOrder
 * FLOW      the real function, lifted from the file; made-up figures in whole cents
 * CARD      16-finance/collections
 */
// @guard
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'list-ctl.js'), 'utf8');
const inOrder = new Function(source.match(/function inOrder\(rows, cmp, direction\) \{[\s\S]*?\r?\n  \}/)[0] + '\nreturn inOrder;')();

/* the total is the server's figure; here it is the sum by hand of the three lines: 100 + 70,000 + 3,000 = 73,100 */
const rows = [{ name: 'B', owed: 100 }, { name: 'C', owed: 70000 }, { name: 'A', owed: 3000 }, { _total: true, name: '3 customers', owed: 73100 }];
const held = rows.slice();
const byOwed = (first, second) => first.owed - second.owed, byName = (first, second) => String(first.name).localeCompare(String(second.name));

for (const [cmp, direction, names] of [[byOwed, 1, 'B A C'], [byOwed, -1, 'C A B'], [byName, 1, 'A B C'], [byName, -1, 'C B A']]) {
  const sorted = inOrder(rows, cmp, direction), last = sorted[sorted.length - 1];
  assert.strictEqual(sorted.slice(0, -1).map((row) => row.name).join(' '), names);
  assert.ok(last._total && last.owed === 73100, 'the total stays last: ' + names);
  assert.strictEqual(sorted.slice(0, -1).reduce((sum, row) => sum + row.owed, 0), last.owed, 'the lines add up to the total under them');
}
assert.deepStrictEqual(rows, held, "the page's own rows are not moved");
assert.deepStrictEqual(inOrder([{ owed: 2 }, { owed: 1 }], byOwed, 1).map((row) => row.owed), [1, 2], 'a list with no total line sorts as before');
console.log('list-total-last: ok');
