'use strict';
// @type: unit
/**
 * fw07-fw09-home-evidence.test.cjs - FW-07 / FW-09 / FW-06 (walk 18 Dec 2026), the web half.
 *
 * OWNS      (1) the chip: an entry whose api evidence says doc_held is "Invoice held" (held, never No file); the same evidence without doc_held, or with a flag, keeps its old state (both directions);
 *           (2) "Books in to" reads the api's books_through (the newest entry), never sales.through (the last sale); (3) Home's Do first door says "{n} to do" for a card that carries the To do row count, so the digit and the words are one unit.
 * CALLED BY ci.yml (the unit checks): node e2e/fw07-fw09-home-evidence.test.cjs
 * CARD      28-platform-and-operations/home-facts
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
globalThis.tx = (text) => text;
require('../public/app/cap-evidence.js');
const stateOf = globalThis.CBEvidence.stateOf;
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

assert.strictEqual(stateOf({ doc: { chit_id: 'c1' }, count: 0, files: [], doc_held: true }).key, 'held');
assert.strictEqual(stateOf({ doc: { chit_id: 'c1' }, count: 0, files: [] }).key, 'none');
assert.strictEqual(stateOf({ doc: { chit_id: 'c1' }, count: 0, files: [], doc_held: true, flag: 'no_tax_invoice' }).key, 'flag');
assert.strictEqual(stateOf({ doc: null, count: 0, files: [], doc_held: true }).key, 'nodoc');
ok('the chip: doc_held is held; no doc_held stays No file; a flag still wins; no document stays No receipt');
assert.strictEqual(stateOf({ doc: null, count: 0, files: [], own_record: true }).key, 'own');
assert.strictEqual(stateOf({ doc: null, count: 0, files: [], own_record: true }).word, 'No file needed');
assert.strictEqual(stateOf({ doc: null, count: 1, files: [{}], own_record: true }).key, 'held');
ok('W2-46: our own sales invoice and a customer\'s money are never "No receipt"; a file on one still counts');

const overview = read('cap-books-overview.js');
assert.ok(/OVERVIEW\.answer\.books_through/.test(overview) && !/answer\.sales\.through/.test(overview));
ok('"Books in to" reads books_through, not the last sale');

const band = read('books-practice-band.js');
assert.ok(/practiceKit\.dayWords\(h\.books_through \|\| h\.sales_through\)/.test(band));
ok('the practice band says "Books in to" over books_through (the newest entry), the last sale only as a fallback for an older api');

const first = read('home2-first.js');
assert.ok(/sayText\('See your To do'\)/.test(first) && !/sayText\('Nothing needs you'\)/.test(first));
ok('the quiet Do-first line never claims zero: "See your To do" (Home cannot see every To do kind)');

const home = read('home2.js');
assert.ok(/function doorWords\(card\)/.test(home) && /data-needs-n/.test(home) && /sayText\('to do'\)/.test(home) && /t: doorWords\(card\)/.test(home));
ok('a card with a To do row count says "{n} to do" (the digit and the words are one unit)');
console.log('\n  ' + ran + ' passed · ' + ran + ' checks');
