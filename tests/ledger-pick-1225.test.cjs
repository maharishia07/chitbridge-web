/* tests/ledger-pick-1225.test.cjs — the ledger switch box (25 Dec 2026, BKS032): the tree's own search, the activity rule, the neighbours, the empty words, off by default.
 * HAND  five ledgers in tree order 1300 (control) · 1500 · 6010 · 6080 · 6090; moved in the period: 1300 1500 6080 → open 6080: before 1500, after none; open 1500: before 1300, after 6080.
 *   "6080" and "608" find 6080 by its number; "motor" and "vehicle" find "Motor vehicle expenses" by any part of the name; "080" is no number's beginning and finds nothing; 6010 has no activity and is still found.
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const tree = app('cap-books-tree.js');
/** one top-level function of the tree file, as written there */
const fromTree = (name) => new RegExp('^function ' + name + '\\b[\\s\\S]*?^\\}', 'm').exec(tree)[0];
const acct = (code, name) => ({ code, name });
function load(model, moved, on) {
  const page = {
    BK: { lt: { model, sel: { code: '6080' } } }, bookForm: () => on, esc: String, tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]),
    bkLtActive: (code) => moved.includes(String(code)), bkLtMoved: (code) => moved.includes(String(code)), bkLtBal: (code) => '<span data-testid="bal-' + code + '">A$1.00</span>',
    bkLtAcct: (code) => [].concat(...model.map((b) => b.ctrl.concat(...b.groups.map((g) => g.accts)))).find((a) => a.code === code) || null
  };
  vm.createContext(page);
  vm.runInContext([fromTree('bkShort'), fromTree('bkLtHit'), fromTree('bkLtLedgerHit'), app('cb-combo.js'), app('cap-books-ledgerpick.js')].join('\n'), page);
  return page;
}
const model = [{ ctrl: [acct('1300', 'Customers (control)')], groups: [{ accts: [acct('1500', 'Business bank account')] }] }, { ctrl: [], groups: [{ accts: [acct('6010', 'Rent'), acct('6080', 'Motor vehicle expenses'), acct('6090', 'Sundry expenses')] }] }];
const moved = ['1300', '1500', '6080'];
const page = load(model, moved, true);
const codes = (list) => Array.from(list, (entry) => entry.code);
const found = (words) => codes(page.bkPickShown(words).found);
assert.deepStrictEqual(codes(page.bkPickAll()), ['1300', '1500', '6010', '6080', '6090'], 'the order of the list on the left');
assert.deepStrictEqual(found('6080'), ['6080']);
assert.deepStrictEqual(found('608'), ['6080'], 'the number\'s beginning');
assert.deepStrictEqual(found('motor'), ['6080']);
assert.deepStrictEqual(found('Vehicle'), ['6080'], 'any part of the name, any case');
assert.deepStrictEqual(found('080'), [], 'the middle of a number is not its beginning');
/* Harbour's case: 1040 Motor vehicles has no entries, 6080 Motor vehicle expenses has: a word finds the one with entries first, an exact number wins anyway */
const motors = load([{ ctrl: [], groups: [{ accts: [acct('1040', 'Motor vehicles')] }, { accts: [acct('6080', 'Motor vehicle expenses'), acct('10401', 'Motor shed')] }] }], ['6080', '10401'], true);
assert.deepStrictEqual(codes(motors.bkPickShown('motor').found), ['6080', '10401', '1040'], 'ledgers with entries first, in list order');
assert.deepStrictEqual(codes(motors.bkPickShown('1040').found), ['1040', '10401'], 'the exact number always wins');
vm.runInContext("BK_PICK.words = 'motor';", motors);
assert.strictEqual(motors.bkPickListHTML().split('no entries').length - 1, 1, 'only the quiet one says so');
assert.deepStrictEqual(found('rent'), ['6010'], 'a ledger with no activity is found');
assert.deepStrictEqual(codes(page.bkPickShown('').active), moved, 'with nothing typed: the ledgers with activity');
assert.strictEqual(page.bkPickShown('').total, 5);
const beside = (code) => { const around = page.bkPickNeighbours(code); return [around.before && around.before.code, around.after && around.after.code]; };
assert.deepStrictEqual([beside('6080'), beside('1500'), beside('1300')], [['1500', null], ['1300', '6080'], [null, '1500']]);
const one = load([{ ctrl: [], groups: [{ accts: [acct('1500', 'Bank')] }] }], ['1500'], true);
assert.ok(!one.bkPickNeighbours('1500').before && !one.bkPickNeighbours('1500').after, 'one ledger: both arrows off');
vm.runInContext("BK_PICK.words = 'zebra';", page);
assert.ok(/No ledger with “zebra”\./.test(page.bkPickListHTML()) && !/role="option"/.test(page.bkPickListHTML()), 'nothing found is said, with no row to press');
vm.runInContext("BK_PICK.words = '';", page);
const list = page.bkPickListHTML();
assert.ok(/Ledgers with activity/.test(list) && /All 5 ledgers/.test(list) && !/data-testid="bal-/.test(list) && !/lp-opt-6010/.test(list), 'activity first, the rest behind "All 5 ledgers", no second bal id');
vm.runInContext('BK_PICK.all = true;', page);
assert.ok(/lp-opt-6010/.test(page.bkPickListHTML()), 'all ledgers list the quiet one');
const line = { other: { code: '6080' } };
assert.ok(/data-testid="tac-ledger" data-code="6080"/.test(page.bkPickOtherHTML(line, 'Motor vehicle expenses')), 'the other side opens its ledger');
assert.strictEqual(page.bkPickOtherHTML({ other: { code: '9999' } }, 'x'), '', 'a ledger the list does not offer is not a link');
assert.strictEqual(page.bkPickOtherHTML({}, 'x'), '');
const off = load(model, moved, false);
assert.strictEqual(off.bkPickOtherHTML(line, 'Motor vehicle expenses'), '', 'switched off: the T is as before');
assert.doesNotThrow(() => off.bkPickMount({ closest: () => ({ querySelector: () => ({}) }) }), 'switched off: the title is untouched');
/* a redraw takes the box away when the lines arrive: the next one takes over the keyboard and the typed words */
const box = (value, more) => Object.assign({ value, isConnected: false, bkHeld: true, focused: 0, selected: 0, getAttribute: () => '6080 Motor vehicle', setAttribute() {}, removeAttribute() {}, focus() { this.focused++; }, select() { this.selected++; } }, more);
const listEl = { hidden: true, innerHTML: '', querySelectorAll: () => [] };
vm.runInContext("BK_PICK = { open: true, words: 'mot', all: false, at: 0 };", page);
const kept = page.bkPickKept(box('mot'));
assert.ok(kept && kept.typed === 'mot' && kept.open, 'typed words and the open list are carried');
const next = box('1500 Bank', { isConnected: true });
page.bkPickRestore(next, listEl, kept);
assert.ok(next.focused === 1 && next.value === 'mot' && !next.selected && !listEl.hidden, 'the new box has the keyboard, the words and the list');
const after = box('1500 Bank', { isConnected: true });
page.bkPickRestore(after, listEl, page.bkPickKept(box('6080 Motor vehicle')));
assert.ok(after.focused === 1 && after.selected === 1 && after.value === '1500 Bank', 'nothing typed: the new name is selected, so typing replaces it');
assert.strictEqual(page.bkPickKept(box('x', { bkHeld: false })), null, 'the keyboard was elsewhere: not taken');
assert.strictEqual(page.bkPickKept(box('x', { isConnected: true })), null, 'the box still stands: nothing to carry');
assert.strictEqual(page.bkPickName({ code: '1500', name: '1500 Business bank account' }), '1500 Business bank account', 'the number is written once');
console.log('ledger-pick-1225: ok');
