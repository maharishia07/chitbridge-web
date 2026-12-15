'use strict';
// @type: unit
/**
 * r811-opened-entry-made-by.test.cjs - R8-11 (circle counted run, 14 Dec 2026, shop au2gesu0): an entry made by a named staff login said nothing of its maker in the auditor's Day book:
 * the row showed only the initials "AA" (the sentence was a hover title) and the opened entry had no made-by line at all. The api sends posted_by {name, role, firm} to every seat (lib/books-daybook.js postedByIn).
 *
 * OWNER     cb-accounting
 * RISK      auditor trail (who made an entry)
 * OWNS      the opened entry (cap-books.js bkDvNext) says "Made by <name> (staff)" through the ONE formatter (CBBooksActing.madeByWords), and nothing for the owner's own entry (ACC-501)
 * CALLED BY CI (offline guards) · by hand: node e2e/r811-opened-entry-made-by.test.cjs
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * FLOW      api row with posted_by -> bkDvNext -> bkPostedByHTML -> bkPostedByText -> CBBooksActing.madeByWords
 * FAILS WHEN  the opened entry of a staff-made entry has no "Made by" line, or the owner's own entry gets one
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { liftFns } = require('./lib/lift-fn.cjs');
const FILE = 'public/app/cap-books.js';
let failures = 0;
const check = (ok, msg) => { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) failures++; };
const acting = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-acting.js'), 'utf8');
const box = { window: {}, document: { addEventListener() {}, getElementById: () => null, querySelector: () => null }, console, setTimeout, SESSION: null };
box.window = box; box.self = box;
vm.createContext(box);
vm.runInContext(acting, box);
Object.assign(box, {
  esc: (s) => String(s), tx: (s) => s, CBList: { nextRow: (cells) => '[' + cells.join(' | ') + ']' },
  bkDvGistHTML: () => 'gist', bkDvJournalLines: () => '', bkDvJournalTotal: () => '', bkBankLineHTML: () => '', bkQuiet: (n, f, d) => d
});
vm.runInContext(liftFns(FILE, ['bkDvNext', 'bkPostedByHTML', 'bkPostedByText']) + '\nthis.f = { bkDvNext };', box);
const open = (entry) => box.f.bkDvNext(entry, 'AUD', false, false, null);

console.log('\n== R8-11 · who made the opened entry ==\n');
const staff = { entry_no: 'MJ/2026-27/000003', posted_by: { name: 'Alex Accountant (SIT AU R5)', role: 'staff', firm: null } };
check(/data-testid="db-posted-by">Made by Alex Accountant \(SIT AU R5\) \(staff\)</.test(open(staff)), 'a staff-made entry: the opened entry says "Made by Alex Accountant (SIT AU R5) (staff)"');
check(!/db-posted-by/.test(open({ entry_no: 'MJ/2026-27/000002', posted_by: { name: null, role: 'owner', firm: null } })), 'the owner\'s own entry says nothing (ACC-501)');
check(/Maker not recorded/.test(open({ entry_no: 'J9', posted_by: null })), 'a row from before the stamp: "Maker not recorded", never guessed');
check(!/db-posted-by/.test(open({ entry_no: 'J10' })), 'a reader that sends no posted_by key: nothing is said');
process.exitCode = failures ? 1 : 0;
console.log('\n' + (failures ? failures + ' FAILED' : 'passed'));
