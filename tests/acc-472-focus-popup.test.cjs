'use strict';
// tests/acc-472-focus-popup.test.cjs: the Focus popup is ONE helper on the one exit (ACC-472; the owner 6 Dec 2026).
// OWNS      source pins: focus-pop.js stacks popups, closes top first through CBSheetKeys.exit, keeps clear of a docked panel and the title off the Close button;
//           accounts-start.js loads the books half (which loads sheet-keys.js before focus-pop.js), app.html loads it too, and four screens are marked.
// CALLED BY CI (every tests/*.test.cjs)
// FLOW      read the files, assert the pins; each pin fails when the line it names is removed
// MIN walk · MIN cream-and-dark-1366-390 · MIN aa-contrast · MIN could-not-read-words · MIN string-layer
// CARD      29-qa-test-tooling-ux-locale-and-design-system/popup
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const pop = read('public/app/focus-pop.js');
const books = read('public/app/cap-books-focus.js');
const page = read('public/app/accounts-start.js');
let count = 0;
const ok = (name, fn) => { fn(); count++; console.log('  ok   ' + name); };

ok('Escape goes through the one exit and closes the top popup only', () => {
  assert.ok(pop.includes('CBSheetKeys.exit('));
  assert.ok(/function close\(\) \{\s*var top = stack\.pop\(\)/.test(pop));
});
ok('W6-20: the statements of Journey B open large too (P&L, Balance sheet, How we are doing, Receivables, Payables, Dues)', () => {
  for (const title of ['Profit and loss', 'Balance sheet', 'How we are doing', 'Receivables', 'Payables', 'Dues']) assert.ok(books.includes("'" + title + "'"), title);
});
ok('UX-250: the Close button is found by its code, never as the first button of the head (the 50% minimiser sits before it and must not become "x Close")', () => {
  assert.ok(pop.includes("var closeButton = wrap.querySelector('.fp-head [data-cbsid=\"CMP069-B02\"]')"));
  assert.ok(pop.includes('closeButton.onclick = close;'));
  assert.ok(!/querySelector\('\.fp-head button'\)/.test(pop), 'no bare first-button lookup left in the popup');
});
ok('an item pressed inside a popup opens a new popup on top, offset', () => {
  assert.ok(read('public/app/focus-pop-frame.js').includes('level * NEST_STEP'));
  assert.ok(pop.includes('zIndex = 5000 + level'));
  assert.ok(pop.includes('resolvers[at](el)'));
});
ok('popups stay left of a docked side panel and the title never meets the Close button', () => {
  assert.ok(pop.includes('[data-docked-panel]'));
  assert.ok(pop.includes('.fp-head .fp-t{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis'));
});
ok('the controls and the popup carry their register codes', () => {
  assert.ok(pop.includes("'data-cbsid', 'CMP069-B01'"));
  assert.ok(pop.includes('data-cbsid="CMP069-B02"'));
  assert.ok(pop.includes('data-pop="POP221"'));
});
ok('the Accounts page loads the books half, which brings sheet-keys before the helper, and marks the four screens', () => {
  for (const title of ['Bank home', 'Ledgers', 'Trial balance', 'Day book']) assert.ok(books.includes(title), title);
  assert.ok(page.includes('/app/cap-books-focus.js'));
  assert.ok(books.includes("['sheet-keys', 'CBSheetKeys'], ['focus-pop-frame', 'CBFocusFrame'], ['focus-pop', 'CBFocusPop']"));
});
ok('Open all inside a popup opens on top; app.html loads the half with the books capability', () => {
  assert.ok(books.includes("bkOpenLedgerIn\\('"), 'the popup reads an Open all button back through its bkOpenLedgerIn(...) handler (written as a regex in the source)');
  assert.ok(read('public/app.html').includes("'books-ltree', 'books-focus']"));
});
ok('the screens the walk opens use theme tokens (cream and dark, 1366 and 390 wide) so AA contrast follows the theme', () => {
  assert.ok(pop.includes('var(--card') && pop.includes('var(--ink') && pop.includes('var(--line'));
  assert.ok(pop.includes('max-width:calc(100vw - 16px)'));
});
ok('a locale string layer: every word goes through tx; an item that could not be read is logged in words, not thrown', () => {
  assert.ok(pop.includes('root.tx ? root.tx(text)'));
  assert.ok(pop.includes("cbQuiet('focus-pop:item'"));
});
console.log(count + ' passed');
