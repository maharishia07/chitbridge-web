// The difference of a statement counts what the account's other statements explain: their open lines, and the entries made from their lines.
// Seen 31 Dec 2026: "429.90 unexplained", then "330.90 unexplained", where nothing was. The account that day, in minor units:
// bank 124.60, books 15.50; this statement still to post in 800.00, out 360.00; three other statements hold -117.90, -202.00 and -11.00.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs'), vm = require('node:vm');

const load = (file) => vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8'), { filename: path.join(__dirname, '..', 'public', file) });
const sandbox = { console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'engine', 'tax.js'), 'utf8'), sandbox);
globalThis.CBRegulation = sandbox.CBRegulation; /* the engine asks for the regulation pack before it loads, as the page does */
const engine = require(path.join(__dirname, '..', 'public', 'engine', 'bank-recon.js'));
/* the page around the matcher: its own answered-lines file, no answers kept */
globalThis.CBBankRecon = engine;
globalThis.BANK_PAGE = { to: '2026-12-31', ledger: [] };
globalThis.bkwAccount = () => ({});
globalThis.bkbCountry = () => 'AU';
globalThis.txf = (words) => words;
globalThis.bkDate = (day) => day;
load('app/cap-bank-answered.js');
globalThis.bankAnsweredPage = (lines, pairing) => ({ line_refs: pairing.line_refs, posted: pairing.posted, answered: { answered: {}, earlier: {} } });
load('app/cap-bank-others-open.js');

const line = (date, out, into, narration) => ({ date, debit_minor: out, credit_minor: into, narration });
const file = (lines, id) => ({ lines, pairing: { line_refs: lines.map((one, at) => id + ':' + at), posted: {} } });
const mine = [line('2026-12-31', 0, 80000, 'CASH'), line('2026-12-31', 36000, 0, 'FUEL')];
const three = () => [
  file([line('2026-12-20', 12000, 0, 'A'), line('2026-12-20', 0, 210, 'B')], 'one'),
  file([line('2026-12-30', 18000, 0, 'C'), line('2026-12-30', 2200, 0, 'D')], 'two'),
  file([line('2026-12-31', 1100, 0, 'E')], 'three')
];
const posted = [{ id: 'p', date: '2026-12-31', entry_no: 'E99', dr_minor: 9900, cr_minor: 0 }]; /* posted from another statement's line */
const others = (files, more) => Object.assign({ elsewhere: new Set(['E99']), complete: true, files, match: globalThis.bankOthersMatch }, more);
const difference = (files, ledger = posted, books = 1550, bank = 12460, more) => {
  const sides = bankOthersSides(ledger, mine, others(files, more), '2026-12-31');
  return engine.brs(Object.assign({ asOf: '2026-12-31', bookBalance_minor: books, bankBalance_minor: bank, country: 'AU' }, sides)).difference_minor;
};

test('every open line of the account is known: nothing is unexplained', () => {
  assert.strictEqual(difference(three()), 0);
});
test('without the other statements the difference is the -330.90 that is on them', () => {
  assert.strictEqual(difference(three(), posted, 1550, 12460, { complete: false }), -33090);
});
test('a real gap of 1.00 stays 1.00', () => {
  assert.strictEqual(Math.abs(difference(three(), posted, 1650)), 100);
});
test('only this statement open: its lines and the books make the bank balance', () => {
  assert.strictEqual(difference([], [], -31540), 0);
});
test('a line another statement holds that is already in the books by hand is not counted twice', () => {
  const hand = { id: 'h', date: '2026-12-30', entry_no: 'H1', dr_minor: 0, cr_minor: 5000 };
  const files = three().concat(file([line('2026-12-30', 5000, 0, 'BY HAND')], 'four'));
  assert.strictEqual(difference(files, posted.concat(hand), 1550 - 5000, 12460 - 5000), 0);
});
test('entered by hand before the days of the statement on the page, read with the other statements', () => {
  const hand = { id: 'h', date: '2026-12-29', entry_no: 'H1', dr_minor: 0, cr_minor: 5000 };
  const files = three().concat(file([line('2026-12-29', 5000, 0, 'BY HAND')], 'four'));
  assert.strictEqual(difference(files, posted, 1550 - 5000, 12460 - 5000, { books: [hand] }), 0);
});
test('the same line in two files is counted once', () => {
  assert.strictEqual(difference(three().concat(three()[2])), 0);
});
test('an entry is elsewhere only when its line is not one of this statement', () => {
  assert.deepStrictEqual([...bankOthersElsewhere({ line_refs: ['a'], posted: { a: 'E1', b: 'E2' } })], ['E2']);
});
