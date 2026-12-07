'use strict';
// tests/focus-popup-frame.test.cjs: the Focus popup opens at 90% x 90%, moves, resizes and remembers (Athi 7 Dec 2026: "Focus popup 90%, movable, resizable").
// OWNS      drag bounds (never outside the window), resize minimum (the table stays readable), the 90% opening (94% wide on a phone), the restore per box, blocked storage, keyboard parity
// CALLED BY CI (every tests/*.test.cjs)
// FLOW      load focus-pop-frame.js in a bare vm with a stub window and storage; call clamp / opening / recall / remember / attach with fake elements
// MIN walk · MIN cream-and-dark-1366-390 · MIN aa-contrast · MIN could-not-read-words · MIN string-layer
// CARD      29-qa-test-tooling-ux-locale-and-design-system/popup
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public/app/focus-pop-frame.js'), 'utf8');
let count = 0;
const ok = (name, fn) => { fn(); count++; console.log('  ok   ' + name); };

/** the helper on a stub window; `store` is a plain object behind localStorage, or null for blocked storage */
function load(store) {
  const sandbox = { innerHeight: 800, document: { createElement: () => fakeElement() } };
  sandbox.localStorage = store === null
    ? { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }
    : { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox);
  return sandbox.CBFocusFrame;
}
function fakeElement() {
  const listeners = {};
  return {
    style: {}, children: [], attributes: {}, offsetLeft: 0, offsetTop: 0, offsetWidth: 0, offsetHeight: 0,
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener() {}, setAttribute(k, v) { this.attributes[k] = v; }, appendChild(child) { this.children.push(child); },
    fire(type, event) { (listeners[type] || []).forEach((fn) => fn(event)); }
  };
}
const room = { width: 1366, height: 768 };

ok('opens at 90% x 90%, centred; a phone keeps 94% wide (a gutter on each side)', () => {
  const frame = load({});
  const wide = frame.opening(room, 0);
  assert.deepStrictEqual([wide.width, wide.height], [Math.round(1366 * 0.9), Math.round(768 * 0.9)]);
  assert.strictEqual(wide.left, Math.round((1366 - wide.width) / 2));
  assert.strictEqual(frame.opening({ width: 390, height: 844 }, 0).width, Math.round(390 * 0.94));
  assert.strictEqual(frame.opening(room, 1).left - wide.left, 24);
});
ok('drag bounds: a rectangle dragged past any edge stops at the viewport', () => {
  const frame = load({});
  const rect = { left: 100, top: 50, width: 600, height: 400 };
  assert.deepStrictEqual(frame.clamp({ ...rect, left: -500, top: -500 }, room), { width: 600, height: 400, left: 0, top: 0 });
  assert.deepStrictEqual(frame.clamp({ ...rect, left: 5000, top: 5000 }, room), { width: 600, height: 400, left: 1366 - 600, top: 768 - 400 });
});
ok('resize minimum: never smaller than 320 x 220, never larger than the room', () => {
  const frame = load({});
  const small = frame.clamp({ left: 0, top: 0, width: 10, height: 10 }, room);
  assert.deepStrictEqual([small.width, small.height], [320, 220]);
  const big = frame.clamp({ left: 0, top: 0, width: 9999, height: 9999 }, room);
  assert.deepStrictEqual([big.width, big.height], [1366, 768]);
});
ok('restore: what a viewer left for a box comes back (per box), and is clamped to a smaller window', () => {
  const store = {};
  const frame = load(store);
  assert.strictEqual(frame.recall('Trial balance'), null);
  frame.remember('Trial balance', { left: 40, top: 30, width: 700, height: 500 });
  assert.deepStrictEqual(frame.recall('Trial balance'), { left: 40, top: 30, width: 700, height: 500 });
  assert.strictEqual(frame.recall('Day book'), null);
  assert.deepStrictEqual(frame.clamp(frame.recall('Trial balance'), { width: 500, height: 400 }), { left: 0, top: 0, width: 500, height: 400 });
});
ok('blocked or damaged storage changes nothing: recall is null, remember says false, no throw', () => {
  const blocked = load(null);
  assert.strictEqual(blocked.recall('x'), null);
  assert.strictEqual(blocked.remember('x', { left: 1, top: 1, width: 400, height: 300 }), false);
  const damaged = load({ 'cb_focus_frame:x': '{not json' });
  assert.strictEqual(damaged.recall('x'), null);
});
ok('keyboard parity: arrow keys on the header move the box, Shift moves further, the edge holds; the grip resizes and holds the minimum', () => {
  const store = {}, frame = load(store);
  const box = fakeElement(), head = fakeElement();
  Object.assign(box, { offsetLeft: 100, offsetTop: 100, offsetWidth: 600, offsetHeight: 400 });
  frame.attach(box, head, 'k', () => 1366);
  assert.strictEqual(head.tabIndex, 0);
  assert.strictEqual(head.attributes['data-cbsid'], 'CMP069-B04');
  const key = (target, k, shiftKey) => target.fire('keydown', { key: k, shiftKey: !!shiftKey, target, preventDefault() {}, stopPropagation() {} });
  key(head, 'ArrowRight');
  assert.strictEqual(box.style.left, '116px');
  key(head, 'ArrowDown', true);
  assert.strictEqual(box.style.top, '164px');
  box.offsetLeft = 0; box.offsetTop = 0;
  key(head, 'ArrowLeft');
  assert.strictEqual(box.style.left, '0px');
  const grip = box.children[0];
  assert.strictEqual(grip.attributes['data-cbsid'], 'CMP069-B03');
  box.offsetWidth = 330; box.offsetHeight = 230;
  key(grip, 'ArrowLeft', true);
  key(grip, 'ArrowUp', true);
  assert.deepStrictEqual([box.style.width, box.style.height], ['320px', '220px']);
  assert.ok(JSON.parse(store['cb_focus_frame:k']).width >= 320);
});
ok('focus-pop.js opens through the frame (90%, remembered per box) and the Close, Esc and click-outside ways out are still there', () => {
  const pop = fs.readFileSync(path.join(__dirname, '..', 'public/app/focus-pop.js'), 'utf8');
  assert.ok(pop.includes('frame.recall(title) || frame.opening(room, level)'));
  assert.ok(pop.includes('frame.attach('));
  assert.ok(pop.includes('wrap.querySelector(\'.fp-head button\').onclick = close'));
  assert.ok(pop.includes('event.target === wrap'));
});
console.log(count + ' passed');
