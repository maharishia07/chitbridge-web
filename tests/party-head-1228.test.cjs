/* tests/party-head-1228.test.cjs — in the one-row head a party's statement uses the ledger's own box: no second picker.
 * OWNS      the proof of the parties listed and found in the box, the ‹ › neighbours, and that the old picker stays where the row is off
 * CALLED BY ci.yml
 * FLOW      the real cap-books-ledgerpick.js in a stand-in page with three customers, the one owing most first
 * CARD      14-accounting/books
 * ID        BKS032
 * OWNER     cb-accounting
 * RISK      ui
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const source = ['cb-combo.js', 'cap-books-ledgerpick.js'].map((name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8')).join('\n');
const rows = [{ party_id: 'a', name: 'Anchor', balance_minor: 900 }, { party_id: 'b', name: 'Bay', balance_minor: 500 }, { party_id: 'c', name: 'Cove', balance_minor: 0 }];
/** the file in a page with no body and no head, so it neither watches nor styles */
const load = (rowOn) => {
  const ctx = { BK: { lt: { model: [], sel: { code: '1300', party: 'b' } }, duesCur: 'AUD' }, bookForm: (name) => rowOn || name === 'ledgerpick', esc: String, tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]),
    cbPartyList: () => rows, bkPartyLabel: (id, name) => name, bkMoney: (minor) => 'A$' + minor / 100,
    document: { createElement: () => { const el = { attrs: {}, setAttribute(k, v) { el.attrs[k] = v; }, addEventListener() {} }; return el; } } };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  return ctx;
};
const ctx = load(true);
const listed = ctx.bkPickListHTML();
assert.deepStrictEqual(listed.match(/data-party="(\w)"/g), ['data-party="a"', 'data-party="b"', 'data-party="c"']);
assert.ok(listed.includes('A$9') && !listed.includes('A$0'), 'what is owed, and nothing where nothing is');
vm.runInContext("BK_PICK.words = 'co';", ctx);
assert.deepStrictEqual(ctx.bkPickListHTML().match(/data-party="(\w)"/g), ['data-party="c"']);
vm.runInContext("BK_PICK.words = 'zebra';", ctx);
assert.ok(/No ledger with “zebra”\./.test(ctx.bkPickListHTML()));
const [before, after] = ctx.bkPickPartyArrows(ctx.BK.lt.sel);
assert.deepStrictEqual([before.attrs['aria-label'], after.attrs['aria-label'], before.disabled, after.disabled], ['Earlier: Anchor', 'Later: Cove', false, false]);
assert.ok(before.className.split(' ').includes('lp-pstep') && !before.className.split(' ').includes('lp-step'), 'the one-row head hides a ledger\'s arrows, not these');
ctx.BK.lt.sel.party = 'a';
assert.strictEqual(ctx.bkPickPartyArrows(ctx.BK.lt.sel)[0].disabled, true);
assert.strictEqual(load(false).bkPickParty(), null, 'the row off: the statement keeps its own picker');
console.log('party-head-1228: ok');
