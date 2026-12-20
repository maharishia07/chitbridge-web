/**
 * e2e/cash-overdraft.test.cjs - drift 8b (28 Nov 2026): the Cash view says the overdraft that is counted inside its cash, from the server's one reader (api books-cashflow.overdraftOf).
 * R8-19: the sentence is drawn by fcPaintTop, so fcHead carries only the chips. Hand case (api tests/one-figure-cash-overdraft.test.cjs): cash 1,000.00, bank -200.00: Cash view 800.00 net, overdraft_words names the 200.00 and that the Balance Sheet lists it as a liability.
 * The page adds nothing and works out nothing: no overdraft_words (none overdrawn, or an older api) = no chip.
 * Run: node e2e/cash-overdraft.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-finance-cash.js'), 'utf8');
const start = src.indexOf('function fcHead(');
if (start < 0) throw new Error('no function fcHead');
let depth = 0, end = start;
for (let i = src.indexOf('{', start); i < src.length; i++) { if (src[i] === '{') depth++; if (src[i] === '}' && --depth === 0) { end = i + 1; break; } }
let pass = 0, fail = 0;
const ok = (name, cond, why) => { if (cond) { pass++; console.log('   ok   ' + name); } else { fail++; console.log('   FAIL ' + name + (why ? '\n          ' + why : '')); } };
const WORDS = 'Includes a bank overdraft of ₹200, counted as cash here as the cash flow statement does; the Balance Sheet lists it as a liability.';
const ctx = { cashState: { state: 'ready', r: { asOf: '2026-11-16', words: 'You stay above zero.', series: [], overdraft_words: WORDS }, api: null }, tx: (x) => x, txf: (x) => x, bkToday: () => '2026-11-16', fcGstChips: () => [] };
vm.createContext(ctx);
vm.runInContext(src.slice(start, end), ctx);
const chipsOf = () => ctx.fcHead().chips.map((chip) => chip.tid + ':' + chip.text);
ok('an overdrawn bank: the Cash view says so beside its words (the server sentence, unchanged)', chipsOf().join('|') === 'fc-overdraft:' + WORDS, chipsOf().join('|'));
ctx.cashState.r.overdraft_words = null;
ok('no overdraft (null): no chip', chipsOf().join('|') === '');
delete ctx.cashState.r.overdraft_words;
ok('an older api without the key: no chip, no error', chipsOf().join('|') === '');
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
