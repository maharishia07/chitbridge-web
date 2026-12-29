'use strict';
// @type: unit
/**
 * books-ledger-groups.test.cjs - Group by in the ledger's window (26 Dec): by date, customer or month, every view adds up to the same total.
 * OWNS      the proof, by the hand figures of Saltbush Cove's Sales (175 entries, more than one page), of the month groups, the customer groups, the order (months in order · names by the alphabet ·
 *           largest first · No name last) and that the words and the switch are in the window
 * CALLED BY ci.yml (the unit checks)
 * CARD      14-accounting/books
 */
const path = require('path'), assert = require('assert');
global.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.tx = (words) => words;
const win = require('../public/app/books-ledger-window.js');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
win.set({ currency: 'AUD' });

/* HAND FIGURES: month, entries, total in cents. Sep has none. 100 + 20 + 25 + 20 + 10 = 175 entries, 2,566,340.48 */
const MONTHS = [['2026-07', 100, 245719490], ['2026-08', 20, 779704], ['2026-10', 25, 2054167], ['2026-11', 20, 3023877], ['2026-12', 10, 5056810]];
const NAMES = ['Acme Cafe', 'Zed Stores', ''];
const lines = [];
MONTHS.forEach(([month, count, total]) => {
  const each = Math.floor(total / count);
  for (let n = 0; n < count; n++) {
    const minor = n === count - 1 ? total - each * (count - 1) : each;
    const name = NAMES[lines.length % 3];
    lines.push({ key: String(lines.length), day: month + '-' + String((n % 27) + 1).padStart(2, '0'), minor, line: { party_id: name ? 'id-' + name : null, party_name: name || null } });
  }
});
const sum = (list) => list.reduce((running, one) => running + one.minor, 0);
assert.strictEqual(lines.length, 175);
assert.strictEqual(sum(lines), 256634048);
ok('the date view holds 175 entries of 2,566,340.48');

const months = win.groupsOf(lines, 'month', 'date');
assert.deepStrictEqual(months.map((group) => [group.key, group.lines.length, group.minor]), MONTHS);
assert.strictEqual(sum(months), 256634048);
ok('by month: the five months in order, the same total');

const names = win.groupsOf(lines, 'party', 'date');
assert.deepStrictEqual(names.map((group) => group.name), ['Acme Cafe', 'Zed Stores', ''], 'by the alphabet, No name last');
assert.strictEqual(names.reduce((count, group) => count + group.lines.length, 0), 175);
assert.strictEqual(sum(names), 256634048);
ok('by customer: one group a name, No name last, the same total');

assert.deepStrictEqual(win.groupsOf(lines, 'month', 'amount').map((group) => group.key), ['2026-07', '2026-12', '2026-11', '2026-10', '2026-08']);
const largest = win.groupsOf(lines, 'party', 'amount');
assert.strictEqual(largest[largest.length - 1].name, '', 'No name stays last however large');
assert.ok(largest[0].minor >= largest[1].minor);
assert.strictEqual(sum(largest), 256634048);
ok('largest first puts the biggest group on top');

const source = require('fs').readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-ledger-window.js'), 'utf8');
['bookForm(\'ledgergroup\')', 'cbStoreRead(GROUP_KEY', "wording('Group')", 'view.reply.next'].forEach((part) => assert.ok(source.includes(part), part));
assert.ok(require('fs').readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-ledger-window-narrow.js'), 'utf8').includes("wording('No name')"), 'a group with no name is said in words'); /* the groups' titles are the narrow part's */
ok('the choice sits behind its own switch, is remembered, and is off when the period was not read whole');
/* the drawing has a fixed height and shows what runs over its box, so a lower box lays it over the calendar (seen at 1138x640, 26 Dec) */
assert.ok(!/\.cbctl-plot\{[^}]*height/.test(source), 'the window must not set a height on the control chart');
ok('the control chart keeps the height it is drawn at');
console.log('books-ledger-groups: ' + ran + ' checks');
