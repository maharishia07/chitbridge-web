'use strict';
// @type: unit
/**
 * bank-rules-posted-list-1228.test.cjs - the list of what rules posted: date, amount, the rule in words, who switched it on, and Undo (28 Dec 2026).
 * OWNS      (1) one row per entry, Undo through the one Reverse, none on an entry already undone; (2) the way to the pages before and after; (3) nothing posted is said.
 * CALLED BY node tests/bank-rules-posted-list-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const file = path.join(__dirname, '..', 'public', 'app', 'cap-bank-rules-post.js');
vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
require('./lib/rules-buttons.cjs')();
globalThis.tx =(text) => text;
globalThis.esc = (text) => String(text);
globalThis.bkDate = (day) => day;
globalThis.bkMoney = (minor) => 'A$' + (minor / 100).toFixed(2);
globalThis.bkwWhenWords = () => 'Description has "power"';
globalThis.BANK_RULES = { conditions: [{ id: 'r1', when: {} }] };
const html = vm.runInThisContext('bkrpListHtml');
const run = (more) => Object.assign({ entry_id: 'e1', entry_no: 'PY/1', rule_id: 'r1', date: '2027-01-05', amount_minor: 4500, currency: 'AUD', allowed_by_name: 'Owner One', reversed: false }, more);

const drawn = html({ rows: [run(), run({ entry_id: 'e2', rule_id: 'gone', reversed: true })], total: 45, page: 2, limit: 20 });
assert.ok(drawn.includes('2027-01-05') && drawn.includes('A$45.00') && drawn.includes('Description has "power"') && drawn.includes('Owner One'));
assert.strictEqual(drawn.split('data-testid="bkrp-undo"').length - 1, 1);
assert.ok(drawn.includes('Undone') && drawn.includes('A deleted rule'));
assert.ok(/<button[^>]*data-testid="bkrp-newer"[^>]*data-page="1"/.test(drawn) && /<button[^>]*data-testid="bkrp-older"[^>]*data-page="3"/.test(drawn));
assert.ok(html({ rows: [], total: 0, page: 1, limit: 20 }).includes('No rule has posted yet.'));
console.log('ok  what the rules posted, a page at a time, with Undo');

const pressed = [];
globalThis.enReverse = (id, no) => pressed.push([id, no]);
vm.runInThisContext('bkrpUndo')({ dataset: { id: 'e1', no: 'PY/1', page: '2' } });
assert.deepStrictEqual(pressed, [['e1', 'PY/1']]);
console.log('ok  Undo is the one Reverse');
