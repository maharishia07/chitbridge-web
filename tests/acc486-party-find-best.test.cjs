'use strict';
/* ACC-486 (walk 7 Dec 2026): typing part of a name in the customer switcher and pressing Enter opens the best match, the choice the list highlights. */
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../public/app/cap-books-party.js', 'utf8');
const at = src.indexOf('function cbPartyFind'), end = src.indexOf('/* ═══ ACC-473 · THE BALANCE');
assert(at > 0 && end > at, 'cbPartyFind is in cap-books-party.js');
const rows = [{ party_id: 'P-1', name: 'Chola Auto' }, { party_id: 'P-2', name: 'J Nguyen' }, { party_id: 'P-3', name: 'Nguyen Bros' }];
let opened = null;
const ctx = { bkPartyLabel: (id, name) => id + ' · ' + name, cbPartyList: () => rows, cbPartyPick: (id) => { opened = id; }, document: { getElementById: () => ({ value: 'P-1' }) } };
vm.runInNewContext(src.slice(at, end), ctx);
const typeAndEnter = (text) => { opened = null; ctx.cbPartyFind({ value: text }, 'x'); return opened; };
assert.strictEqual(typeAndEnter('Nguyen'), 'P-2', 'a part of a name opens the first on the list that holds it');
assert.strictEqual(typeAndEnter(' nguyen '), 'P-2', 'case and spaces do not matter');
assert.strictEqual(typeAndEnter('p-3 · nguyen bros'), 'P-3', 'the exact words still win');
assert.strictEqual(typeAndEnter('zzz'), null, 'no match opens nothing');
assert.strictEqual(typeAndEnter(''), null, 'nothing typed opens nothing (an empty box matches every row)');
console.log('  ok  party find best match: 5 checks');
