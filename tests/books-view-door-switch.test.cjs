'use strict';
/**
 * books-view-door-switch.test.cjs — the one switch of the drawn books pages, both ways. OWNS the check that window.CB_BOOKS_DRAWN alone decides what a books page paints.
 * Off: nothing is registered, the painter that stood there stays. On: the drawn painter opens, and "Older view" gives the old one back.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-view-door.js'), 'utf8');

function door(on, kept) {
  const old = () => Promise.resolve('old');
  const root = { BK: { views: { pl: old }, tab: 'pl' }, localStorage: { getItem: (key) => kept[key] || null, setItem() {} }, tx: (words) => words, cbQuiet() {}, cbStoreRead: (key, fallback) => kept[key] || fallback };
  if (on) root.CB_BOOKS_DRAWN = true;
  vm.runInNewContext(source, { window: root });
  return { root, old };
}

(async () => {
  const off = door(false, {});
  off.root.CBViewDoor.register('pl', () => 'drawn');
  off.root.CBViewDoor.register('ledgers', () => 'drawn');
  assert.strictEqual(off.root.BK.views.pl, off.old, 'switched off, the painter that stood there is left alone');
  assert.strictEqual(off.root.BK.views.ledgers, undefined, 'switched off, a page with no painter of its own gets none');

  const on = door(true, {});
  on.root.CBViewDoor.register('pl', () => 'drawn');
  assert.strictEqual(on.root.BK.views.pl({}), 'drawn', 'switched on, the drawn page opens');

  const older = door(true, { 'cb.books.older.pl': '1' });
  let asked = 0;
  older.root.BK.views.pl = () => { asked++; return Promise.resolve(); };
  older.root.CBViewDoor.register('pl', () => 'drawn');
  older.root.BK.tab = 'elsewhere';
  await older.root.BK.views.pl({ querySelector: () => null });
  assert.strictEqual(asked, 1, 'switched on with "Older view" chosen, the old painter is called');
  console.log('PASS the switch decides which books page opens, both ways');
})().catch((failure) => { console.error(failure); process.exit(1); });
