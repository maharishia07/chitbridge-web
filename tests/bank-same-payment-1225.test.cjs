/* tests/bank-same-payment-1225.test.cjs — FIN-195: "Yes, same payment" is kept as an accept mark and read again. Hand figures; pure: no browser, no server.
 * module under test: public/app/cap-bank-answered.js (bankAnsweredOf · bankNearRows · bankAnsweredKeep · bankAnsweredLists) */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const box = { txf: (text, bits) => text.replace(/\{(\w+)\}/g, (_, key) => bits[key]), bkDate: (iso) => iso, bankStoreState: { view: { file: { hash: 'dec' } } } };
const marks = [];
let rec = { accepted: {} };
box.bkbRec = () => rec;
box.bkbStep = (action) => { marks.push(action); rec.accepted[action.key] = { how: action.how, ledger: action.ledger }; return true; };
box.CBBankRecon = { lineKey: (line, nth) => [line.date, 'out', line.debit_minor, ''].join('|') + (nth ? '#' + nth : '') };
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-answered.js'), 'utf8'), box);
const run = (name, ...args) => JSON.parse(JSON.stringify(vm.runInContext(name, box)(...args)));
const key = box.CBBankRecon.lineKey;
const mark = (no) => ({ how: 'same_payment', ledger: [no] });
const ok = (name) => console.log('  ok  ' + name);

// two typed 42.00 on 13 Dec; lines 14 and 15: Yes on the line of the 15th takes its own entry only
const two = [{ date: '2026-12-14', debit_minor: 4200 }, { date: '2026-12-15', debit_minor: 4200 }];
let said = run('bankAnsweredOf', { lines: two, lineKey: key, rec: { accepted: { '2026-12-15|out|4200|': mark('E1') } }, live: { E1: true, E2: true }, from: '2026-12-01', fileHash: 'dec' });
assert.deepStrictEqual(said.answered, { 1: 'E1' });
assert.deepStrictEqual(said.taken, { E1: true });
ok('one Yes answers one line and takes one entry; the other 42.00 stays free');

// the entry reversed later: it is not among the live ones, so the line asks again
said = run('bankAnsweredOf', { lines: two, lineKey: key, rec: { accepted: { '2026-12-15|out|4200|': mark('E1') } }, live: { E2: true }, from: '2026-12-01', fileHash: 'dec' });
assert.deepStrictEqual([said.answered, said.taken], [{}, {}]);
ok('a reversed entry frees its line');

// an ordinary accept (the engine matched it) is not a "same payment" answer
said = run('bankAnsweredOf', { lines: two, lineKey: key, rec: { accepted: { '2026-12-15|out|4200|': { how: 'amount+date', ledger: ['E1'] } } }, live: { E1: true }, from: '2026-12-01', fileHash: 'dec' });
assert.deepStrictEqual(said.answered, {});
ok('only the person\'s own "same payment" answers pair a line');

// twins (same day, same amount): an answer from another file is not guessed onto one of them
const twins = [two[0], two[0]], given = { accepted: { '2026-12-14|out|4200|': mark('E1') }, markFile: { '2026-12-14|out|4200|': 'dec' } };
assert.deepStrictEqual(run('bankAnsweredOf', { lines: twins, lineKey: key, rec: given, live: { E1: true }, from: '2026-12-01', fileHash: 'dec' }).answered, { 0: 'E1' });
assert.deepStrictEqual(run('bankAnsweredOf', { lines: twins, lineKey: key, rec: given, live: { E1: true }, from: '2026-12-01', fileHash: 'dec-again' }).answered, {});
ok('the same file keeps the answer on its line; a fuller file with twins asks again');

// file to 30 Nov, entry 3 Dec, Yes; December's file: the entry is November's line, not "missing" from December
said = run('bankAnsweredOf', { lines: [{ date: '2026-12-09', debit_minor: 67000 }], lineKey: key, rec: { accepted: { '2026-11-30|out|1000|': mark('E3') } }, live: { E3: true }, from: '2026-12-01', fileHash: 'dec' });
assert.deepStrictEqual([said.earlier, said.taken], [{ E3: true }, { E3: true }]);
assert.deepStrictEqual(run('bankAnsweredLists', { rows: [], unmatched_ledger: [{ id: 'E3#0' }, { id: 'E4#1' }] }, [], [], said, '2026-12-31').unmatched_ledger, [{ id: 'E4#1' }]);
ok('an earlier statement\'s entry is neither missing nor offered again');

// entry before the file: the answered line leaves the unmatched list. Entry after the period: it stays there, in words
const lists = (day) => run('bankAnsweredLists', { rows: [{ i: 0, ledger: ['E5#n0'] }], unmatched_ledger: [] }, [{ narration: 'RENT' }], [{ id: 'E5#n0', date: day }], { answered: { 0: 'E5' }, earlier: {} }, '2026-11-30').unmatched_stmt;
assert.deepStrictEqual(lists('2026-11-13'), []);
assert.deepStrictEqual(lists('2026-12-03'), [{ i: 0, narration: 'RENT (on the statement, in the books on 2026-12-03)' }]);
ok('the reconciliation keeps the line only when the books get it after the period');

// the near read: outside the period only; never an entry this account's own line made, a transfer apart
const rows = [
  { ref: 'A', date: '2026-11-28', cr_minor: 100 }, { ref: 'B', date: '2026-12-05', cr_minor: 100 },
  { ref: 'C', date: '2027-01-03', cr_minor: 100 }, { ref: 'D', date: '2026-11-29', cr_minor: 100, event_type: 'transfer' }
];
const near = run('bankNearRows', rows, { from: '2026-12-01', to: '2026-12-31' }, (no) => no === 'C' || no === 'D');
assert.deepStrictEqual(near.map((row) => [row.entry_no, row.id]), [['A', 'A#n0'], ['D', 'D#n1']]);
ok('the near list is 28 Nov and the transfer, not the period\'s own and not this account\'s own post');

// the press: the mark carries the entry number and the file, and the sheet forgets its own copy
const forgot = [];
rec = { accepted: {} };
run('bankAnsweredKeep', { pairsMade: () => ({ 'bank:fp-1': 'MJ/7#3' }), view: () => ({ parsed: { lines: two } }), unpair: (ref) => forgot.push(ref) },
  { project: { refsOf: (lines) => lines.map((line, i) => 'bank:fp-' + i) } }, '1500');
assert.deepStrictEqual(JSON.parse(JSON.stringify(marks)), [{ act: 'accept', key: '2026-12-15|out|4200|', how: 'same_payment', chits: [], ledger: ['MJ/7'] }]);
assert.strictEqual(JSON.stringify([rec.markFile, forgot]), JSON.stringify([{ '2026-12-15|out|4200|': 'dec' }, ['bank:fp-1']])); /* as text, as above: the objects come from the page's own world */
ok('Yes writes one accept mark, how same_payment, with the entry');
console.log('8 passed');
