'use strict';
/* the Focus arrow (public/app/focus-pop.js): on a page with a title row it stands on that row, whatever the height of the box under it (the owner, 26 Dec: "the slanding line is not withing the boundary it is couple of pixel down") */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const page = { document: { addEventListener() {} } };
page.window = page;
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'focus-pop.js'), 'utf8'), page);
const slot = page.CBFocusPop.titleSlot, row = { top: 59, bottom: 90, left: 0, width: 1138, height: 31 };
const under = { top: 96.6, right: 1122 };
const at = slot(under, row, null, 32, 1138);
assert.strictEqual(at.top, 58.5, 'centred on the title row');
assert(at.top >= row.top - 1 && at.top + 32 <= row.bottom + 1, 'inside the row, not over the line under it');
assert.strictEqual(at.left, 1082);
assert.strictEqual(slot(under, row, { left: 990, width: 120 }, 32, 1138).left, 950, 'left of the page\'s own button');
assert.strictEqual(slot({ top: 400, right: 1122 }, row, null, 32, 1138), null, 'a box far down keeps its own corner');
assert.strictEqual(slot({ top: 20, right: 1122 }, row, null, 32, 1138), null, 'a box scrolled above the row keeps its own corner');
assert.strictEqual(slot({ top: 96, right: 340 }, row, null, 32, 1138), null, 'a box on the left of two keeps its own corner');
assert.strictEqual(slot(under, null, null, 32, 1138), null, 'a page without a title row is as before');
console.log('focus-arrow-title-row-1226: ok');
