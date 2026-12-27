/* bank-flow-held.test.cjs - a held line of step 2 stays held after its neighbours are in the books (walk 27 Dec: CORNER PANTRY 203.55 came free and Select all took it).
 * HAND  a payee paid 60.00, 80.00, 90.00, 103.45 and 203.55: the middle amount is 90.00, twice it is 180.00, so 203.55 is "much higher than usual" and held.
 *       With the other four accepted only 203.55 is still open: it is held all the same, because a payee's usual amount is read over every money-out line.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const lines = [6000, 8000, 9000, 10345, 20355].map((debit_minor, at) => ({ key: 'k' + at, line: { date: '2026-12-0' + (at + 1), narration: 'CORNER PANTRY', debit_minor, credit_minor: 0 } }));

function heldWhenOpen(open) {
  const sheet = { ctl: { view: () => ({ items: lines }) } };
  const box = {
    console, BKSH: sheet, bkshNow: () => sheet, bulkSheet: () => sheet, bghGroups: () => ({ sure: [], likely: [], needs: [{ items: open }] }),
    bulkWillPost: () => false, addEventListener: () => {}, document: { addEventListener: () => {}, querySelector: () => null }
  };
  box.window = box;
  vm.createContext(box);
  for (const file of ['bank-groups.js', 'bank-group-calendar.js', 'bank-group-window.js', 'bank-flow-pick.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/app', file), 'utf8'), box, { filename: file });
  return JSON.parse(vm.runInContext("JSON.stringify(bflPickRows('2026-12').filter((row) => row.held).map((row) => row.item.key))", box));
}

test('all five open: the far higher one is held', () => assert.deepStrictEqual(heldWhenOpen(lines), ['k4']));
test('its four neighbours are in the books: it is still held', () => assert.deepStrictEqual(heldWhenOpen(lines.slice(4)), ['k4']));
