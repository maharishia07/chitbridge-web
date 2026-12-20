'use strict';
// @type: unit
/**
 * daybook-words-r712.test.cjs - R7-12 (cell AU-C3-S1): one count has one name, and a Day book entry's gist says Dr or Cr.
 *
 * OWNS      the proof that (1) the Needs attention strip and the Evidence chip name the "no source document" count with the SAME words (it read "no source" above and "No receipt" below);
 *           (2) the gist line under a Day book entry (bkDvGistWords, the page's and the CSV's one reader) says the side of each ledger: Cr for the credits first, Dr after.
 * CALLED BY ci.yml (the unit checks): node e2e/daybook-words-r712.test.cjs
 * FLOW      load cap-evidence.js and cap-attention.js, compare their words; lift the gist functions from cap-books.js with plain stand-ins -> assert
 * CARD      14-accounting/ACC-358-AUDIT-MARKERS-REQUIREMENT
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
globalThis.tx = (text) => text;
require('../public/app/cap-evidence.js');
const attention = require('../public/app/cap-attention.js').CBAttention;
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

assert.strictEqual(attention.words.nodoc.toLowerCase(), globalThis.CBEvidence.words.nodoc.toLowerCase(), 'the strip and the chip name the count alike');
assert.strictEqual(globalThis.CBEvidence.stateOf({}).word, globalThis.CBEvidence.words.nodoc, 'the chip state word and the exported word are one');
ok('"no source document" has one name on the strip and on the chip');

const books = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
const lift = (from, to) => { const a = books.indexOf(from), b = books.indexOf(to, a); assert(a >= 0 && b > a, from); return books.slice(a, b); };
const sandbox = { tx: (text) => text, esc: (text) => String(text), bkMoney: (minor) => 'Avm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'day-book-kind.js'), 'utf8') + lift('function bkDvGist(e)', 'function bkDvParty') + lift('/** R7-12', '/* the Details cell') + '\nthis.say = bkDvGistText;', sandbox);
const sale = { lines: [{ code: '4000', name: 'Sales', currency: 'AUD', cr_minor: 500 }, { code: '2201', name: 'GST', currency: 'AUD', cr_minor: 50 }, { code: '1100', name: 'Cash on hand', currency: 'AUD', dr_minor: 550 }] }; /* each api line names its own currency */
assert.strictEqual(sandbox.say(sale, 'AUD'), 'Sales A$5.00 Cr · GST A$0.50 Cr · Cash on hand A$5.50 Dr');
ok('the gist says Cr for the credits first and Dr after (the walk: Sales, GST, Cash on hand)');
assert.ok(/bkDvGistWords\(e, c, esc\)/.test(books) && /bkDvGistWords\(e, c, String\)/.test(books), 'the page and the CSV read the one function');
ok('page and CSV read ONE gist function');
console.log('\n  ' + ran + ' passed · ' + ran + ' checks');
 + (minor / 100).toFixed(2), packWord: () => 'GST', ui: { words: (english) => english, escape: (text) => text, style() {} }, CBLocale: { number: () => '1' } };
sandbox.window = sandbox;
sandbox.CBMoney = require('../public/engine/money.js');
vm.createContext(sandbox);
['ui-field.js', 'ui-money.js'].forEach((name) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8') + (name === 'ui-money.js' ? '\nthis.CBUiMoney = CBUiMoney;' : ''), sandbox));
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'day-book-kind.js'), 'utf8') + lift('function bkDvGist(e)', 'function bkDvParty') + lift('/** R7-12', '/* the Details cell') + '\nthis.say = bkDvGistText;', sandbox);
const sale = { lines: [{ code: '4000', name: 'Sales', cr_minor: 500 }, { code: '2201', name: 'GST', cr_minor: 50 }, { code: '1100', name: 'Cash on hand', dr_minor: 550 }] };
assert.strictEqual(sandbox.say(sale, 'AUD'), 'Sales A$5.00 Cr · GST A$0.50 Cr · Cash on hand A$5.50 Dr');
ok('the gist says Cr for the credits first and Dr after (the walk: Sales, GST, Cash on hand)');
assert.ok(/bkDvGistWords\(e, c, esc\)/.test(books) && /bkDvGistWords\(e, c, String\)/.test(books), 'the page and the CSV read the one function');
ok('page and CSV read ONE gist function');
console.log('\n  ' + ran + ' passed · ' + ran + ' checks');
