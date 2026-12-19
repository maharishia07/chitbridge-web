/* e2e/books-start-dialog-removed.test.cjs — ACC-512 (the owner 11 Dec 2026): the day typed in the Switch-on box reaches POST /api/books/enable
 * OWNS      the proof that the switch-on confirm and the Change dialog send start_date although the real confirm dialogs REMOVE themselves before they call back
 *           (app/cb-words.js CBConfirm, public/app.html confirmAsk); web #1115 read the box in the callback, where it no longer exists, so the body went out as {}.
 * CALLED BY node e2e/books-start-dialog-removed.test.cjs (offline: the real CBLedger + CBBooksStart in a fake page whose confirm removes the box first, as the real ones do)
 * FLOW      open the confirm (box drawn) → type a day (the field's own input/change handlers) → confirm removes the box → onOk → read the body sent
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * MIN walk (the real click path is walked on SIT: shots in the PR)
 * MIN cream-and-dark-1366-390 (no colour or size here)
 * MIN aa-contrast (no colour here)
 * MIN could-not-read-words (a refusal stays the server's sentence: e2e/books-start.test.cjs)
 * MIN string-layer (no words here)
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\r\n').join('\n');

/* the premise, pinned (since #1142, 13 Dec, the dialogs call onOk(values) after removing themselves; onOk( matches both forms): both real confirm dialogs remove themselves BEFORE they call the callback */
const words = read('public/app/cb-words.js');
const closeAt = words.indexOf('var close = function (yes)');
const closeBody = words.slice(closeAt, words.indexOf('};', closeAt));
assert.ok(closeBody.indexOf('node.remove()') > 0 && closeBody.indexOf('node.remove()') < closeBody.indexOf('onOk('), 'CBConfirm removes the dialog, then calls onOk');
const app = read('public/app.html');
const askAt = app.indexOf('function confirmAsk(');
const askBody = app.slice(askAt, app.indexOf('/**', askAt));
assert.ok(askBody.indexOf('closeModal()') > 0 && askBody.indexOf('closeModal()') < askBody.indexOf('onOk('), 'confirmAsk closes the modal, then calls onOk');

/* a page whose confirm behaves like the real ones, and whose date field keeps the handlers it is given */
function pageWorld() {
  const world = { alive: false, handlers: null, sent: [], toasts: [] };
  world.tx = (text) => text;
  world.esc = (text) => String(text);
  world.ui = { field: (options) => { world.handlers = { input: options.onInput, change: options.onChange }; world.alive = true; return '<input id="' + options.id + '">'; } };
  world.document = { createElement: () => ({}), head: { appendChild() {} }, getElementById: (id) => (id === 'cbledger-start' && world.alive ? { value: world.typed || '' } : null) };
  world.confirmAsk = (title, body, okLabel, onOk) => { world.ok = () => { const box = world.document.getElementById('cbledger-start'), values = box ? { 'cbledger-start': box.value } : {}; world.alive = false; return onOk(values); }; }; /* the box is gone before onOk */
  world.api = async (key, opts) => { world.sent.push([key, JSON.stringify(opts || null)]); return { words: 'moved', enabled: true, start_day: '2026-12-11' }; };
  world.toast = (said) => world.toasts.push(said);
  world.friendlyErr = (failure) => failure.message;
  world.bizLedgerLoad = async () => {};
  vm.createContext(world);
  const shell = read('public/app/accounts-shell.js');
  const from = shell.indexOf('var CBLedger = (function () {'), to = shell.indexOf('})();', from) + 5;
  vm.runInContext(read('public/app/books-start.js') + '\nthis.CBBooksStart = CBBooksStart;\n' + shell.slice(from, to) + '\nthis.CBLedger = CBLedger;', world);
  return world;
}
const type = (world, day) => { world.typed = day; if (world.handlers.input) world.handlers.input(day); if (world.handlers.change) world.handlers.change(day); }; /* what the shared field does as a person types, then leaves the box */
const open = (world) => { world.typed = ''; world.CBLedger.run(true, { ask: world.confirmAsk, working() {}, call: (on) => world.CBLedger.call(world, on), done: async () => {}, failed: (failure) => { throw failure; } }); };

(async () => {
  /* Switch on: a day typed reaches the body although the box is gone when the confirm calls back */
  let world = pageWorld();
  open(world);
  type(world, '2026-07-01');
  await world.ok();
  assert.deepStrictEqual(world.sent, [['booksEnable', '{"body":{"start_date":"2026-07-01"}}']], 'the typed day is sent as start_date');

  /* no day typed: today, nothing sent (the old empty body) */
  world = pageWorld();
  open(world);
  await world.ok();
  assert.deepStrictEqual(world.sent, [['booksEnable', '{"body":{}}']], 'no day: the empty body');

  /* half a day typed (not a whole ISO day) is no day; a day kept from an earlier dialog is forgotten when a new one opens */
  world = pageWorld();
  open(world);
  type(world, '2026-07-0');
  await world.ok();
  assert.deepStrictEqual(world.sent, [['booksEnable', '{"body":{}}']], 'a half-typed day sends nothing');
  open(world);
  type(world, '2026-08-01');
  open(world);
  await world.ok();
  assert.deepStrictEqual(world.sent[1], ['booksEnable', '{"body":{}}'], 'a new dialog starts with no day');

  /* Change (Settings): the same, through POST /api/books/backfill */
  world = pageWorld();
  await world.CBBooksStart.paintInSettings({ innerHTML: '', querySelector: () => { world.button = world.button || {}; return world.button; } });
  world.button.onclick();
  type(world, '2026-07-01');
  await world.ok();
  assert.deepStrictEqual(world.sent.filter((call) => call[0] === 'booksBackfill'), [['booksBackfill', '{"body":{"start_date":"2026-07-01"}}']], 'Change sends the typed day');
  console.log('ok  ACC-512: the day typed in the box is sent by Switch on and by Change although the dialog is gone before the callback');
})().catch((failure) => { console.log('FAIL ' + (failure && failure.stack ? failure.stack : failure)); process.exit(1); });
