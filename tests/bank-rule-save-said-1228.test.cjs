'use strict';
// @type: unit
/**
 * bank-rule-save-said-1228.test.cjs - a refused Save of a rule is said where the person is (28 Dec 2026; the redrawn form of 29 Dec: the one open-window line, and under a dropdown's own row).
 * OWNS      bkwSay: with a window open the words stand in its line (role alert) above its buttons, the box they are about takes the cursor, a change of that box clears them; a dropdown's refusal stands
 *           under its row and its button takes the cursor; with no window they go to the page's message.
 * CALLED BY node tests/bank-rule-save-said-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const src = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const piece = (source, name) => { const at = source.indexOf('\nfunction ' + name + '('); assert.ok(at >= 0, name); return source.slice(at, source.indexOf('\n}\n', at) + 3); };
const rules = src('cap-bank-written-rules.js'), chrome = src('accounts-page-chrome.js');

const element = () => ({ attributes: {}, focused: 0, textContent: '', className: '', changed: null, setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; },
  focus() { this.focused += 1; }, addEventListener(name, fn) { if (name === 'change') this.changed = fn; } });
const said = [], box = element(), press = element(), under = [], made = [];
const foot = { before: (node) => made.push(node) };
const sheet = { querySelector: (selector) => (selector === '.mfoot' ? foot : made[0] || null) };
const row = { after: (node) => under.push(node) };
const dropdown = { querySelector: () => press, closest: () => row };
let windows = [sheet];
const page = { BKW_MENU: { bkw_tax: {} }, toast: (words) => said.push(words),
  document: { querySelectorAll: (selector) => (selector.startsWith('dialog') ? windows : []), createElement: element, getElementById: (id) => ({ bkw_limit: box, dd_bkw_tax: dropdown }[id] || null) } };
vm.createContext(page);
vm.runInContext([piece(chrome, 'saySheet'), piece(chrome, 'sayLineIn'), piece(chrome, 'sayPointAt'), piece(rules, 'bkwSay'), piece(rules, 'bkwSayAt')].join('') + '\nthis.say = bkwSay;', page);

page.say('Say the most one payment may be.', 'bkw_limit');
const line = made[0];
assert.deepStrictEqual([line.textContent, line.attributes.role, line.attributes['data-testid']], ['Say the most one payment may be.', 'alert', 'open-say'], 'the line is in the window, above its buttons');
assert.deepStrictEqual([box.focused, box.attributes['aria-invalid'], said.length], [1, 'true', 0]);
box.changed();
assert.deepStrictEqual([line.textContent, box.attributes['aria-invalid']], ['', undefined]);
console.log('ok  the refusal stands in the window, at its box, until the box is changed');

page.say('Say the tax kind the rule posts with.', 'bkw_tax');
assert.deepStrictEqual([under[0].textContent, under[0].attributes.role, press.attributes['aria-invalid'], press.focused], ['Say the tax kind the rule posts with.', 'alert', 'true', 1]);
console.log('ok  a dropdown\'s refusal stands under its row, its button marked');

windows = [];
page.say('The rule was not kept.');
assert.deepStrictEqual(said, ['The rule was not kept.']);
console.log('ok  with no window it is said on the page');
