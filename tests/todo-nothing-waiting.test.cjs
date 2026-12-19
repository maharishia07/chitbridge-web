'use strict';
/* To do reads the api's ONE nothing_waiting (the owner 10 Dec 2026: no duplicate calculation): the "Books up to date" line is asked of GET /api/books/daybook?waiting=1,
   and says "Needs you" with a way to the Day book when the api says false; true or a failed read leaves the line as it was.
   Run: node tests/todo-nothing-waiting.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../public/app/accounts-start.js', 'utf8').replace(/\r\n/g, '\n');
const fn = (name) => { const i = src.indexOf('\nfunction ' + name + '('); const j = src.indexOf('\n}\n', i + 1); return src.slice(i + 1, j + 3); };
const line = { innerHTML: '' };
const calls = [], quiet = [];
let reply = { nothing_waiting: false }, fail = false, scheduled = [];
const box = {
  esc: (x) => String(x), tx: (x) => x, setTimeout: (f) => scheduled.push(f),
  document: { querySelector: (sel) => (sel === '[data-testid="todo-none"]' ? line : null) },
  api: (name, o) => { calls.push([name, o]); return fail ? Promise.reject(new Error('down')) : Promise.resolve(reply); },
  cbQuiet: (w) => quiet.push(w)
};
vm.createContext(box);
vm.runInContext(fn('todoCheckWaiting') + fn('todoNoneHtml'), box);
(async () => {
  assert(/Books up to date/.test(box.todoNoneHtml(true)) && scheduled.length === 1, 'the up-to-date line is drawn, and the check is scheduled once');
  assert(!/Books up to date/.test(box.todoNoneHtml(false)) && scheduled.length === 1, 'books not switched on: no check, no up-to-date line');
  scheduled[0]();
  await new Promise((r) => setTimeout(r, 5));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(calls[0])), ['booksDaybook', { query: { limit: 1, waiting: 1 } }], 'the one read is the Day book with waiting=1');
  assert(/Needs you/.test(line.innerHTML) && /#daybook/.test(line.innerHTML), 'nothing_waiting false: the line says Needs you and opens the Day book');
  line.innerHTML = 'kept'; reply = { nothing_waiting: true }; box.todoCheckWaiting(); await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual(line.innerHTML, 'kept', 'nothing_waiting true: the line stays');
  reply = {}; box.todoCheckWaiting(); await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual(line.innerHTML, 'kept', 'the key absent (an older api): the line stays, nothing is made up');
  fail = true; box.todoCheckWaiting(); await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual(line.innerHTML, 'kept', 'a failed read: the line stays'); assert.strictEqual(quiet.length, 1, 'and says so quietly');
  assert(!/length|filter\(|reduce|forEach/.test(fn('todoCheckWaiting')), 'nothing is counted here: the api boolean only');
  console.log('todo-nothing-waiting: ok');
})().catch((e) => { console.error(e); process.exit(1); });
