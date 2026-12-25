/* tests/fin218-month-figure.test.cjs — the figure a month says "to answer" is the button's figure (toAdd), not every open line.
 * HAND: August holds 3 lines to answer and 2 that wait for the owner (open 5); September holds 0 to answer and 2 that wait (open 2). */
// @guard
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const home = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-home.js'), 'utf8').replace(/\r\n/g, '\n');
const line = (name) => { const found = home.split('\n').find((text) => text.indexOf('const ' + name + ' = ') === 0); assert.ok(found, name + ' is there'); return found; };

const counts = { '2026-08': { toAdd: 3, open: 5 }, '2026-09': { toAdd: 0, open: 2 } };
const box = { BANK_PAGE: { counts: {}, parsed: { from: '2026-08-01', to: '2026-09-30' } }, bankLineCounts: (month) => counts[month] };
vm.createContext(box);
const said = vm.runInContext(line('bankOpenInMonth') + '\n' + line('bankOpenLinesInMonth') + '\n[bankOpenInMonth("2026-08"), bankOpenInMonth("2026-09"), bankOpenInMonth("2026-10"), bankOpenLinesInMonth("2026-09"), bankOpenLinesInMonth("2026-10")]', box);
assert.deepStrictEqual(JSON.parse(JSON.stringify(said)), [3, 0, null, 2, 0]);
console.log('ok  a month says what is to answer (3, never 5); waiting lines still hold back Sign off; a month not read is null, never 0');

/* HAND: 242 lines, 17 of them with a guess. While the statement is signed only the 17 are left in toAdd: that leftover was stored and came back as "17 lines to answer" after a re-opening. */
const sheet = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-sheet.js'), 'utf8').replace(/\r\n/g, '\n');
const at = sheet.indexOf('function bkshTodo()'), todo = sheet.slice(at, sheet.indexOf('\n}\n', at) + 3);
const kept = (signed) => {
  const sent = [];
  const world = { BKSH: { ctl: {} }, bankLineCounts: () => ({ toAdd: signed ? 17 : 242 }), bankStoreSignedNow: () => signed, bkstKeepCount: (code, to, open) => sent.push(open), bkshStatementAccount: () => ({ code: '1500' }), bkshBook: () => ({ to: '2026-12-18' }) };
  vm.createContext(world);
  vm.runInContext(todo + '\nbkshTodo()', world);
  return sent;
};
assert.deepStrictEqual(kept(null), [242]);
assert.deepStrictEqual(kept({ open_lines: 0 }), []);
console.log('ok  the count is kept while the statement is open, never while it is signed');
