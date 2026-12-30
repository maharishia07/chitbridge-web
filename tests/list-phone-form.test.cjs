/* list-phone-form.test.cjs - the close phone form of the shared list (phone: 'lines' | 'pairs'): a list that asks gets its class, a list that does not keeps the cards.
 * The one mount line is lifted from public/app/list-ctl.js; the stylesheet is the one public/app/list-ctl-css.js writes.
 * CARD  29-qa-test-tooling-ux-locale-and-design-system/list-control */
'use strict';
// @type: logic
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const sheet = require('../public/app/list-ctl-css.js').CBListParts.css(700);

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'list-ctl.js'), 'utf8');
const mark = new Function('el', 'o', source.match(/el\.classList\.add\('cbl'\);[^\n]*/)[0]);

/** the classes a list's box gets from the options it mounts with */
function classes(options) {
  const given = [];
  mark({ classList: { add: (...names) => given.push(...names) } }, options);
  return given;
}
/** the declarations of the rule written for exactly this selector */
function rule(selector) {
  const at = sheet.indexOf(selector + '{');
  return at < 0 ? '' : sheet.slice(at + selector.length + 1, sheet.indexOf('}', at));
}

test('a list that asks for no phone form keeps the cards', () => {
  assert.deepStrictEqual(classes({}), ['cbl']);
});
test('lines and pairs: the box says which', () => {
  assert.deepStrictEqual(classes({ phone: 'lines' }), ['cbl', 'cbl-rows', 'cbl-rows-lines']);
  assert.deepStrictEqual(classes({ phone: 'pairs' }), ['cbl', 'cbl-rows', 'cbl-rows-pairs']);
});
test('a close form has no card frame', () => {
  assert.match(rule('.cbl.cbl-rows .cbl-row'), /margin:0;.*border-radius:0;background:none/);
});
test('lines: cells side by side; pairs: name left, value right', () => {
  assert.match(rule('.cbl.cbl-rows-lines .cbl-row'), /display:grid/);
  assert.match(rule('.cbl.cbl-rows-pairs .cbl-row .cbl-cell'), /justify-content:space-between/);
});
test('the word a cell says only without a column head is hidden in the table and shown in a close form', () => {
  assert.match(rule('.cbl .cbl-way'), /display:none/);
  assert.match(rule('.cbl.cbl-rows .cbl-way'), /display:inline/);
});
