/* tests/journal-draft-line-note-1231.test.cjs — the description typed on a journal's line goes with the draft, so it is there when the draft is opened again, approved and posted.
 * HAND  Rent 1,200.00 debit "January, shop front" · Bank 1,200.00 credit with blanks only as its description · a third line with nothing chosen. Expected: two lines; the first with its words and no blanks round them, the second with none.
 *   The reversing draft: the sides change places, the words stay with their line.
 * CARD 16-finance/cb-finance */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const source = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

const page = {
  console, EP: {}, tx: (words) => words, bkMoneyMinor: (text) => Math.round(Number(text) * 100), enIsJournal: () => true, enActs: () => {},
  ENTRY_SHEET: { ref: 'one', ev: { kind: 'journal' }, step: 3, v: { narration: 'Rent for January', date: '2027-01-02' }, lines: [
    { code: '6200', side: 'dr', amt: '1200.00', note: ' January, shop front ' }, { code: '1500', side: 'cr', amt: '1200.00', note: '   ' }, { code: '', side: 'dr', amt: '' }
  ] }
};
page.window = page;
vm.createContext(page);
vm.runInContext(source('cap-entry-journal.js'), page);
const plain = (value) => JSON.parse(JSON.stringify(value));

const draft = plain(page.CBJournalDraft.typed());
assert.deepStrictEqual(draft.lines, [{ code: '6200', dr_minor: 120000, note: 'January, shop front' }, { code: '1500', cr_minor: 120000 }]);
assert.deepStrictEqual([draft.narration, draft.date], ['Rent for January', '2027-01-02']);

const more = source('cap-journal-more.js'), at = more.indexOf('  function reversed('), end = more.indexOf('\n  }', at);
assert.ok(at > 0 && end > at, 'the reversing draft has its own function');
vm.runInContext('var words = tx;\n' + more.slice(at, end + 4) + '\nthis.reversed = reversed;', page);
assert.deepStrictEqual(plain(page.reversed(draft, '2027-02-01')).lines, [{ code: '6200', note: 'January, shop front', cr_minor: 120000 }, { code: '1500', dr_minor: 120000 }]);
console.log('  ok   a journal draft keeps the description of each line');
