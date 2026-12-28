/**
 * tests/fable-1130-8-one-reference-point.test.cjs — FABLE-1130-8 (P2): "Changed since my last check" named three reference points (the button: my last check; the practice tile: I checked;
 * the line: your access began). ONE name now: "my last check"; with no check made yet the line and the practice link say "not checked yet". Fails if any old phrase returns.
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
for (const f of ['books-grant-marks.js', 'books-practice-band.js', 'books-practice-cells.js', 'books-practice-early.js', 'books-practice.js']) {
  /* LW25-12 (25 Dec): one sentence may say from when the count runs, and only for a client never marked: there is no last check to name */
  const code = rd(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(entry|entries) posted since your access began\./g, '');
  assert.ok(!/since I checked|access began|Changes since/.test(code), f + ' still names a second reference point');
}
assert.ok(/Clients changed since my last check/.test(rd('books-practice-band.js')), 'the tile says my last check');
assert.ok(/not checked yet/.test(rd('books-practice-cells.js')) && /since my last check/.test(rd('books-practice-cells.js')), 'the practice link says my last check / not checked yet');
assert.ok(/You have not marked this client as checked yet/.test(rd('books-grant-marks.js')) && /changedSinceWords/.test(rd('books-grant-marks.js')), 'the Day book line and button');
console.log('fable-1130-8-one-reference-point: ok');
