/* bank-same-day.test.cjs - A1: two statements of one account end on the same day. The SERVER says which closing counts; the Bank page chooses nothing.
 * HAND  seq 12 closes 5.10, seq 13 closes 124.60, both 31 Dec; the server marks seq 12 "does not count" and names the day on seq 13.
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
const older = { account_id: 'a1', period_to: '2026-12-31', closing_minor: 510, currency: 'AUD', counts: false };
const counting = { account_id: 'a1', period_to: '2026-12-31', closing_minor: 12460, currency: 'AUD', same_day: SAID };
const bank = (files) => run('bflBankOf')({ files }, { account_id: 'a1' });

test('the counted closing is shown whatever order the statements arrive in', () => {
  for (const files of [[older, counting], [counting, older]]) {
    assert.strictEqual(bank(files).minor, 12460);
    assert.strictEqual(bank(files).same.words, SAID.words);
  }
});

test('the day is said once, and nothing is said when they agree', () => {
  assert.match(run('bflSameDays')(run('bflEnds')({ files: [older, counting] }, { account_id: 'a1' })), /bank-flow-same-day.*different closing balances/);
  assert.strictEqual(run('bflSameDays')(run('bflEnds')({ files: [{ account_id: 'a1', period_to: '2026-12-31', closing_minor: 510 }] }, { account_id: 'a1' })), '');
});

test('the page never picks a closing by itself among statements of one day', () => {
  const picks = fs.readFileSync(path.join(__dirname, '../public/app/bank-flow.js'), 'utf8').split('\n').filter((line) => /\.closing_minor != null/.test(line));
  assert.ok(picks.length && picks.every((line) => line.includes('file.counts !== false')), picks.join('\n'));
});
