'use strict';
// @type: unit
/**
 * bank-chips-add-up.test.cjs - R7-10 (cell AU-C1-S1): the status chips over a statement's lines add up to "All", no line sits in no chip.
 *
 * OWNS      the proof that CBBankLines.options(cfg).views offers a chip for every status a line has: a line of a signed-off month ("Signed off") and a line only in the books each get their own
 *           chip when present, and the chips' filters between them match every line exactly once (never refused as unknown, never dropped). A page with neither shows the three chips as before.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-chips-add-up.test.cjs
 * FLOW      load public/app/bank-lines.js with plain stand-ins -> read the chips it hands the list -> count each line against the chips' filters
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const assert = require('assert');
globalThis.esc = (text) => String(text);
globalThis.CBLabKit = { statusIcon: () => '' };
globalThis.CBBankPreview = { dateText: (d) => d };
let seen = null;
globalThis.CBList = { reset() {}, mount: (host, opts) => { seen = opts; return { open() {}, refresh() {} }; } };
const Lines = require('../public/app/bank-lines.js');
const chipsFor = (rows) => { Lines.mount({}, { key: 'k', rows: () => rows, fmt: String }); return seen.views.items.filter((chip) => chip.key !== 'all'); };
const hits = (chip, row) => !chip.filt.status || chip.filt.status === row.status;
const row = (status) => ({ id: status, status, date: '2026-10-01' });
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const plain = [row('in'), row('in'), row('ready'), row('need')];
assert.deepStrictEqual(chipsFor(plain).map((chip) => chip.key), ['in', 'ready', 'need']);
ok('a page with only ordinary lines shows the three chips');

/* the walk's October statement: seven lines in the books and one line of a signed-off month that is not in them */
const signedMonth = [row('in'), row('in'), row('in'), row('in'), row('in'), row('in'), row('in'), row('signed')];
const chips = chipsFor(signedMonth);
assert.ok(chips.some((chip) => chip.key === 'signed'), 'a "Signed off" chip is offered when a line is signed off');
signedMonth.forEach((line) => assert.strictEqual(chips.filter((chip) => hits(chip, line)).length, 1, 'line ' + line.status + ' sits in exactly one chip'));
assert.strictEqual(signedMonth.length, chips.reduce((sum, chip) => sum + signedMonth.filter((line) => hits(chip, line)).length, 0), 'the chips add up to All');
ok('a signed-off line has its own chip and the chips add up to All (R7-10)');

assert.ok(!chipsFor(plain).some((chip) => chip.key === 'signed' || chip.key === 'books'), 'no chip for a status no line has');
const owner = [row('in'), row('books'), row('signed')];
assert.deepStrictEqual(chipsFor(owner).map((chip) => chip.key).sort(), ['books', 'in', 'need', 'ready', 'signed']);
ok('books-only and signed chips show only where a line has them');
console.log('\n  ' + ran + ' passed · ' + ran + ' checks');
