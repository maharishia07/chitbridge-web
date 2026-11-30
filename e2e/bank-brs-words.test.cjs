'use strict';
// @type: unit
/**
 * bank-brs-words.test.cjs - R7-11 (cells AU-C7-S1, AU-C7-S4): the reconciliation names its two timing items by what they are, not "cheques".
 *
 * OWNS      the proof that the BRS rows, the lists under them and the CSV say "Payments / Receipts in your books, not yet on the statement" (an EFT or a card takings is not a cheque),
 *           from ONE set of words in public/app/cap-bank.js (bkbBrsWord), and that every row label of the engine (public/engine/bank-brs.js) that names cheques has a word here, so an engine
 *           rename can never put "cheques" back on the screen unnoticed.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-brs-words.test.cjs
 * FLOW      lift the words from cap-bank.js, read the engine's labels from its file -> map each -> assert
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const bank = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank.js'), 'utf8');
const brs = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-brs.js'), 'utf8'); // the BRS csv/print/list moved here verbatim (offset1)
const engine = fs.readFileSync(path.join(__dirname, '..', 'public', 'engine', 'bank-brs.js'), 'utf8');
const lift = (from, to) => { const a = bank.indexOf(from), b = bank.indexOf(to, a); assert(a >= 0 && b > a, from); return bank.slice(a, b); };
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(lift('const BKB_ISSUED', 'const BKB_BRS_ITEMS') + '\nthis.words = { BKB_ISSUED, BKB_DEPOSITED, bkbBrsWord };', sandbox);
const { BKB_ISSUED, BKB_DEPOSITED, bkbBrsWord } = sandbox.words;
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

assert.strictEqual(bkbBrsWord('Add: cheques issued but not presented'), 'Add: ' + BKB_ISSUED);
assert.strictEqual(bkbBrsWord('Less: cheques deposited but not credited'), 'Less: ' + BKB_DEPOSITED);
assert.strictEqual(bkbBrsWord('Balance as per books'), 'Balance as per books', 'a label with no word of its own is shown as the engine says it');
ok('the two timing rows are named by what they are; other rows are untouched');

const labels = [...engine.matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
assert.ok(labels.length >= 8, 'the engine rows were read');
labels.filter((label) => /cheque/i.test(label)).forEach((label) => assert.ok(!/cheque/i.test(bkbBrsWord(label)), 'the engine row "' + label + '" has a word here that is not cheque-only'));
assert.ok(!/cheque/i.test(BKB_ISSUED + BKB_DEPOSITED));
ok('every engine row that names cheques is re-worded; the lists use the same words');

const painters = bank.slice(bank.indexOf('function bkbBrsRows'), bank.indexOf('function bkbBrsRows') + 600) + bank.slice(bank.indexOf('function bankBrsPaint'), bank.indexOf('function bankBrsPaint') + 1800);
assert.ok(/bkbBrsWord\(line\.label\)/.test(painters) && /bkbBrsList\(BKB_ISSUED/.test(painters) && /bkbBrsList\(BKB_DEPOSITED/.test(painters), 'the rows and the lists read the one set of words');
assert.ok(/tx\(bkbBrsWord\(x\.label\)\)/.test(bank + brs), 'the CSV reads the one set of words');
ok('rows, lists and CSV read the one set of words');
console.log('\n  ' + ran + ' passed · ' + ran + ' checks');
