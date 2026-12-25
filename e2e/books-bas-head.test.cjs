'use strict';
// @type: unit
/**
 * books-bas-head.test.cjs - the BAS head box (books-form part 'bas'): one arrangement for every quarter, and the chosen quarter named by its period alone.
 * OWNS      the proof that the grid places of the head do not hang on the due chip, the sentence keeps its own line, and the chosen period's words are bare with the head on
 * CALLED BY ci.yml (the unit checks)
 * NOT HERE  widths and heights: walked on a booked box at 1138, 1920 and 390 and recorded in the PR
 * CARD      14-accounting/books
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const rules = app('cap-bas-head.css').split('\n').filter((line) => line.includes('{'));
const placed = rules.filter((line) => /grid-(row|column):/.test(line));
assert.strictEqual(placed.length >= 4, true);
for (const line of placed) assert.strictEqual(line.split('{')[0].includes('pr-due-chip'), false, 'a place that hangs on the chip moves from quarter to quarter: ' + line);
for (const line of placed) assert.strictEqual(line.includes(':has(#pr_s)'), true, 'only the Australian return: ' + line);
assert.strictEqual(rules.some((line) => line.includes('pr-due-chip"]) [data-testid="pr-prepared"]{visibility:hidden}')), true, 'a quarter with the chip keeps the line, empty');
console.log('ok  one arrangement for every quarter; India, VAT and not registered are left alone');
const source = app('cap-period-close.js');
const bare = source.split('\n').find((line) => line.startsWith('const peBasPickBare'));
const page = { PE_RET: { r: { period: { period: '2027-Q4' } } }, head: true };
vm.runInNewContext('const peBasHeadOn = () => head;\n' + bare + '\nanswer = [peBasPickBare({ period: "2027-Q4" }), peBasPickBare({ period: "2027-Q3" })];', page);
assert.strictEqual(page.answer.join(), 'true,false');
page.head = false;
vm.runInNewContext('answer = peBasPickBare({ period: "2027-Q4" });', page);
assert.strictEqual(page.answer, false, 'head off: the picker reads as before');
console.log('ok  the chosen quarter reads by its period alone, with or without a chip');
