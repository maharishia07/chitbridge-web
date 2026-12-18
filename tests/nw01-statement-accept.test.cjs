/* tests/nw01-statement-accept.test.cjs — NW-01 (night walk 3 Dec 2026, NIGHT-01 AU, Bank · Add statement): the box offered OFX and the api refused it.
 * The api now keeps exactly the kinds of ONE list (chitbridge-api lib/bank-statement-file.js KIND_MIME: csv json txt ofx qfx qif, pinned by its tests/nw01-statement-kinds.test.cjs).
 * This is the web half: the picker offers exactly those six extensions, and the label names no kind the api would refuse.
 * GUARD: offer a kind the api does not keep (or drop one it keeps) and this goes red.
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
const KEPT = ['csv', 'json', 'txt', 'ofx', 'qfx', 'qif']; /* the api's KIND_MIME keys */
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
ok('the Add statement picker offers exactly the kinds the api keeps', () => {
  const add = read('app/bank-add-page.js'); /* the Add page (bank-redesign-1218) owns the picker now */
  const accept = /id="bka_file"[^>]*accept="([^"]+)"/.exec(add);
  assert.ok(accept, 'the picker has an accept list');
  const kinds = accept[1].split(',').filter((item) => item.startsWith('.')).map((item) => item.slice(1).toLowerCase());
  assert.deepStrictEqual(kinds.slice().sort(), KEPT.slice().sort());
});
ok('the label names only kinds the api keeps', () => {
  const words = /fileLabel: '([^']+)'/.exec(read('app/bank-words.js'))[1];
  const named = (/\(([^)]+)\)/.exec(words) || [, ''])[1].split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
  assert.ok(named.length && named.every((kind) => KEPT.includes(kind)), words);
});
console.log(n + ' passed');
