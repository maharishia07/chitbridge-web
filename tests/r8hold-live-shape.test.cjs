/* tests/r8hold-live-shape.test.cjs: R8-06 / R8-06b / R8-10 held on sit-au after #878 + api #1526 (30 Nov 2026). The first tests ran the helpers on a hand-made shape (the shop's name handed in, a mocked acting
 * client); the live screen has (a) a saved session whose `entity` is the seat's HANDLE, the name only in the token's display_name, and (b) a ledger grid whose DEFAULT columns never listed Entry no.
 * This one runs the real files on the live shape. OWNS: the guard for the three. CALLED BY: ci. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.join(__dirname, '..', 'public', 'app');
const read = (n) => fs.readFileSync(path.join(APP, n), 'utf8');
const SHOP = 'Banksia Corner Cafe Pty Ltd (SIT AU R5)'; // what the api sends as made_by / by_name (probed live, 30 Nov)
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '');
const token = 'h.' + b64({ identity_type: 'entity', display_name: SHOP }) + '.s';
const jwtPayload = (t) => JSON.parse(Buffer.from(String(t).split('.')[1], 'base64').toString());
// the walk's saved session: entity = the seat handle, never the shop's name
const SESSION = { token, role: 'entity', name: 'r5q9r60-cafe', entity: 'r5q9r60-cafe' };
const root = { document: { getElementById() { return null; } }, sessionStorage: { setItem() {} } };
root.window = root;
vm.runInNewContext(read('books-acting.js'), Object.assign(root, { SESSION, jwtPayload }));
const A = root.CBBooksActing;
const entry = { made_by: SHOP, source: null, posted_by: null };
assert.strictEqual(A.madeByWords(entry), 'Maker not recorded', 'V2-03: an old row says not recorded, never the shop name or the session handle');
assert.strictEqual(A.isShopName(SHOP, ''), true, 'the token\'s display_name is the shop');
assert.strictEqual(A.isShopName('Alex Accountant', ''), false);
assert.strictEqual(A.madeByWords({ made_by: 'Ravi Kumar', source: null }), '', 'V2-03: made_by alone is never read for words (no posted_by key = the reader sent no stamp)');
// R8-06 sign-off: the same test, not a second one (and not a function that does not exist)
const store = read('cap-bank-store.js');
assert.ok(!/bkShopName/.test(store), 'no call to bkShopName: nothing defines it');
const body = /function bankStoreSignerFull\(item\) \{[^]*?\r?\n\}\r?\n/.exec(store)[0] + /function bankStoreIsShopName\(name\) \{[^]*?\r?\n\}\r?\n/.exec(store)[0];
const box = { tx: (s) => s, CBBooksActing: A, bankStoreSigner: (i) => i.by_name || '' };
vm.runInNewContext(body + ';this.f = bankStoreSignerFull;', box);
assert.strictEqual(box.f({ by_name: SHOP }), SHOP + ' (owner)', 'R8-06: the sign-off names the seat, never the bare company');
// R8-10: the ledger grid opens WITH its Entry no. column
const src = read('cap-books.js');
const dflt = /function bkLgDefaultCols\(kind\) \{[^]*?\r?\n\}\r?\n/.exec(src)[0];
const T = {}; vm.runInNewContext(dflt.replace(/bkLgIsBank\(kind\)/, "kind === 'bank'") + ';this.f = bkLgDefaultCols;', T);
for (const k of ['bank', 'plain', 'party', 'control']) assert.ok(T.f(k).includes('entry'), 'R8-10: ' + k + ' ledger opens with Entry no.');
console.log('  ok  R8-06 / R8-06b / R8-10 on the live shape');
