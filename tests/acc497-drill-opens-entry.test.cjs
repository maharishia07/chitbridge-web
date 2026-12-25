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
console.log('acc497-drill-opens-entry ok');
