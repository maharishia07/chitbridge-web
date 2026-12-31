/**
 * tests/ledger-address-drawn-1231.test.cjs — #ledgers/<code> on the DRAWN Ledgers page (31 Dec, OLDER-VIEW-1231 row 52): a link or a reload opened the last ledger and the address was ignored.
 * HAND  books with 1500 and 6010: #ledgers/6010 -> 6010; #ledgers -> nothing asked; #ledgers/9999 -> nothing asked and it is said. The drawn page asks this before the last ledger and drops the code once another is picked.
 * Run: node tests/ledger-address-drawn-1231.test.cjs
 */
// @guard
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const source = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

const said = [];
const box = { location: { hash: '' }, window: {}, toast: (words) => said.push(words), txf: (words, holes) => words.replace(/\{(\w+)\}/g, (all, key) => holes[key]) };
vm.createContext(box);
vm.runInContext(source('cap-books-ltree.js'), box);
const ACCOUNTS = [{ code: '1500' }, { code: '6010' }, { code: '6000', is_group: true }];
const asked = (hash) => { box.location.hash = hash; const one = box.bkLtAddressed(ACCOUNTS); return one && one.code; };

assert.strictEqual(asked('#ledgers/6010'), '6010');
assert.strictEqual(asked('#ledgers'), null);
assert.deepStrictEqual(said, [], 'nothing to say so far');
assert.strictEqual(asked('#ledgers/9999'), null);
assert.strictEqual(asked('#ledgers/6000'), null, 'a heading is no ledger');
assert.deepStrictEqual(said, ['There is no ledger 9999 in these books.', 'There is no ledger 6000 in these books.']);

const drawn = source('books-ledgers-drawn.js');
assert.ok(/function standing\(\) \{[^}]*bkLtAddressed\(page\.accounts\) \|\| root\.BK\.lt\.sel/.test(drawn), 'the drawn page asks the address first');
assert.ok(/function select\(code, party\) \{[\s\S]{0,400}?bkLtAskedCode\(\)[\s\S]{0,80}?replaceState/.test(drawn), 'another ledger picked: the address no longer names the first');
console.log('ledger-address-drawn: ok');
