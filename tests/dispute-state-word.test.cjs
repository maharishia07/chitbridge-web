/* tests/dispute-state-word.test.cjs - FW24-R21: a resolved dispute has ONE word. The chit history said "Dispute closed" where the dispute screens said "Resolved"; all read helpers.js statusWord('resolved').
 * HAND: statusWord('resolved') -> "Resolved" (the code capitalised); history of dispute_resolved says the same.
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public/app', file), 'utf8').replace(/\r\n/g, '\n');
const sheet = read('chit-sheet.js'), room = read('cap-dispute.js');
assert.ok(/get dispute_resolved\(\) \{ return statusWord\('resolved'\); \}/.test(sheet), 'the chit history reads the one mapping');
assert.ok(!/Dispute closed/.test(sheet + room), 'no second word for a resolved dispute');
assert.ok(!/label: (tx|T)\('Resolved'\)/.test(room), 'the dispute filters type no word of their own');
assert.ok(/statusWord\('resolved'\)/.test(room), 'the dispute screens read the mapping');
console.log('  ok   one word for a resolved dispute: history, filters and list');
