/**
 * tests/nopr9-ledger-count.test.cjs — R5#17 (recheck R6, 29 Nov): the Ledgers switch said "With activity · 14" over 16 listed ledgers. ONE count: bkLtCounts asks the rule the tree itself asks
 * (bkLtActive) and counts the control accounts the tree always lists. Hand figures: 2 control ledgers + 14 moved + 2 quiet; "With activity" lists 2 + 14 = 16, "All ledgers" 18.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const text = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-books-tree.js'), 'utf8');
const lift = (name) => { const at = text.indexOf('function ' + name + '('); assert.ok(at >= 0, name); let depth = 0, i = text.indexOf('{', at); const from = at; for (; i < text.length; i++) { if (text[i] === '{') depth++; if (text[i] === '}' && --depth === 0) break; } return text.slice(from, i + 1); };
const accts = [], act = {};
for (let n = 0; n < 16; n++) { accts.push({ code: 4000 + n }); if (n < 14) act[String(4000 + n)] = true; }
const ctx = { BK: { lt: { all: false, bal: { act }, sel: null, model: [{ ctrl: [{ code: 1100 }, { code: 2100 }], groups: [{ accts }] }] } } };
vm.createContext(ctx);
vm.runInContext(['bkLtShown', 'bkLtActive', 'bkLtCounts'].map(lift).join('\n'), ctx);
const c = vm.runInContext('bkLtCounts()', ctx);
assert.deepStrictEqual([c.active, c.total], [16, 18], 'with activity = 14 moved + 2 control; all = 18');
const listed = accts.filter((a) => vm.runInContext('bkLtShown(' + a.code + ')', ctx)).length + 2;
assert.strictEqual(c.active, listed, 'the count is the number of ledgers the tree lists');
ctx.BK.lt.sel = { code: '4015' }; /* the open ledger always shows, and counts */
assert.strictEqual(vm.runInContext('bkLtCounts()', ctx).active, 17);
console.log('nopr9-ledger-count: ok');
