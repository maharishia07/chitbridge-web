/* bank-flow-later.test.cjs - one line of step 2 put off with Later: the list still draws every row, and that one is marked (walk 27 Dec: the list did not draw at all).
 * HAND  three lines, the second put off: three rows, "Later" once.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const lines = [6000, 8000, 9000].map((debit_minor, at) => ({ key: 'k' + at, ref: 'r' + at, line: { date: '2026-12-0' + (at + 1), narration: 'PAYEE ' + at, debit_minor, credit_minor: 0 } }));

test('a list with one Later line draws all its rows, the Later one marked', () => {
  const box = {
    console, bankRowNow: () => ({ key: '' }),bghGroups: () => ({ sure: [], likely: [], needs: [{ items: lines }] }), bulkSheet: () => ({ ctl: { view: () => ({ items: lines }) } }),
    bulkWillPost: () => true, bulkCurrency: () => 'AUD', bkMoney: (minor) => (minor / 100).toFixed(2), bkDate: (day) => day, bkstE: (value) => String(value), tx: (words) => words,
    bhtAccount: () => ({ code: '1500' }), bghLater: () => new Set(['r1']), bflRuleParts: () => ({ said: '', button: '' })
  };
  box.window = box;
  vm.createContext(box);
  for (const file of ['bank-flow-pick.js', 'bank-flow-views.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/app', file), 'utf8'), box, { filename: file }); /* the words of a line (bflSaid) are in the views file, as accounts.html loads both */
  box.bflFigure = (minor) => (minor / 100).toFixed(2);
  const parts = vm.runInContext("bflPickRows('2026-12').map(bflLineParts)", box);
  assert.strictEqual(parts.length, 3); /* the list control draws one row for each */
  const html = parts.map((one) => one.tick + one.words + one.account).join('');
  assert.strictEqual((html.match(/<small>Later<\/small>/g) || []).length, 1);
});
