/* tests/r8-06-made-by-one-sentence.test.cjs: R8-06 / R8-11 (Fable walk R8, 29 Nov 2026): "who made the entry" was said two ways. The shop's Day book read the api's made_by; the practice door's entry panel read only the chit's
 * till person, so the typed MJ/2026-27/000006 showed amount and lines and no "made by", no recorded time: the auditor's view thinner than the owner's. One sentence now (CBBooksActing.madeByWords), used by both.
 * Runs the real files on the walk's entry shape. OWNS: the guard for R8-06 and R8-11. CALLED BY: ci. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.join(__dirname, '..', 'public', 'app');
const read = (name) => fs.readFileSync(path.join(APP, name), 'utf8');
const root = { document: { getElementById() { return null; } }, sessionStorage: { setItem() {} } };
root.window = root;
vm.runInNewContext(read('books-acting.js'), root);
const A = root.CBBooksActing;
const shop = 'Banksia Corner Cafe Pty Ltd (SIT AU R5)';
const typed = { entry_no: 'MJ/2026-27/000006', narration: 'ACCOUNT KEEPING FEE', made_by: shop, source: null, posted_by: null, recorded_at: '2026-11-29T01:00:00Z' };
// the shop's own screen: a writer that is the shop's name says nothing a person made (RW1-14)
assert.strictEqual(A.madeByWords(typed, shop), '');
assert.strictEqual(A.madeByWords(typed, { role: 'entity', name: shop }), ''); // the session object itself (cap-books reads SESSION once)
// a firm seat inside the client's books reads the writer, with the seat's role: never a bare company name
A.enter({ id: 'S', name: shop }, 'auditor');
assert.strictEqual(A.madeByWords(typed, ''), 'Made by ' + shop + ' (owner)');
// a person who made it is named as before; a bill the counter rang names its person itself
assert.strictEqual(A.madeByWords({ made_by: 'Ravi Kumar', source: null }, shop), 'Made by Ravi Kumar');
assert.strictEqual(A.madeByWords({ made_by: 'Ravi Kumar', source: { by: 'Casey Cashier' } }, shop), '');
// an adviser's posting still wins
assert.match(A.madeByWords({ made_by: 'x', posted_by: { name: 'Pat Lee', firm: 'Bayside Bookkeeping' } }, shop), /Pat Lee/);
// both screens use it, neither keeps its own made_by rule
const drill = read('books-grant-drill.js'), books = read('cap-books.js');
assert.ok(/CBBooksActing\.madeByWords\(entry/.test(drill), 'the practice door entry panel says who made it with the shared sentence');
assert.ok(/recorded_at: entry\.recorded_at/.test(drill), 'and the time the ledger took a typed entry');
assert.ok(/CBBooksActing\.madeByWords\(e, /.test(books), "the shop's Day book uses the same one");
assert.ok(!/e\.made_by !== SESSION\.entity/.test(books), 'no second made_by rule in the Day book');
console.log('  ok  R8-06/R8-11 who made an entry: one sentence, both screens');
// the sign-off: "signed off by <company>" is not a person an auditor can ask (R8-06)
const store = fs.readFileSync(path.join(APP, 'cap-bank-store.js'), 'utf8');
const body = /function bankStoreSignerFull\(item\) \{[^]*?\r?\n\}\r?\n/.exec(store)[0] + /function bankStoreIsShopName\(name\) \{[^]*?\r?\n\}\r?\n/.exec(store)[0];
const box = { tx: (s) => s, CBBooksActing: { isShopName: (n) => String(n).trim() === shop }, bankStoreSigner: (item) => item.by_name || '' };
vm.runInNewContext(body + ';this.f = bankStoreSignerFull;', box);
assert.strictEqual(box.f({ by_name: shop }), shop + ' (owner)');
assert.strictEqual(box.f({ by_name: 'Alex Accountant', by_firm: 'Bayside' }), 'Alex Accountant, Bayside');
console.log('  ok  R8-06 sign-off names the seat');
