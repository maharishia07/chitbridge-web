'use strict';
/**
 * shop-profile-autosave-1227.test.cjs: on the legacy page (app.html), Profile › Business opens and a changed field is queued to save.
 * The autosave moved to its own file (UX-270) and only settings.html loaded it, while cap-shop.js still named it: opening Business threw.
 * The files loaded here are the ones app.html's own lazy list (CAP_WITH) names for 'shop', so the case fails when the list loses one. No browser.
 * OWNER     cb-ux-locale
 */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8').replace(/\r\n/g, '\n');

const app = read('app.html');
const from = app.indexOf('const CAP_WITH = {');
const lazy = vm.runInNewContext(app.slice(from, app.indexOf('\n}', from) + 2) + '; CAP_WITH');
const parts = (name) => (lazy[name] || []).flatMap(parts).concat(name);

const listeners = {};
const node = { innerHTML: '', addEventListener: (kind, act) => { listeners[kind] = act; }, querySelector: () => null };
const box = {
  console, UI: {}, EP: {}, tx: (words) => words, esc: (words) => String(words), setTimeout: () => 1, clearTimeout: () => {},
  document: { getElementById: () => null, activeElement: null, addEventListener: () => {} },
  CBCopy: { sync: () => {} }
};
box.window = box;
vm.createContext(box);
for (const part of parts('shop')) vm.runInContext(read('app/cap-' + part + '.js'), box, { filename: 'cap-' + part + '.js' });
Object.assign(box, { shopCardHTML: () => '', shopCardSection: () => '', shopGreyForActor: () => {}, shopPrefillIdentity: () => {}, isActorSeat: () => false, loadVault: () => Promise.resolve() });
vm.runInContext('shopCardState', box).host = node;

box.shopPaint();
assert.strictEqual(typeof listeners.change, 'function', 'the card listens for a changed field');
const field = { id: vm.runInContext('SHOP_FIELDS[0][0]', box), value: 'Paperleaf', closest: () => null };
listeners.change({ target: field });
assert.strictEqual(vm.runInContext('shopAutosave.dirty.length', box), 1, 'the changed field is queued to save');
console.log('shop-profile-autosave-1227: ok');
