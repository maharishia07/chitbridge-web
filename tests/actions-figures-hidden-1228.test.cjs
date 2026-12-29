'use strict';
/* The journal queue: a row whose figures the server took off says "hidden" (never a 0 or a bare dash) and offers neither Mark reviewed nor Accept; Send back stays. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-actions-view.js'), 'utf8');
const HIDDEN = { action_id: 'h', kind: 'journal', state: 'waiting_review', total_minor: null, currency: null, cost_hidden: true, body: { narration: 'Year end', date: '2026-12-01' } };
const SHOWN = { action_id: 's', kind: 'journal', state: 'waiting_review', total_minor: 500, currency: 'AUD', body: { narration: 'Rent' } };

/** the list the view hands to the page's list painter, for one role */
async function listFor(mode) {
  let list = null;
  const element = { innerHTML: '', querySelectorAll: () => [], focus() {} };
  const window = {
    tx: (words) => words,
    document: { getElementById: () => element },
    CBList: { every: (readPage) => readPage(1).then((answer) => answer.actions) },
    CBBooksGrantApi: { run: () => Promise.resolve({ actions: [HIDDEN, SHOWN], total: 2 }) },
    CBBooksActing: { headers: () => ({}), current: () => ({ store: { id: 'x', name: 'Shop' } }), setCurrency() {}, onClear: () => () => {}, figure: (minor, code) => code + ':' + minor }
  };
  vm.runInNewContext(source, { window, esc: (text) => String(text) });
  window.CBBooksActionsView.mount(element, { mode, call: null, mountList: (host, options) => { list = options; } });
  await new Promise((done) => setImmediate(done));
  return list;
}
const offered = (list, row) => Array.from(list.actions.filter((action) => !action.when || action.when(row)), (action) => action.id); /* a plain array of this context: the view runs in its own (vm), whose arrays never compare as equal */

test('the total of a row without figures says hidden', async () => {
  const total = (await listFor('firm')).columns.filter((column) => column.key === 'total')[0];
  assert.strictEqual(total.cell(HIDDEN), 'hidden');
  assert.strictEqual(total.cell(SHOWN), 'AUD:500');
});

test('neither Mark reviewed nor Accept is offered on such a row; Send back stays', async () => {
  assert.deepStrictEqual(offered(await listFor('firm'), HIDDEN), ['details', 'back']);
  assert.deepStrictEqual(offered(await listFor('owner'), HIDDEN), ['details', 'back']);
  assert.deepStrictEqual(offered(await listFor('firm'), SHOWN), ['details', 'review', 'back']);
  assert.deepStrictEqual(offered(await listFor('owner'), SHOWN), ['details', 'accept', 'back']);
});
