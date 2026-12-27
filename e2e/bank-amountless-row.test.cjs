/* bank-amountless-row.test.cjs - a statement row with neither money in nor money out is no line: never offered, counted or signed off (walk 27 Dec, "OPENING BALANCE 2026-12").
 * HAND  6 rows, the first an opening balance without amounts: 5 lines, the opening 1,000.00 kept · a row whose amount is missing (the balance moved 9.00) stays, to be asked.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
/* the reader wants the country packs loaded first, as a page loads them */
const sandbox = { console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'engine', 'tax.js'), 'utf8'), sandbox);
globalThis.CBRegulation = sandbox.CBRegulation;
const recon = require('../public/engine/bank-recon.js');
require('../public/app/bank-preview-check.js');
const read = (rows) => globalThis.CBBankPreviewCheck.parse(recon, 'Date,Description,Debit,Credit,Balance\n' + rows.join('\n'), { format: 'auto', country: 'AU', currency: 'AUD' });
const LINES = ['02/12/2026,RENT,100.00,,900.00', '03/12/2026,RENT,100.00,,800.00', '04/12/2026,SALES,,50.00,850.00', '05/12/2026,FEE,45.00,,805.00', '06/12/2026,SALES,,10.00,815.00'];
test('6 rows, 1 without amounts: 5 lines, and the opening stands', () => {
  const parsed = read(['01/12/2026,OPENING BALANCE 2026-12,,,1000.00'].concat(LINES));
  assert.strictEqual(parsed.ok, true);
  assert.strictEqual(parsed.lines.length, 5);
  assert.strictEqual(parsed.opening_minor != null ? parsed.opening_minor : parsed.opening_worked_minor, 100000);
});
test('a row whose amount is missing is not dropped', () => {
  const parsed = read(LINES.concat('07/12/2026,UNKNOWN,,,806.00'));
  assert.strictEqual(parsed.lines.length, 6);
});
