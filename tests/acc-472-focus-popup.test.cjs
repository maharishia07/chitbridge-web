'use strict';
/**
 * tests/acc-472-focus-popup.test.cjs: the Focus popup is ONE helper on the one exit (ACC-472; Athi 6 Dec 2026).
 * OWNS      source pins: focus-pop.js stacks popups, closes top first through CBSheetKeys.exit, keeps clear of a docked panel and keeps the title off the Close button;
 *           the Accounts page loads sheet-keys.js before focus-pop.js and marks Bank home, Ledgers, Trial balance and Day book.
 * CALLED BY CI (node --test tests/)
 * FLOW      read the files, assert the pins; each pin fails when the line it names is removed
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/popup
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const pop = read('public/app/focus-pop.js');
const books = read('public/app/cap-books-focus.js');
const page = read('public/app/accounts-start.js');

test('Escape goes through the one exit and closes the top popup only', () => {
  assert.match(pop, /CBSheetKeys\.exit\(/);
  assert.match(pop, /function close\(\)\s*\{\s*var top = stack\.pop\(\)/);
});
test('an item pressed inside a popup opens a new popup on top, offset', () => {
  assert.match(pop, /level \* 24/);
  assert.match(pop, /zIndex = 5000 \+ level/);
  assert.match(pop, /resolvers\[at\]\(el\)/);
});
test('popups stay left of a docked side panel and the title never meets the Close button', () => {
  assert.match(pop, /\[data-docked-panel\]/);
  assert.match(pop, /\.fp-head \.fp-t\{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis/);
});
test('the Focus and Close controls carry their register codes', () => {
  assert.match(pop, /data-cbsid', 'CMP069-B01'/);
  assert.match(pop, /data-cbsid="CMP069-B02"/);
});
test('the Accounts page marks the four screens and loads sheet-keys before the helper', () => {
  for (const title of ['Bank home', 'Ledgers', 'Trial balance', 'Day book']) assert.ok(books.includes(title), title);
  assert.ok(page.indexOf('/app/sheet-keys.js') > 0 && page.indexOf('/app/sheet-keys.js') < page.indexOf('/app/focus-pop.js'));
  assert.ok(page.indexOf('/app/focus-pop.js') < page.indexOf('/app/cap-books-focus.js'));
});
test('Open all inside a popup opens on top, and app.html loads the half with the books capability', () => {
  assert.match(books, /bkOpenLedgerIn\\(/);
  assert.match(read('public/app.html'), /'books-ltree', 'books-focus'\]/);
});ok('the Accounts page loads the books half, which brings sheet-keys before the helper, and marks the four screens', () => {
  for (const title of ['Bank home', 'Ledgers', 'Trial balance', 'Day book']) assert.ok(books.includes(title), title);
  assert.ok(page.includes('/app/cap-books-focus.js'));
  assert.ok(books.includes("HELPERS = ['sheet-keys', 'focus-pop']"));
});

