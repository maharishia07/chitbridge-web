'use strict';
/* The owner 10 Dec 2026 (ACC-512, the books switch-on dialog): a day TYPED in the shared date box ("1 July 2026" or 2026-07-01) was not the value the form sent (books started today).
   The ONE date field (app/ui-date-face.js) now reads the typed text whenever its .value is read, even before any input event, and a day assigned in words is read like a typed one.
   The books-start box carries the calendar limits (start of this financial year .. today) when the page knows them.
   Run: node tests/date-typed-day.test.cjs */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const faceSrc = fs.readFileSync(__dirname + '/../public/app/ui-date-face.js', 'utf8');

/* a small stand-in for an input element: the native value lives on the prototype, as in a browser */
class FakeInput {
  constructor() { this.attrs = {}; this.style = {}; this.listeners = []; this.native = ''; this.ownerDocument = { createElement: () => new FakeInput() }; }
  getAttribute(name) { return name in this.attrs ? this.attrs[name] : null; }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  hasAttribute(name) { return name in this.attrs; }
  addEventListener(name, fn) { this.listeners.push([name, fn]); }
  insertAdjacentElement() {}
}
Object.defineProperty(FakeInput.prototype, 'value', { configurable: true, get() { return this.native; }, set(next) { this.native = String(next); } });

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const context = { HTMLInputElement: FakeInput, Event: class {}, tx: (text) => text, CBUiField: { dateWords: (iso) => iso.slice(8) + ' ' + MONTHS[+iso.slice(5, 7) - 1] + ' ' + iso.slice(0, 4) }, CBShopTime: { date: () => '03/12/2026', month: (index) => MONTHS[index] } };
vm.createContext(context);
vm.runInContext(faceSrc, context);
const face = context.CBUiField;
const nativeSet = (box, text) => Object.getOwnPropertyDescriptor(FakeInput.prototype, 'value').set.call(box, text);

const box = new FakeInput();
box.attrs.type = 'date';
face.dateFace(box);
assert.strictEqual(box.value, '', 'a new box holds no day');

nativeSet(box, '1 July 2026'); /* typed, no input event seen */
assert.strictEqual(box.value, '2026-07-01', 'a day typed in words is the value the form sends');
nativeSet(box, '2026-07-01');
assert.strictEqual(box.value, '2026-07-01', 'a day typed as ISO is the value');
nativeSet(box, '31/12/2026');
assert.strictEqual(box.value, '2026-12-31', 'a day typed in the shop numeric order (day first here) is read');
nativeSet(box, '30 Febtober 2026');
assert.notStrictEqual(box.value, '2026-02-30', 'text that is no real day is never turned into one');

box.value = '2 Aug 2026'; /* assigned in words, as a script or a test driver does */
assert.strictEqual(box.value, '2026-08-02', 'a day assigned in words is read like a typed one');
box.value = '2026-09-03';
assert.strictEqual(box.value, '2026-09-03', 'an ISO day assigned stays an ISO day');
assert.strictEqual(box.valueAsDate.toISOString().slice(0, 10), '2026-09-03', 'valueAsDate follows the same day');
nativeSet(box, '');
assert.strictEqual(box.value, '', 'an emptied box holds no day (empty = start today)');

const start = fs.readFileSync(__dirname + '/../public/app/books-start.js', 'utf8');
const limits = start.slice(start.indexOf('function startLimits'), start.indexOf('function startFieldHTML'));
assert(/min: bkFyFrom\(\), max: bkToday\(\)/.test(limits), 'the box carries the start of this financial year and today as its calendar limits');
assert(/ui\.field\(Object\.assign\(\{ mount: 'ACC002-U04', kind: 'date', id: BOX_ID, label: 'Books start on'/.test(limits) && (start.match(/startBoxHTML\(\)/g) || []).length >= 2, 'both dialogs draw the one startBoxHTML');
console.log('  ok  a typed day is the value the form sends; the books-start box has its calendar limits');
