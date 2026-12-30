'use strict';
// @type: unit
/**
 * bank-say-in-window-1228.test.cjs - one helper says a refusal inside the open window (saySheet, accounts-page-chrome.js), 28 Dec 2026.
 * OWNS      with a window open the words stand above its buttons (role alert), the box takes the cursor and a change clears them; with no window they go to the page's message.
 * CALLED BY node tests/bank-say-in-window-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'accounts-page-chrome.js'), 'utf8');
const cut = (name) => { const at = source.indexOf('\nfunction ' + name + '('); return source.slice(at, source.indexOf('\n}\n', at) + 3); };
const piece = cut('saySheet') + cut('sayLineIn') + cut('sayPointAt'); /* saySheet and the two steps it was split into */

const said = [], placed = [];
let line = null, changed = null, open = [];
const box = { attributes: {}, focused: 0, setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; }, focus() { this.focused += 1; }, addEventListener: (name, fn) => { if (name === 'change') changed = fn; } };
const sheet = { querySelector: (what) => (what === '.mfoot' ? { before: (node) => { line = node; placed.push('above the buttons'); } } : line), appendChild: (node) => { line = node; } };
const page = {
  toast: (words) => said.push(words),
  document: { querySelectorAll: () => open, getElementById: () => box, createElement: () => ({ attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } }) }
};
vm.createContext(page);
vm.runInContext(piece + '\nthis.say = saySheet;', page);

open = [sheet];
page.say('Say the tax kind the rule posts with.', 'bkw_tax');
assert.deepStrictEqual([line.textContent, line.attributes.role, line.className, placed.length, box.focused, said.length], ['Say the tax kind the rule posts with.', 'alert', 'pe-bad', 1, 1, 0]);
changed();
assert.deepStrictEqual([line.textContent, box.attributes['aria-invalid']], ['', undefined]);
page.say('Again.');
assert.strictEqual(placed.length, 1, 'one line per window');
console.log('ok  inside the open window, above its buttons, until the box changes');

open = [];
page.say('The rule was not kept.');
assert.deepStrictEqual(said, ['The rule was not kept.']);
console.log('ok  with no window it is said on the page');
