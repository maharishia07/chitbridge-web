'use strict';
// tests/ux-233-focus-popup-exit.test.cjs: UX-233, the Focus popup ends on ONE Escape and gives the focus back (walk 7 Dec 2026).
// OWNS      (b) behaviour: with a bank box open under it, one Escape closes the popup and only the popup (CBSheetKeys.exit, spec.over);
//           (a) pins: close() puts the box back and re-places its Focus button BEFORE the focus moves, and the exit hands back the opener.
// CALLED BY CI (every tests/*.test.cjs)
// FLOW      load sheet-keys.js in a bare vm with a stub page, register two exits, press Escape; read focus-pop.js for the focus pins
// MIN walk · MIN cream-and-dark-1366-390 · MIN aa-contrast · MIN could-not-read-words · MIN string-layer
// CARD      29-qa-test-tooling-ux-locale-and-design-system/popup
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
let count = 0;
const ok = (name, fn) => { fn(); count++; console.log('  ok   ' + name); };

/** sheet-keys.js on a stub page that keeps its keydown listeners */
function page() {
  const listeners = [];
  const doc = { addEventListener: (type, fn) => type === 'keydown' && listeners.push(fn), removeEventListener() {}, getElementById: () => null };
  const sandbox = { document: doc, setTimeout: (fn) => fn(), window: null };
  sandbox.window = sandbox;
  vm.runInNewContext(read('public/app/sheet-keys.js'), sandbox);
  const press = () => { const event = { key: 'Escape', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; listeners.forEach((fn) => fn(event)); };
  return { keys: sandbox.CBSheetKeys, press };
}

ok('UX-233 (b): the popup and a bank box under it are both open; ONE Escape closes the popup only, the next the box', () => {
  const { keys, press } = page();
  const closed = [];
  let popup = true, box = true;
  keys.exit(null, { over: true, open: () => popup, close: () => { popup = false; closed.push('popup'); }, opener: () => null });
  keys.exit(null, { open: () => box, close: () => { box = false; closed.push('box'); }, opener: () => null }); /* registered LATER, as the bank page does */
  press();
  assert.deepStrictEqual(closed, ['popup']);
  press();
  assert.deepStrictEqual(closed, ['popup', 'box']);
});
ok('without the over flag the later box still answers first (the old order is untouched)', () => {
  const { keys, press } = page();
  const closed = [];
  keys.exit(null, { open: () => true, close: () => closed.push('first'), opener: () => null });
  keys.exit(null, { open: () => true, close: () => closed.push('second'), opener: () => null });
  press();
  assert.deepStrictEqual(closed, ['second']);
});
const pop = read('public/app/focus-pop.js');
ok('UX-233 (a): closing re-places the Focus button before the focus moves, and the exit hands the opener back', () => {
  const closeBody = pop.slice(pop.indexOf('function close()'), pop.indexOf('/** open a marked box large'));
  assert.ok(closeBody.indexOf('place();') > 0 && closeBody.indexOf('place();') < closeBody.indexOf('opener.focus()'));
  assert.ok(pop.includes('opener: function () { return lastOpener; }'));
  assert.ok(pop.includes('over: true'));
});
console.log(count + ' passed');
