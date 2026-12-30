'use strict';
// UNSAVED-LEAVE-2: a browser Back pressed right after a question was answered still asks about typed words. The question's own Back is swallowed by cb-words.js (cbSwallowOwnBack), never by a clock here.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public');

/** the leave guard alone in a page: its listeners, one dirty form, the history steps it takes */
function page({ open = false } = {}) {
  const on = { popstate: [] }, clicks = [], steps = [];
  const window = {
    tx: (words) => words, setTimeout, clearTimeout, console,
    addEventListener: (name, heard) => { (on[name] = on[name] || []).push(heard); },
    history: { state: null, go: (step) => steps.push(step) },
    document: { addEventListener: (name, heard) => { if (name === 'click') clicks.push(heard); }, getElementById: (id) => (open && id === 'cb_confirm' ? {} : null), querySelector: () => null, querySelectorAll: () => [] }
  };
  window.window = window;
  vm.createContext(window);
  vm.runInContext(fs.readFileSync(path.join(PUB, 'app', 'accounts-shell-unsaved.js'), 'utf8'), window);
  vm.runInContext('CBUnsaved.form({ dirty: () => true })', window);
  const answer = () => clicks.forEach((heard) => heard({ target: { closest: (selector) => (selector === '#cb_confirm' ? {} : null) } }));
  const back = () => on.popstate.forEach((heard) => heard({ stopImmediatePropagation() {} }));
  return { steps, answer, back };
}

const soon = page();
soon.answer();
soon.back();
assert.deepStrictEqual(soon.steps, [1], 'a Back pressed at once after an answer puts the person back and asks');

const asking = page({ open: true });
asking.back();
assert.deepStrictEqual(asking.steps, [], 'while a question stands, its own Back handling answers it');

/* the swallow is heard first only where cb-words.js is read before the guard */
for (const name of fs.readdirSync(PUB).filter((file) => file.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(PUB, name), 'utf8'), guard = html.indexOf('app/accounts-shell-unsaved.js');
  if (guard < 0) continue;
  const words = html.indexOf('app/cb-words.js');
  assert.ok(words >= 0 && words < guard, name + ' reads cb-words.js before the leave guard');
}
console.log('  ok   a Back right after an answer still asks');
process.exit(0);
