'use strict';
// @type: unit
/**
 * bank-rule-save-said-1228.test.cjs - a refused Save of a rule is said inside the rule window (28 Dec 2026).
 * OWNS      bkwSay: the words stand in the window's own line (role alert), the box they are about takes the cursor, a change of that box clears them; with no window they go to the page's message.
 * CALLED BY node tests/bank-rule-save-said-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-written-rules.js'), 'utf8');
const piece = (name) => { const at = source.indexOf('\nfunction ' + name + '('); return source.slice(at, source.indexOf('\n}\n', at) + 3); };

const said = [], line = { textContent: '' };
let changed = null;
const box = { attributes: {}, focused: 0, setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; }, focus() { this.focused += 1; }, addEventListener: (name, fn) => { if (name === 'change') changed = fn; } };
const nodes = { bkw_say: line, bkw_tax: box };
const page = { document: { getElementById: (id) => nodes[id] || null }, toast: (words) => said.push(words) };
vm.createContext(page);
vm.runInContext(piece('bkwSay') + '\nthis.say = bkwSay;', page);

page.say('Say the tax kind the rule posts with.', 'bkw_tax');
assert.strictEqual(line.textContent, 'Say the tax kind the rule posts with.');
assert.deepStrictEqual([box.focused, box.attributes['aria-invalid'], said.length], [1, 'true', 0]);
changed();
assert.deepStrictEqual([line.textContent, box.attributes['aria-invalid']], ['', undefined]);
console.log('ok  the refusal stands in the window, at its box, until the box is changed');

delete nodes.bkw_say;
page.say('The rule was not kept.');
assert.deepStrictEqual(said, ['The rule was not kept.']);
console.log('ok  with no window it is said on the page');
assert.ok(/id="bkw_say" data-testid="bkw-say" role="alert"/.test(piece('bkwFootHtml')), 'the window has the line above its buttons');
console.log('ok  the line is in the window, above the buttons');
