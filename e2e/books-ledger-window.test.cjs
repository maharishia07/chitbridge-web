'use strict';
// @type: unit
/**
 * books-ledger-window.test.cjs - the ledger's window (LW25-32/36, 25 Dec): its two sides, what the boxes keep, and the box's button with the switch on and off.
 * OWNS      the proof, by hand figures, that a cash or bank ledger reads Money out / Money in, every other Debit / Credit, that the side with more entries opens, and that the button is the window's only with bookForm('ledgerwin')
 * CALLED BY ci.yml (the unit checks)
 * CARD      14-accounting/books
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const app = (name) => path.join(__dirname, '..', 'public', 'app', name);
global.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.tx = (words) => words;
const win = require(app('books-ledger-window.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
/* HAND FIGURES: a bank ledger with 60,000.00 in once and three out: 44.00, 55.00, 418.00 */
const reply = { currency: 'AUD', lines: [{ date: '2026-07-01', dr_minor: 6000000, cr_minor: 0 }, { date: '2026-08-18', dr_minor: 0, cr_minor: 4400 }, { date: '2026-09-02', dr_minor: 0, cr_minor: 5500 }, { date: '2026-10-05', dr_minor: 0, cr_minor: 41800 }] };
const bank = win.sidesOf('1500'), other = win.sidesOf('6080');
assert.deepStrictEqual(bank.map((side) => side.words), ['Money out', 'Money in']);
assert.deepStrictEqual(other.map((side) => side.words), ['Debit', 'Credit']);
assert.strictEqual(win.openSide(reply, bank).words, 'Money out');
assert.strictEqual(win.openSide(reply, other).words, 'Credit', 'read as a ledger of the other kind it opens on the side with more entries');
ok('the sides are named by the ledger\'s kind and the fuller one opens');
win.set({ currency: 'AUD' });
const out = win.linesOf(reply, bank[0]), amounts = (lines) => lines.map((entry) => entry.minor).join();
assert.strictEqual(amounts(out), '4400,5500,41800');
assert.strictEqual(amounts(win.shownLines(out, { only: 'all', over: '55', under: '', sort: 'date' }, {})), '5500,41800', 'At least keeps the amount itself');
assert.strictEqual(amounts(win.shownLines(out, { only: 'all', over: '', under: '55', sort: 'date' }, {})), '4400', 'Under keeps less than it');
assert.strictEqual(amounts(win.shownLines(out, { only: 'all', over: '', under: '', sort: 'amount' }, {})), '41800,5500,4400');
assert.strictEqual(amounts(win.shownLines(out, { only: 'twins', over: '', under: '', sort: 'date' }, { 1: true })), '4400', 'only the marked twins');
ok('At least, Under, Largest first and the twins keep what they say');
/* the ledger box's button: the window only with the switch on */
const owned = (on) => {
  const names = [];
  const page = { bookForm: (part) => on && part === 'ledgerwin', BK: {}, document: { createElement: () => ({}), head: { appendChild: () => {} } }, CB_BUILD: '1', CBFocusPop: { mark: () => {}, item: () => {}, own: (selector, name) => names.push(selector + ' ' + name) } };
  page.window = page;
  vm.runInNewContext(fs.readFileSync(app('cap-books-focus.js'), 'utf8'), page);
  return names;
};
assert.deepStrictEqual(owned(true), ['#lt_pane Open this ledger large']);
assert.deepStrictEqual(owned(false), []);
ok('the box button opens the ledger window only with the switch on');
console.log(ran + ' checks passed');
