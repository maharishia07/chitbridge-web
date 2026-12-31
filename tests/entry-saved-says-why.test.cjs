/* tests/entry-saved-says-why.test.cjs — ACC-628 (30 Dec 2026): a note on a reverse-charge bill asks no tax off the supplier, and the server says so in its answer (`note`). The Saved screen shows
 * that sentence; with no sentence it draws no empty line.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-entry.js'), 'utf8').replace(/\r\n/g, '\n');
const from = src.indexOf('\nfunction enPaintSaved('), fn = src.slice(from, src.indexOf('\n}\n', from) + 3);
const painted = (saved) => {
  const sb = { ENTRY_SHEET: { saved }, tx: (s) => s, esc: (s) => String(s).replace(/</g, '&lt;'), escJs: String };
  vm.createContext(sb);
  vm.runInContext(fn, sb);
  const body = {}, acts = {};
  sb.enPaintSaved(body, acts);
  return body.innerHTML;
};
const said = 'The supplier charged no tax on this bill. The tax you owe on it falls by ₹360.00.';
assert.ok(painted({ entry_no: 'MJ/1', note: said }).includes('data-testid="en-saved-note">' + said + '</div>'), 'the sentence is on the Saved screen');
assert.ok(!painted({ entry_no: 'MJ/1', note: null }).includes('en-saved-note'), 'no sentence, no line');
console.log('entry-saved-says-why: ok');
