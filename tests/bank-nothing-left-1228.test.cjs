'use strict';
// @type: unit
/**
 * bank-nothing-left-1228.test.cjs - a statement with every line in the books does not ask for answers (28 Dec 2026: three posted lines said "answer the lines that need you first").
 * OWNS      the greyed button's sentence: lines still to answer keep the old sentence; nothing left says that nothing is left.
 * CALLED BY node tests/bank-nothing-left-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-opening.js'), 'utf8').replace(/\r\n/g, '\n');
const start = source.indexOf('function bankAddReadyHtml');
let toAdd = 2;
const ctx = { bankAddBlocker: () => null, bkbReadyCount: () => 0, bankAnswerNextHtml: () => '', bankLineCounts: () => ({ toAdd }), bankStoreGreySign: () => '', bankPrimaryGreyed: (words) => words, tx: (text) => text };
vm.createContext(ctx);
vm.runInContext(source.slice(start, source.indexOf('\n}\n', start) + 2) + ';this.button = bankAddReadyHtml;', ctx);
assert.strictEqual(ctx.button({}), 'No line is ready to add yet: answer the lines that need you first.');
toAdd = 0;
assert.strictEqual(ctx.button({}), 'Nothing is left to add from this statement.');
console.log('ok  nothing left is said as nothing left');
