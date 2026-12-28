/* The Bank flow asks the statement's open question once under the steps, and greys the buttons it holds (28 Dec: "Answer the questions about this statement first." with no question anywhere).
 * OWNS the offline guard of bflGateHtml (bank-flow-pick.js) and of the two sentences shown without "Say why before going on". CARD 16-finance/bank-reconciliation */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const source = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').split('\r\n').join('\n');
const cut = (text, name) => { const at = text.indexOf('function ' + name + '('); assert.ok(at >= 0, name); return text.slice(at, text.indexOf('\n}\n', at) + 2); };

const box = {
  BFL_SIGHT: { blind: false }, bkbReadOnly: () => false, bkbMayAct: () => true, bghPrimed: () => true, bflPageHolds: () => true,
  bankOpeningHtml: () => '', bankAddBlockerButton: () => ''
};
vm.createContext(box);
vm.runInContext(cut(source('bank-flow-pick.js'), 'bflGateHtml') + ';this.gate=bflGateHtml;', box);
assert.strictEqual(box.gate({}, '2026-11', 'needs'), '', 'nothing pending, nothing drawn');
box.bankOpeningHtml = () => '<b>opening</b>';
for (const tab of ['needs', 'guessed', 'all']) assert.ok(/bank-flow-gate/.test(box.gate({}, '2026-11', tab)) && /opening/.test(box.gate({}, '2026-11', tab)), tab);
for (const tab of ['statements', 'months']) assert.strictEqual(box.gate({}, '2026-11', tab), '', tab);
box.bkbReadOnly = () => true;
assert.strictEqual(box.gate({}, '2026-11', 'needs'), '', 'a reader is given no button');
box.bkbReadOnly = () => false; box.BFL_SIGHT.blind = true;
assert.strictEqual(box.gate({}, '2026-11', 'needs'), '', 'a login without sight of costs is given no button');
box.BFL_SIGHT.blind = false; box.bankOpeningHtml = () => ''; box.bankAddBlockerButton = () => '<i>confirm</i>';
assert.ok(/confirm/.test(box.gate({}, '2026-11', 'needs')), 'another open question gets its Confirm');

/* at Keep and on the page the sentence asks for nothing that cannot be given */
const rows = { tx: (s) => s };
vm.createContext(rows);
vm.runInContext(cut(source('bank-add-page.js'), 'bkaItemRows') + ';this.rows=bkaItemRows;', rows);
assert.strictEqual(rows.rows([{ code: 'opening_not_books', level: 'confirm', why: 'It opens elsewhere. Say why before going on.' }], true)[0].words, 'It opens elsewhere.');

/* a firm acting for the shop is never offered Record: the api refuses it */
const firm = { bankOpeningSaved: () => null, bkbActing: () => true };
vm.createContext(firm);
vm.runInContext(cut(source('cap-bank-opening.js'), 'bankOpeningOffer') + ';this.offer=bankOpeningOffer;', firm);
assert.strictEqual(firm.offer(100, 0).offer, null);
console.log('ok bank-flow-gate-1228');
