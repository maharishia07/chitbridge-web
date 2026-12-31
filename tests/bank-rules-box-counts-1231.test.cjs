// The box after the rules posted: every line of the statement is counted in exactly one group, so the parts add up to "lines read".
// Seen 31 Dec 2026: "7 lines read. 3 posted, 1 suggested, 2 waiting" = 6.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-rules-said.js'), 'utf8');
const txf = (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]);
const box = vm.createContext({ txf, tx: (words) => words, txn: (one, many, n, values) => txf(n === 1 ? one : many, values), Set, Map });
vm.runInContext(source + '\n;this.groupOf = bkrsGroupOf; this.tally = bkrsTally; this.sentence = bkrsSentence; this.groups = BKRS_GROUPS;', box);

test('every mix of what is known about a line lands in one of the groups that are said', () => {
  const names = box.groups.map(([name]) => name);
  for (const byRules of [false, true]) {
    for (const inBooks of [false, true]) {
      for (const open of [false, true]) {
        for (const standing of ['', 'in', 'posted', 'ready', 'closed', 'wait', 'need', 'failed', 'something-new']) {
          assert.ok(names.includes(box.groupOf({ byRules, inBooks, open, standing })), [byRules, inBooks, open, standing].join(' '));
        }
      }
    }
  }
});

test('seven lines, one already in the books: the parts add up to seven', () => {
  const lines = [
    { inBooks: true, open: false, standing: 'in' },
    { byRules: true, open: true }, { byRules: true, open: true }, { byRules: true, open: true },
    { open: true, standing: 'ready' }, { open: true, standing: 'need' }, { open: true, standing: 'need' },
  ];
  const counts = box.tally(lines.map(box.groupOf));
  assert.strictEqual(counts.read, 7);
  assert.strictEqual(counts.posted + counts.books + counts.ready + counts.waits + counts.lock, counts.read);
  assert.strictEqual(counts.left, 3);
  assert.strictEqual(box.sentence(counts), '7 lines read. 3 posted by your rules, 1 already in your books, 1 ready for you to confirm, 2 waiting for you.');
});
