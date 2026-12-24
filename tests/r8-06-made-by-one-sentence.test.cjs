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
// V2-03 (4 Dec): the words come from posted_by only. An old row (posted_by null) says "not recorded" on every screen, never the company name (made_by) as if it were a person
assert.strictEqual(A.madeByWords(typed), 'Maker not recorded');
A.enter({ id: 'S', name: shop }, 'auditor');
assert.strictEqual(A.madeByWords(typed), 'Maker not recorded', 'the firm seat: never "Made by <company> (owner)"');
// a stamped person is named with the role; the till's person (source.by) is never read for it
assert.strictEqual(A.madeByWords({ made_by: 'x', source: { by: 'casey-till' }, posted_by: { name: 'Ravi Kumar', role: 'staff', firm: null } }), 'Made by Ravi Kumar (staff) for ' + shop);
assert.match(A.madeByWords({ made_by: 'x', posted_by: { name: 'Pat Lee', role: 'adviser', firm: 'Bayside Bookkeeping' } }), /^Made by Pat Lee · Bayside Bookkeeping \(adviser\)/);
// both screens use it, neither keeps its own made_by rule
const drill = read('books-grant-drill.js'), books = read('cap-books.js');
assert.ok(/CBBooksActing\.madeByWords\(entry/.test(drill), 'the practice door entry panel says who made it with the shared sentence');
assert.ok(/recorded_at: entry\.recorded_at/.test(drill), 'and the time the ledger took a typed entry');
assert.ok(/CBBooksActing\.madeByWords\(e\)/.test(books), "the shop's Day book uses the same one");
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
