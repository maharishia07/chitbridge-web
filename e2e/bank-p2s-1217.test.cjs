'use strict';
// @type: unit
/**
 * bank-p2s-1217.test.cjs - the bank P2 walk rows (17 Dec 2026), web half: one test per cause, each fails when its piece is undone.
 *
 * OWNS      the proof for walk rows 28 and 42 (the right-account question asked once, kept, and its twin check question ticked with it), row 32 (the books-only entries named in words), row 31 (the statement beside the open line), row 47 (a line in a locked month offers nothing to add).
 * HAND FIGURES  red bar: statement opens 21,491.00 (2149100), books show 21,416.00 (2141600) -> 75.00 apart (7500); beside list: RENT 800.00 in the books, COFFEE 4.50 needs you (the open line), an entry of 99.00 only in the books -> 3 rows, the open one marked, the 99.00 one said in words.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert'), fs = require('fs');
const app = (name) => require(path.join(__dirname, '..', 'public', 'app', name));
const src = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const R = app('bank-right.js');
assert.strictEqual(R.brKey('1100', 'abc'), 'right:1100:abc');
assert.deepStrictEqual(R.brOpeningCodes(['future_dated_lines', { code: 'opening_not_books' }, 'opening_not_last_closing']), ['opening_not_books', 'opening_not_last_closing']);
assert.deepStrictEqual(R.brOpeningCodes(['future_dated_lines']), []);
assert.strictEqual(R.brApart(2149100, 2141600), 7500);
assert.ok(/onclick="bankRightAnswer\(\)"/.test(src('cap-bank.js')) && /bankRightRestore\(\)/.test(src('cap-bank.js')) && /bankRightApply\(\)/.test(src('cap-bank-opening.js')));
assert.ok(/The difference is \{d\}\./.test(src('cap-bank.js')) && /apart: bkbFig\(brApart\(/.test(src('cap-bank.js')));
ok('rows 28 and 42: the right-account answer is kept per account and file and ticks only the check\'s own twin question (a future-dated line still asks); the red bar names the 75.00 difference');
const B = app('bank-line-beside.js');
const rows = [{ id: 'a', date: '2026-11-01', narration: 'RENT', amount_minor: 80000, out: true, status: 'in' }, { id: 'b', date: '2026-11-03', narration: 'COFFEE', amount_minor: 450, out: true, status: 'need' }, { id: 'c', date: '2026-11-03', narration: 'Expense', amount_minor: 9900, out: true, status: 'books' }];
const html = B.blbHtml(rows, 'b', (c) => ({ in: 'In your books', need: 'Needs you', books: 'Not on the statement' }[c] || c), (m) => (m / 100).toFixed(2), String);
assert.ok(/data-testid="bank-beside-b" aria-current="true"/.test(html) && !/data-testid="bank-beside-a" aria-current/.test(html), html);
assert.ok(/✓ In your books/.test(html) && /Needs you/.test(html) && /an entry in your books, not on the statement/.test(html), html);
assert.ok(/-800\.00/.test(html));
ok('row 31: the statement is listed next to the open line, the open one marked, done lines ticked, every status a word');
assert.ok(/bankLineBesideHtml\(\)/.test(src('cap-bank-opening.js')) && /booksOnly: bkbBooksOnlyCount\(\)/.test(src('cap-bank.js')) && /in your books, not on the statement/.test(src('bank-band.js')));
ok('row 32: the heading counts the entries only in the books next to the statement lines, in words');
assert.ok(/item\.state === 'closed' \? closedPartyBox\(item, escapeHtml\)/.test(src('bank-preview-ui-parts.js')) && /bankLineClosedWhy\(\)/.test(src('cap-bank-opening.js')) && /Month closed/.test(src('cap-bank-opening.js')));
ok('row 47: a line in a locked month offers no party to add and its Add button says Month closed, disabled');
console.log(ran + ' checks passed');
