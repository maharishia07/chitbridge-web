/* tests/r8-04-day-book-opened-entry-names-line.test.cjs: 14 Dec 2026, circle path check on a fresh AU shop (sit-grund, web baf65bf24): R8-04 (#885) made the Day book's Bill cell name the accepted statement line
   ("On bank statement ..., line 7"), but the Day book list no longer draws that cell: an opened bank-fee entry showed only the bank chip and the journal. The opened entry (bkDvNext, the Details a row opens
   to, owner and acting seat alike) now ends with bkBankLineHTML(entry): the ONE wording (CBBooksActing.bankLineWords). An entry with no bank line adds nothing.
   Run: node tests/r8-04-day-book-opened-entry-names-line.test.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
const slice = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, 'anchor ' + a); return src.slice(i, j); };
const parts = slice('function bkBankLineHTML', '/** the Day book\'s Bill cell') + slice('function bkDvNext(', '/** ACC-463: the entry\'s lines, one per account') + slice('function bkPostedByHTML', '/** a day as the shop\'s locale writes it'); /* R8-11: bkDvNext also draws the made-by line, so the REAL bkPostedByHTML and bkPostedByText ride along */
const make = (code) => new Function('esc', 'tx', 'CBBooksActing', 'bkDate', 'bkBankLineRecorded', 'bkDvGistHTML', 'CBList', 'bkDvJournalLines', 'bkDvJournalTotal', code + '; return bkDvNext;')(
  String, (s) => s, { bankLineWords: (l) => 'On bank statement ' + l.file_name + ', line ' + l.row, madeByWords: (e) => (e.posted_by ? 'Made by ' + e.posted_by.name : '') }, (d) => d, () => '', () => 'gist', { nextRow: () => '' }, () => '<lines/>', () => '<total/>');
const next = make(parts);
const withLine = { entry_no: 'MJ/2026-27/000002', posting_date: '2026-10-30', bank_line: { via: 'accepted', file_name: 'oct.csv', row: 7, date: '2026-10-30', account_code: '1500' } };
const h = next(withLine, 'AUD', true);
assert.ok(/On bank statement oct\.csv, line 7/.test(h), 'the opened entry names its statement line: ' + h);
assert.ok(!/db-bank-from/.test(next({ entry_no: 'SV/1', posting_date: '2026-10-01' }, 'AUD', true)), 'an entry with no bank line adds nothing');
const mutated = make(parts.replace(/\+\s*bkBankLineHTML\(entry\)/, '')); /* the unfixed shape */
assert.ok(!/On bank statement/.test(mutated(withLine, 'AUD', true)), 'MUTATION: without the call the sentence is missing');
const staffMade = Object.assign({ posted_by: { name: 'Alex' } }, withLine);
assert.ok(/Made by Alex/.test(next(staffMade, 'AUD', true)), 'R8-11: the opened entry says who made it (the real bkPostedByHTML)');
assert.ok(!/Made by/.test(mutated(withLine, 'AUD', true)) && !/db-posted-by/.test(next(withLine, 'AUD', true)), 'an entry with no stamp says nothing');
console.log('r8-04-day-book-opened-entry-names-line: ok');
