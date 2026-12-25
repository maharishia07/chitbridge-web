/* tests/fin218-count-by-file.test.cjs — FIN-218: the count of lines to answer is written to the file the page read, not to the first file that ends that day.
 * HAND: account a1 keeps a quarter q (1 Jul to 30 Sep) and its last month m (1 to 30 Sep), and one October file o. */
// @guard
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-statements.js'), 'utf8').replace(/\r\n/g, '\n');
const at = source.indexOf('async function bkstKeepCount');
const code = source.slice(at, source.indexOf('\n}\n', at) + 3);
const file = (id, from, to) => ({ id, account_id: 'a1', period_from: from, period_to: to, open_lines: null });

async function written(fileId, to) {
  const sent = [];
  const box = {
    BKST: { data: { accounts: [{ code: '1500', account_id: 'a1' }], files: [file('q', '2026-07-01', '2026-09-30'), file('m', '2026-09-01', '2026-09-30'), file('o', '2026-10-01', '2026-10-31')] } },
    BANK_PAGE: { fileId }, bkbMayAct: () => true, api: async (name, call) => { sent.push([call.params.id, call.body.open_lines]); },
    toast: () => {}, cbRefusalSaid: () => '', tx: (words) => words
  };
  vm.createContext(box);
  await vm.runInContext(code + '\nbkstKeepCount("1500", "' + to + '", 0)', box);
  return sent;
}

(async () => {
  assert.deepStrictEqual(await written('m', '2026-09-30'), [['m', 0]]);
  console.log('ok  the month was read: the month gets the count, not the quarter that ends the same day');
  assert.deepStrictEqual(await written('q', '2026-09-30'), [['q', 0]]);
  console.log('ok  the quarter was read: the quarter gets it');
  assert.deepStrictEqual(await written(null, '2026-10-31'), [['o', 0]]);
  console.log('ok  no id and one file ends that day: that file');
  assert.deepStrictEqual(await written(null, '2026-09-30'), []);
  console.log('ok  no id and two files end that day: neither is written');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
