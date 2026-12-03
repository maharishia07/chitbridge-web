'use strict';
/**
 * tests/actions-queue-every-page-1203.test.cjs — REQ-1133b (3 Dec): the firm's and the owner's actions queue (books-actions-view.js) read page 1 of 100 and stopped, so an
 * action past the first hundred was never shown and the bulk accept's reach (count, totals) left it out. It now reads every page to the server's total through the one
 * offset helper (CBList.every), and the paging scan (tools/paged-reads-web.cjs) calls such a screen "all pages", never "first page only".
 * HAND CASES: the read goes through CBList.every with page asked; the scan classes books-actions-view.js, cap-crm-calls.js and cap-crm.js as all pages and the
 *   bank match / stock list (CBPageMore.readAllPages) the same.
 * OWNS    the proof that the actions queue is not cut to its first page.
 * CALLED BY npm test (tests/*.test.cjs)       CARD    29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
let pass = 0;
const ok = (m) => { pass++; console.log('  ok  ' + m); };
const view = fs.readFileSync(path.join(ROOT, 'public', 'app', 'books-actions-view.js'), 'utf8');
assert.ok(/root\.CBList\.every\(readPage, 'actions'\)/.test(view), 'books-actions-view.js no longer reads every page of the queue (CBList.every)');
assert.ok(!/limit: LIMIT, page: 1 \}/.test(view), 'books-actions-view.js reads page 1 only again');
ok('the actions queue reads every page to the server total through CBList.every');
const scan = require(path.join(ROOT, 'tools', 'paged-reads-web.cjs'));
const found = scan.scan();
const classOfFile = (file) => (found.screens.find((screen) => screen.file === file) || {}).class;
['public/app/books-actions-view.js', 'public/app/cap-crm-calls.js', 'public/app/cap-crm.js', 'public/app/cap-bank-sheet.js', 'public/app/cap-period-stock.js'].forEach((file) => {
  assert.strictEqual(classOfFile(file), 'all pages', file + ' is not classed "all pages"');
});
ok('the scan classes the every-page readers (CBList.every, CBPageMore.readAllPages) as all pages');
console.log('\nall ok (' + pass + ')');
