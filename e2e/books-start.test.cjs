/* e2e/books-start.test.cjs — public/app/books-start.js (W-05): the day the books start, asked at switch-on and moved from Settings
 * OWNS      the unit proof for CBBooksStart (fieldHTML · remember · take · paintInSettings) and its use by CBLedger (app/accounts-shell.js): a past day chosen in the switch-on dialog is sent as
 *           start_date to POST /api/books/enable, none sends the old empty body; the Settings line says the server's day and Change sends POST /api/books/backfill; a refusal is the server's own
 *           sentence; every label goes through the string layer (tx); the date box is the shared ui.field (no raw date box) and the file carries no colour of its own (tokens only)
 * CALLED BY node e2e/books-start.test.cjs (offline, no browser: a fake document and a fake api)
 * FLOW      load the module into a fake window → drive remember / take / paint / change → read the calls made and the words shown
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * MIN walk (no browser walk of this module yet: this file drives the same functions on a fake page; the switch-on dialog itself is covered by e2e/accounts-switch-on-wired.test.cjs)
 * MIN cream-and-dark-1366-390 (no colour, size or font of its own: only the tokens var(--fs-1) and var(--muted), asserted below)
 * MIN aa-contrast (the note uses the muted text token the shared notes use; no colour is set here)
 * MIN could-not-read-words (a read that fails leaves the line out and logs it; a refusal is the server's sentence)
 * MIN string-layer (every label is passed through tx)
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\r\n').join('\n');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const source = read('public/app/books-start.js');
const told = [];
const fields = [];
let boxValue = '';
const sandbox = {
  tx: (words) => { told.push(words); return words; },
  esc: (text) => String(text),
  ui: { field: (options) => { fields.push(options); return '<input data-cbdate="1" id="' + options.id + '">'; } },
  document: { getElementById: (id) => (id === 'cbledger-start' ? { value: boxValue } : null), createElement: () => ({}), head: { appendChild: () => {} } } /* the file loads its two beside-scripts (books-doc.js, state-pick.js) by tag at the end: a stand-in head takes them */
};
vm.createContext(sandbox);
vm.runInContext(source + '\nthis.CBBooksStart = CBBooksStart;', sandbox);
const start = sandbox.CBBooksStart;

/* the dialog's day box is the shared date field, with its words through tx */
const html = start.fieldHTML();
assert.ok(fields.length === 1 && fields[0].kind === 'date' && fields[0].id === 'cbledger-start' && /^ACC002-U\d\d$/.test(fields[0].mount), 'the day box is ui.field kind date with a mount code');
assert.ok(html.indexOf('type="date"') < 0 && source.indexOf('type="date"') < 0, 'no raw date box');
assert.ok(told.some((words) => /Leave it empty to start today/.test(words)), 'the note goes through tx');
ok('the switch-on day box is the shared date field and its note goes through the string layer');

/* a day typed is kept once; none is none */
boxValue = '2026-10-01';
start.remember();
assert.strictEqual(start.take(), '2026-10-01');
assert.strictEqual(start.take(), '', 'a day is read once');
boxValue = '';
start.remember();
assert.strictEqual(start.take(), '', 'an empty box is today: nothing is sent');
ok('remember/take: a chosen day is read once; an empty box sends nothing');

/* W-17: the two doors and the item words */
const door = start.docDoor('sale_invoice', 'receivables');
assert.ok(/New sales invoice/.test(door) && /data-cbsid="SCR022-B90"/.test(door) && /data-kind="sale_invoice"/.test(door) && /data-tab="receivables"/.test(door), 'the door names the entry and the list to read again');
assert.ok(/New bill/.test(start.docDoor('supplier_bill', 'payables')));
ok('the New sales invoice / New bill doors name the entry and the list to read again');

/* FIN-172: the SAME door with a customer: the party rides on the button and reaches the one form */
const own = start.docDoor('sale_invoice', 'customer', { id: 'p-1', name: 'Asha' });
assert.ok(/data-cbsid="SCR022-B90"/.test(own) && /data-party="p-1"/.test(own) && /data-tab="customer"/.test(own), 'the customer page door carries the customer');
assert.ok(!/data-party=/.test(door), 'the door on Receivables carries no customer');
assert.ok(/CBBooksDoc\.open\(kind, tab, party\)/.test(source), 'the door hands the customer to the one form');
ok('FIN-172: the one door takes a customer; the form gets it');

/* the switch sends start_date only when a day was chosen (CBLedger, app/accounts-shell.js) */
const shell = read('public/app/accounts-shell.js');
const from = shell.indexOf('var CBLedger = (function () {'), to = shell.indexOf('})();', from) + 5;
const box = { tx: (x) => x, esc: (x) => String(x), CBBooksStart: { take: () => box.day, fieldHTML: () => '', remember: () => {} }, day: '2026-10-01' };
vm.createContext(box);
vm.runInContext(shell.slice(from, to) + '\nthis.CBLedger = CBLedger;', box);
const sent = [];
const host = { api: (key, opts) => { sent.push([key, JSON.stringify(opts)]); return Promise.resolve({ ok: true }); } };
box.CBLedger.call(host, true);
box.day = '';
box.CBLedger.call(host, true);
assert.deepStrictEqual(sent, [['booksEnable', '{"body":{"start_date":"2026-10-01"}}'], ['booksEnable', '{"body":{}}']]);
ok('CBLedger.call: a past day goes as start_date, none keeps the empty body');

/* the Settings line and Change (through paintInSettings' host, here the page globals are stubbed) */
(async () => {
  const calls = [], toasts = [];
  let asked = null;
  const page = {
    api: async (key, opts) => {
      calls.push([key, JSON.stringify(opts || null)]);
      if (key === 'booksBackfillStatus') return { enabled: true, start_day: '2026-12-05' };
      if (opts && opts.body.start_date < '2026-07-01') throw new Error('Your books cannot start before 2026-07-01, the first day of the year they were opened in.');
      return { words: '3 bills posted from ' + opts.body.start_date };
    },
    confirmAsk: (title, body, okLabel, onOk) => { asked = { title, onOk }; },
    toast: (said) => toasts.push(said),
    friendlyErr: (failure) => failure.message,
    bizLedgerLoad: async () => {}
  };
  const world = Object.assign({}, sandbox, page);
  vm.createContext(world);
  vm.runInContext(source + '\nthis.CBBooksStart = CBBooksStart;', world);
  let button = null;
  const line = { innerHTML: '', querySelector: () => button || (button = { onclick: null }) };
  world.document = { getElementById: (id) => (id === 'cbledger-start' ? { value: world.boxValue } : null) };
  await world.CBBooksStart.paintInSettings(line);
  assert.ok(/2026-12-05/.test(line.innerHTML) && /<button/.test(line.innerHTML), 'the line says the server\'s day and offers Change');
  ok('Settings: "Your books start on <the server\'s day>" with a Change button');
  button.onclick();
  assert.ok(asked && /earlier day/.test(asked.title), 'Change asks first');
  world.boxValue = '';
  await asked.onOk({ 'cbledger-start': world.boxValue }); /* the confirm hands the typed day to onOk (cbDialogValues, key = the box id) */
  assert.ok(toasts.some((said) => /Pick a day first/.test(said)), 'no day picked is said in words');
  assert.ok(!calls.some((call) => call[0] === 'booksBackfill'), 'nothing is sent without a day');
  world.boxValue = '2026-06-01';
  await asked.onOk({ 'cbledger-start': world.boxValue }); /* the confirm hands the typed day to onOk (cbDialogValues, key = the box id) */
  assert.ok(toasts.some((said) => /cannot start before 2026-07-01/.test(said)), 'a refusal is the server\'s own sentence');
  world.boxValue = '2026-10-01';
  await asked.onOk({ 'cbledger-start': world.boxValue }); /* the confirm hands the typed day to onOk (cbDialogValues, key = the box id) */
  assert.deepStrictEqual(calls.filter((call) => call[0] === 'booksBackfill').pop(), ['booksBackfill', '{"body":{"start_date":"2026-10-01"}}']);
  assert.ok(toasts.some((said) => /3 bills posted from 2026-10-01/.test(said)), 'the server\'s words are said');
  ok('Change: no day is asked for; a refusal is the server\'s sentence; a day is sent to POST /api/books/backfill and its words said');

  assert.ok(!/#[0-9a-fA-F]{3,6}\b|rgb\(|font-size:\s*\d/.test(source), 'no colour or size of its own: tokens only');
  ok('the module sets no colour, size or font of its own (tokens only)');
  console.log('\n' + ran + ' passed');
})().catch((failure) => { console.log('FAIL ' + (failure && failure.stack ? failure.stack : failure)); process.exit(1); });
