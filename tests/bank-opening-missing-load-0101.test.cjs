'use strict';
// COV-LOAD-0101: cap-bank-opening-missing.js loaded WHOLE under its real absolute path (the other check cuts single functions out of its text, so no run ever counted the file).
// Answers worked by hand from the file's own header: the statement opens at A$10,000.00, the books hold nothing the day before.
// Map cell: area 16 web_module public/app/cap-bank-opening-missing.js, column tested.
// CARD 16-finance/bank-reconciliation-and-bank-rail
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.join(__dirname, '..', 'public', 'app', 'cap-bank-opening-missing.js');
const october = { period_from: '2026-10-01', period_to: '2026-10-31' };
let waiting = null;
let saved = null;
let openLines = 0;
let stated = 1000000;
let books = 0;
const box = {
  BANK_PAGE: { acct: '1500', parsed: { from: '2026-11-01' } },
  txf: (words, values) => words.replace(/\{(\w+)\}/g, (_, key) => values[key]),
  bkbFig: (minor) => 'A$' + (minor / 100).toFixed(2),
  bkbE: (words) => words,
  bkDate: (day) => day,
  bkhMonthLong: (month) => (month === '2026-10' ? 'October 2026' : 'November 2026'),
  bkhAccountByCode: () => ({ account_id: 'a1' }),
  booksStartOf: () => '2026-07-01',
  brApart: (a, b) => Math.abs(a - b),
  bankStatedOpening: () => ({ minor: stated }),
  bankBooksOpening: () => books,
  bankLineCounts: () => ({ toAdd: 0, waiting: 0 }),
  bankStoreOpenLines: () => openLines,
  bankStoreLinesUnread: () => false,
  bankOpeningSaved: () => saved,
};
vm.createContext(box);
vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });

// no earlier month: no words, and the place for them stays empty
assert.strictEqual(box.bankEarlierWords(), '', 'the list of kept statements is not there: nothing is said');
assert.strictEqual(box.bankEarlierHtml(), '');
// nothing saved, nothing in the books: the owner records the statement's opening
assert.strictEqual(box.bankOpeningMissingWords(1000000), 'The books have no opening balance for this account. The owner records A$10000.00 under Opening balances; then this month can be signed off.');
assert.strictEqual(box.bankOpeningMissingWords(999999), '', 'not exactly the opening difference');
openLines = 1;
assert.strictEqual(box.bankOpeningMissingWords(1000000), '', 'a line is open: the usual sentence');
openLines = 0;
// an opening is saved and the statement opens elsewhere: 10,000.00 against 1.00, apart 9,999.00
saved = { figure: 'A$1.00' };
books = 100;
assert.strictEqual(box.bankOpeningMissingWords(999900), 'This statement opens at A$10000.00; the books show A$1.00 the day before. The owner sets this right under Opening balances; then this month can be signed off.');
// the saved opening is not read yet: nothing is said
saved = undefined;
assert.strictEqual(box.bankOpeningMissingWords(999900), '');
// the month before is kept and not in the books: it is named instead
saved = null;
books = 0;
box.bflEarlierWaiting = () => waiting;
waiting = october;
const named = 'October 2026 is not in your books yet. Add its lines first; then this statement opens where your books stand.';
assert.strictEqual(box.bankEarlierWords(), named);
assert.strictEqual(box.bankOpeningMissingWords(1000000), named);
assert.strictEqual(box.bankEarlierHtml(), '<span data-testid="bank-opening-earlier">' + named + '</span>');
// the waiting statement is of the same month: the days are named
waiting = { period_from: '2026-11-01', period_to: '2026-11-15' };
assert.strictEqual(box.bankEarlierWords(), 'The statement of 2026-11-01 to 2026-11-15 still has lines to post. Post them first; then this statement opens where your books stand.');

console.log('bank-opening-missing-load-0101: 11 answers, all as worked');
