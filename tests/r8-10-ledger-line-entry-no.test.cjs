/* tests/r8-10-ledger-line-entry-no.test.cjs: R8-10 (Fable walk R8, 29 Nov 2026): the trial balance's inline ledger lines read "30 Oct 2026 · ACCOUNT KEEPING FEE · A$12.50 Cr" with no entry number, and the ledger grid
 * kept its Entry no. column as the 5th to go, so at 1366 wide it was hidden. A line is vouched by its entry number: the drill line names it, the grid column goes with Details.
 * Runs the real helper out of cap-books-tree.js on the walk's line shape. OWNS: the guard for R8-10. CALLED BY: ci. */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const src = ['cap-books.js', 'cap-books-drill.js'].map((file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8')).join('\n'); /* the drill body lives in cap-books-drill.js (ACC-497b) */
const tree = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-tree.js'), 'utf8');
const body = /function bkDrillEntryNo\(line\) \{[^]*?\r?\n\}\r?\n/.exec(tree);
assert.ok(body, 'bkDrillEntryNo exists (cap-books-tree.js)');
const box = { esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;') };
vm.runInNewContext(body[0] + ';this.f = bkDrillEntryNo;', box);
const line = { date: '2026-10-30', what: 'ACCOUNT KEEPING FEE', entry_no: 'MJ/2026-27/000006', dr_minor: 0, cr_minor: 1250 };
assert.match(box.f(line), /MJ\/2026-27\/000006/, 'the walk\'s line names its entry');
assert.strictEqual(box.f({ what: 'x' }), '', 'a line with no number says nothing, never "undefined"');
assert.match(box.f({ ref: 'RV/2026-27/000002' }), /RV\/2026-27\/000002/, 'the ref stands in when entry_no is absent (older api)');
assert.ok(/bkDrillEntryNo\(entry\) \+ esc\(entry\.what/.test(src), 'the drill line draws it');
const col = /label: tx\('Entry no\.'\),\s*prio: (\d+)/.exec(src);
assert.ok(col && Number(col[1]) <= 3, 'the Entry no. column is not among the first to go (prio ' + (col && col[1]) + ')');
console.log('  ok  R8-10 ledger line names its entry');
