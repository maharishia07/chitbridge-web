/* tests/circle-small-1210.test.cjs — two layout rules from the 10 Dec circle walk, held as source guards (no browser; the box/CI shots show the pixels).
 * ACC-511: the Accounts ledger tree is an absolutely placed overlay inside #bk_lt; #bk_lt sits in its own @container, and a container cannot be styled by its own container query, so
 *          position:relative must be in the BASE rule, else the tree is placed against the page and covers the menu and the header. GUARD: remove it and this is red.
 * HOME-CLIP: the open Home group card never cuts its last link: "All of …" is the card's first line (CSS order) and fitRow measures the lowest child, not only scrollHeight. GUARD: remove either and this is red.
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
ok('ACC-511: #bk_lt is position:relative in its base rule (not only inside its own @container query)', () => {
  assert.ok(/'#bk_lt\{container:lt\/inline-size;position:relative;/.test(read('public/app/cap-books.js')));
});
ok('HOME-CLIP: "All of …" is first in the card by CSS order', () => {
  assert.ok(/\.cbsh \.ix-panel \.ix-all\{order:-1\}/.test(read('index.html')));
});
ok('HOME-CLIP: fitRow measures the lowest child (clipped) and drops quiet lines before ever the All-of link', () => {
  const home = read('public/app/home2.js');
  assert.ok(home.includes('function clipped(panel)') && home.includes("['ix-soon', 'ix-fold']"));
  assert.ok(home.includes('while (visible.length > 1 && clipped(panel))') && home.includes('dropQuiet(panel);'));
});
console.log(n + ' passed');
