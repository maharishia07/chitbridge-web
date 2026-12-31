/* bank-same-day.test.cjs - A1: the bank's figure at the end of a month is the one the SERVER says counts (counting_minor); the Bank page chooses nothing and reads no other closing.
 * HAND  seq 12 closes 5.10, seq 13 closes 124.60, both 31 Dec: the server gives the figure to seq 13 and names the day. 30 Nov closes 500.00; 31 Dec carries no closing and its month is signed at 900.00: the server gives 900.00 to the 31 Dec file.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const box = { console, tx: (words) => words, txf: (words) => words, bkstE: (value) => String(value), bkhNotAsked: () => false, bkbReadOnly: () => false, bkaMay: () => true, bhtAccount: () => null, bkQuiet: () => {}, bkMoney: (minor) => (minor / 100).toFixed(2) };
box.window = box;
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/app/bank-flow.js'), 'utf8'), box, { filename: 'bank-flow.js' });
const run = (code) => vm.runInContext(code, box);

const SAID = { day: '2026-12-31', statements: 2, words: 'Two statements end on 31 Dec 2026 with different closing balances.' };
const older = { account_id: 'a1', period_to: '2026-12-31', closing_minor: 510, currency: 'AUD' };
const counting = { account_id: 'a1', period_to: '2026-12-31', closing_minor: 12460, counting_minor: 12460, currency: 'AUD', same_day: SAID };
const bank = (files) => run('bflBankOf')({ files }, { account_id: 'a1' });
const ends = (files) => run('bflEnds')({ files }, { account_id: 'a1' });

test('the counted closing is shown whatever order the statements arrive in', () => {
  for (const files of [[older, counting], [counting, older]]) {
    assert.strictEqual(bank(files).minor, 12460);
    assert.strictEqual(bank(files).same.words, SAID.words);
  }
});

test('a month whose file carries no closing shows the figure the server sends for it, not the month before', () => {
  const november = { account_id: 'a1', period_to: '2026-11-30', closing_minor: 50000, counting_minor: 50000, currency: 'AUD' };
  const december = { account_id: 'a1', period_to: '2026-12-31', closing_minor: null, counting_minor: 90000, currency: 'AUD' };
  assert.deepStrictEqual([bank([december, november]).minor, bank([december, november]).day], [90000, '2026-12-31']);
});

test('the day is said once, and nothing is said when they agree', () => {
  assert.match(run('bflSameDays')(ends([older, counting])), /bank-flow-same-day.*different closing balances/);
  assert.strictEqual(run('bflSameDays')(ends([Object.assign({}, counting, { same_day: undefined })])), '');
});

test('the page reads no closing of its own choosing', () => {
  const source = fs.readFileSync(path.join(__dirname, '../public/app/bank-flow.js'), 'utf8');
  const body = source.slice(source.indexOf('function bflEnds'), source.indexOf('function bflRange'));
  assert.ok(body.includes('counting_minor') && !/\.closing_minor/.test(body), body);
});
