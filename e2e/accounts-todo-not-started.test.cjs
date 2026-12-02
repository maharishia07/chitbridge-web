'use strict';
// @type: unit
/**
 * accounts-todo-not-started.test.cjs - W-33: a shop whose books are not switched on never reads "Books up to date".
 *
 * OWNS      the proof that todoNoneHtml (public/app/accounts-start.js) says "Not started yet · switch on" (with the Switch on button) when the Ledger is off,
 *           and "Books up to date" only when it is on; and that accounts.html's To do paints through it, passing the page's ON and the avatar's switch.
 * SCREEN    Accounts · To do (empty list); the walk is e2e/todo-home.cjs (item 3, books on).
 * CALLED BY ci.yml (the unit checks): node e2e/accounts-todo-not-started.test.cjs
 * CARD      14-accounting/books-ledger
 */
const fs = require('fs'),
  path = require('path'),
  vm = require('vm'),
  assert = require('assert');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8').split('\r\n').join('\n');
const box = { esc: (x) => String(x), tx: (x) => x, window: {} };
vm.createContext(box);
vm.runInContext(read('app/accounts-start.js') + '\nthis.todoNoneHtml = todoNoneHtml;', box);
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const off = box.todoNoneHtml(false);
assert.ok(/data-testid="todo-not-started"/.test(off) && /Not started yet · switch on/.test(off) && /todo-switch-on/.test(off));
assert.ok(!/up to date/i.test(off), 'books that are off are never up to date');
ok('books off: "Not started yet · switch on" and the Switch on button, never "up to date"');

const on = box.todoNoneHtml(true);
assert.ok(/data-testid="todo-none"/.test(on) && /Books up to date/.test(on) && !/not-started/.test(on));
ok('books on: "Books up to date"');

const page = read('accounts.html');
assert.ok(/todoNoneHtml\(ON && \(CBBooksActing\.current\(\) \|\| knownLedgerOn\(\) !== false\)\)/.test(page), 'the To do paints through todoNoneHtml with the page switch and the avatar switch');
assert.ok(!/✓ ' \+ esc\(tx\('Books up to date'\)\)/.test(page), 'accounts.html holds no second "up to date" line');
ok('the To do paints through the one line');
console.log(ran + ' checks passed');
