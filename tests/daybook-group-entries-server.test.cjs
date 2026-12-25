'use strict';
/**
 * tests/daybook-group-entries-server.test.cjs - ONE-FIGURE per-day entry count (28 Nov 2026, P2 extra drift): a paged Day book's group head says the SERVER's entry count for the day (week, month): GET /daybook's `entries_by_day`.
 *  - golden (hand case): 10 Nov holds two entries, 11 Nov one; the page holds ONE entry of 10 Nov: the day head says "2 entries", the week head "3 entries", never "1 entry".
 *  - the scan: the head takes the count from bkDvGroupEntries, not from entries.length.
 *  - an older api (no entries_by_day): no count in the head, never the rows loaded.
 *  - MUTATION: the head put back to entries.length goes red.
 * Run: node tests/daybook-group-entries-server.test.cjs
 */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const check = (what, fn) => { try { fn(); pass++; console.log('  ok  ' + what); } catch (e) { fail++; console.log('  FAIL ' + what + '\n      ' + e.message); } };
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
const NL = String.fromCharCode(10);
const fn = (text, name) => { const i = text.indexOf(NL + 'function ' + name + '('); if (i < 0) return ''; const j = text.slice(i + 1).indexOf(NL + '}' + NL); return text.slice(i, i + 1 + j + 2); };
const scan = (text) => {
  const out = [], head = fn(text, 'bkDvGroupSummary'), reader = fn(text, 'bkDvGroupEntries');
  if (!reader || !/entries_by_day/.test(reader)) out.push('no bkDvGroupEntries reading entries_by_day');
  if (/entries\.length/.test(head)) out.push('the head counts the rows loaded');
  if (!/bkDvGroupEntries\(mode, key\)/.test(text)) out.push('the group head does not read bkDvGroupEntries');
  return out;
};
check('the head reads the server per-day entry count and counts no loaded row', () => assert.deepStrictEqual(scan(src), []));
const box = { BK: { dv: { r: { entries_by_day: { '2026-11-10': 2, '2026-11-11': 1 } } } }, tx: (x) => x, txn: (a, b, n) => (n === 1 ? a : b).replace('{count}', n), bkMoney: (m) => (m / 100).toFixed(2), bkDaySales: () => ({ tenders: [] }), bkDvFmt: (d) => d, txf: (a) => a };
vm.createContext(box);
vm.runInContext(fn(src, 'bkDvKeyOf') + fn(src, 'bkDvGroupOf') + fn(src, 'bkDvByGroup') + fn(src, 'bkDvGroupEntries') + fn(src, 'bkDvGroupSummary'), box);
const page = [{ posting_date: '2026-11-10', lines: [] }];
const head = (mode, key) => box.bkDvGroupSummary('INR', null, box.bkDvGroupEntries(mode, key));
check('golden: the day head says 2 entries (the page holds 1)', () => assert.ok(/^2 entries/.test(head('day', '2026-11-10')), head('day', '2026-11-10')));
check('golden: the week head (Mon 9 Nov) says 3 entries, the month head 3 entries', () => { assert.ok(/^3 entries/.test(head('week', '2026-11-09')), head('week', '2026-11-09')); assert.ok(/^3 entries/.test(head('month', '2026-11')), head('month', '2026-11')); });
check('an older api (no entries_by_day): no count, never the page\'s own', () => { box.BK.dv.r = {}; assert.ok(!/entr/.test(head('day', '2026-11-10')), head('day', '2026-11-10')); });
check('MUTATION: the old head (entries.length) turns the scan red', () => {
  const old = src.replace("count == null ? [] : [txn('{count} entry', '{count} entries', count)]", "[txn('{count} entry', '{count} entries', entries.length)]");
  assert.notStrictEqual(old, src); assert.ok(scan(old).length > 0);
});
console.log('\n  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
