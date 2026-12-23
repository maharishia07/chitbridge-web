/**
 * e2e/cash-overdraft.test.cjs - drift 8b (28 Nov 2026): the Cash view says the overdraft that is counted inside its cash, from the server's one reader (api books-cashflow.overdraftOf).
 * R8-19: the sentence is drawn by fcPaintTop, so fcHead carries only the chips. Hand case (api tests/one-figure-cash-overdraft.test.cjs): cash 1,000.00, bank -200.00: Cash view 800.00 net, overdraft_words names the 200.00 and that the Balance Sheet lists it as a liability.
 * The page adds nothing and works out nothing: no overdraft_words (none overdrawn, or an older api) = no chip.
 * Run: node e2e/cash-overdraft.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-finance-cash.js'), 'utf8');
/** the source of one top-level function, found by name */
const fnSrc = (name) => { const at = src.indexOf('function ' + name + '('); if (at < 0) throw new Error('no function ' + name); let depth = 0; for (let i = src.indexOf('{', at); i < src.length; i++) { if (src[i] === '{') depth++; if (src[i] === '}' && --depth === 0) return src.slice(at, i + 1); } throw new Error('unbalanced ' + name); };
let pass = 0, fail = 0;
const ok = (name, cond, why) => { if (cond) { pass++; console.log('   ok   ' + name); } else { fail++; console.log('   FAIL ' + name + (why ? '\n          ' + why : '')); } };
const WORDS = 'Includes an overdrawn bank balance of ₹200, counted as cash here as the cash flow statement does; the Balance Sheet lists it as a liability.';
const ctx = { cashState: { state: 'ready', r: { asOf: '2026-11-16', words: 'You stay above zero.', series: [], overdraft_words: WORDS }, api: null }, tx: (x) => x, txf: (x) => x, bkToday: () => '2026-11-16', fcGstChips: () => [] };
vm.createContext(ctx);
ctx.esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;');
['fcHead', 'fcWordsHtml', 'fcMainWordsHtml', 'fcOverdraftHtml'].forEach((name) => vm.runInContext(fnSrc(name), ctx));
const chipsOf = () => ctx.fcHead().chips.map((chip) => chip.tid + ':' + chip.text);
const sayOf = () => (/data-testid="fc-overdraft"[^>]*>([^<]*)</.exec(ctx.fcWordsHtml()) || [])[1] || '';
ok('an overdrawn bank: the Cash view says so under its words (the server sentence, unchanged), as a sentence not a chip', sayOf() === WORDS && chipsOf().join('|') === '', sayOf());
ctx.cashState.r.overdraft_words = 'Your cash drawer is short by ₹12.00: more has gone out than was put in, so a cash-in entry may be missing.';
ok('a short cash drawer: the server words show as given (the page adds and works out nothing)', sayOf() === ctx.cashState.r.overdraft_words, sayOf());
ctx.cashState.r.overdraft_words = null;
ok('no overdraft (null): no sentence, no chip', sayOf() === '' && chipsOf().join('|') === '');
delete ctx.cashState.r.overdraft_words;
ok('an older api without the key: no sentence, no error', sayOf() === '' && chipsOf().join('|') === '');
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
