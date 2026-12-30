'use strict';
/* Money between the business's own accounts needs its own question, so it has no tick on the Bank's one screen and is not in "Post these n" of the same payee.
   Run: node tests/bank-one-own-account-1229.test.cjs */
const assert = require('node:assert');
const { stand, line } = require('./support/bank-one-stand.cjs');

const move = (key) => line(key, 'TRANSFER', 500, { event: { class: 'savings' }, entry: { lines: [{ code: '1020', role: 'savings', dr_minor: 500 }, { code: '1010', role: 'bank', cr_minor: 500 }] } });
const rows = [line('a', 'TRANSFER', 100, { event: { class: 'savings' } }), move('m'), line('b', 'TRANSFER', 200, { event: { class: 'savings' } })];
const page = stand({ rows });
page.run("bnoMarkLines('', true)");
assert.strictEqual(page.run('bnoTicked().map((item) => item.key).join()'), 'a,b', 'no tick for the move between own accounts');
assert.strictEqual(page.run("bnoSamePayee(bkbLineRows()[0].item).map((item) => item.key).join()"), 'a,b', 'not with the others of the same payee');
assert.strictEqual(page.run("bnoSamePayee(bkbLineRows()[1].item).map((item) => item.key).join()"), 'm', 'and alone when it is the open line');
console.log('bank-one-own-account-1229: ok');
