/* tests/acc497-drill-opens-entry.test.cjs: ACC-497 — a P&L / balance sheet drill LINE opens its own entry (journal + source) in the ledger it lands on, not only the ledger.
 * HAND: the real bkLgOpenWanted (cap-books.js) with a stub list api: the wanted entry's row is opened by its row id; a wanted entry not on the page opens nothing; the wish is spent after one use.
 * The drill line's onclick must pass entry_id and entry_no on to bkOpenLedgerIn.
 * GUARD: remove the open call or the two extra arguments and this fails.  CARD 14-accounting/books-reports-drill */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
const start = src.indexOf('function bkLgOpenWanted(');
const end = src.indexOf('/* ── the list: a CBList declaration', start);
assert.ok(start > 0 && end > start, 'bkLgOpenWanted is in cap-books.js');
const opened = [];
const BK = { lt: { api: { open: (id, on) => opened.push([id, on]) }, wantEntry: null } };
const ctx = { BK, cbStoreRead: () => 'S' };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-taccount.js'), 'utf8') + '\n' + src.slice(start, end), ctx); /* the opener it calls (bkLgOpenEntry) lives there */
const lines = [{ _ix: 0, entry_id: 'e1', entry_no: 'JE-1' }, { _ix: 1, entry_id: 'e2', entry_no: 'JE-2' }];
BK.lt.wantEntry = { id: 'e2', no: 'JE-2' };
ctx.bkLgOpenWanted(lines);
assert.deepStrictEqual(opened, [['1', true]], 'the drill line\'s entry is opened by its row id');
assert.strictEqual(BK.lt.wantEntry, null, 'the wish is spent');
ctx.bkLgOpenWanted(lines);
assert.strictEqual(opened.length, 1, 'a second load opens nothing');
BK.lt.wantEntry = { id: 'zz', no: '' };
ctx.bkLgOpenWanted(lines);
assert.strictEqual(opened.length, 1, 'an entry not on this page opens nothing');
assert.ok(/escJs\(entry\.entry_id \|\| ''\)[^]*escJs\(entry\.entry_no \|\| ''\)/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-drill.js'), 'utf8')), 'the drill line passes its entry on'); /* the drill body moved to cap-books-drill.js (ACC-497b); same assertion */
assert.ok(/function bkOpenLedgerIn\(code, from, to, tab, label, entryId, entryNo\)/.test(src), 'the opener takes the entry');
/* ACC-553 (25 Dec): the finding's own data: Motor vehicle, 152 entries read 100 to a page, the pressed one is MJ/2026-27/000112 */
(async () => {
  const all = Array.from({ length: 152 }, (unused, at) => ({ _ix: at, entry_id: 'e' + (at + 1), entry_no: 'MJ/2026-27/' + String(at + 1).padStart(6, '0') }));
  const shown = [], marked = [], said = [];
  Object.assign(ctx, { BK_ALL_PAGES: 100, tx: (s) => s, toast: (s) => said.push(s), bkLgMore: async () => { BK.lt.r.lines = all.slice(); BK.lt.r.next = null; } });
  BK.lt = { sel: { code: '6080' }, api: { mark: (id) => marked.push(id), open: (id, on) => shown.push([id, on]) }, r: { lines: all.slice(0, 100), next: 'p2' }, wantEntry: { id: 'e112', no: 'MJ/2026-27/000112' } };
  await ctx.bkLgOpenWanted(BK.lt.r.lines);
  assert.deepStrictEqual(shown, [['111', true]], 'an entry past the first page is read to and opened');
  assert.deepStrictEqual(marked, ['111'], 'its row is drawn and brought into view (the grid draws 50 at a time)');
  BK.lt.wantEntry = { id: 'zz', no: '' };
  await ctx.bkLgOpenWanted(BK.lt.r.lines);
  assert.strictEqual(shown.length, 1, 'an entry that is nowhere opens nothing');
  assert.strictEqual(said.length, 1, 'and is said');
  console.log('acc497-drill-opens-entry ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
