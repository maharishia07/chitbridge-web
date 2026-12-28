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
/* what is left is exactly the opening's own difference and no line is open: the sentence says what is missing and who records it; else nothing, and the usual sentence stands */
const missing = {
  bankStatedOpening: () => ({ minor: 1000000 }), bankBooksOpening: () => 0, bankLineCounts: () => ({ toAdd: 0, waiting: 0 }), brApart: (a, b) => Math.abs(a - b),
  bankStoreOpenLines: () => 0, bankStoreLinesUnread: () => false, bankOpeningSaved: () => null, booksStartOf: () => '2026-11-01', peOwner: () => false,
  BANK_PAGE: { parsed: { from: '2026-11-01' } }, bkbFig: (minor) => 'A$' + (minor / 100).toFixed(2), txf: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k])
};
vm.createContext(missing);
vm.runInContext(cut(source('cap-bank-opening-missing.js'), 'bankOpeningMissingWords') + ';this.said=bankOpeningMissingWords;', missing);
assert.strictEqual(missing.said(1000000), 'The books have no opening balance for this account. The owner records A$10000.00 under Opening balances; then this month can be signed off.');
assert.strictEqual(missing.said(999999), '', 'not exactly the opening: not guessed');
missing.peOwner = () => true;
assert.ok(/\. Record A\$10000\.00 under Opening balances/.test(missing.said(-1000000)));
missing.bankOpeningSaved = () => ({ figure: 'A$1.00' }); missing.bankBooksOpening = () => 100;
assert.ok(/opens at A\$10000\.00; your books show A\$1\.00/.test(missing.said(999900)));
missing.bankStoreOpenLines = () => 1;
assert.strictEqual(missing.said(999900), '', 'a line is open: the usual sentence');
console.log('ok bank-flow-gate-1228');
