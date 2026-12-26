'use strict';
// 27 Dec: a page chosen from the menu opens at its top (window and scrolled boxes); only "Back to <page>" returns to the old place.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

const pane = { scrollTop: 500 }, still = { scrollTop: 0 }, main = { scrollTop: 900 }; /* accounts.html: <main class="main scroll"> is the box that scrolls, .content sits inside it */
const moved = [], later = [];
const window = {
  history: { state: null, pushState() {}, replaceState() {}, go() {} },
  location: { hash: '#overview' },
  document: { addEventListener() {}, querySelector: () => null, querySelectorAll: (selector) => [].concat(/\.main(?![\w-])/.test(selector) ? [main] : [], /\.content/.test(selector) ? [pane, still] : []) },
  addEventListener() {}, scrollTo: (x, y) => moved.push([x, y]), setTimeout: (work) => later.push(work), txf: (words) => words
};
window.window = window;
vm.runInNewContext(read('way-back.js'), { window, Date });

window.CBBack.top();
assert.deepStrictEqual(moved, [[0, 0]], 'the window goes to its top at once');
assert.strictEqual(pane.scrollTop, 0, 'a box left scrolled by the page before goes to its top');
assert.strictEqual(main.scrollTop, 0, 'the scrolling box of the Accounts window goes to its top');
assert.ok(/<main class="main[ "]/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'accounts.html'), 'utf8')), 'the box reset above is the one the page has');
pane.scrollTop = 300; /* the page paints after the press */
later.splice(0).forEach((work) => work());
assert.strictEqual(pane.scrollTop, 0, 'and again once the page has painted');

assert.ok(/CBUnsaved\.leave\(\(\) => \{ show\(navButton\.dataset\.view\); if \(window\.CBBack\) CBBack\.top\(\); \}\);/.test(read('accounts-page-chrome.js')), 'the menu press of the Accounts window opens at the top');
console.log('menu-opens-at-top-1227: ok');
