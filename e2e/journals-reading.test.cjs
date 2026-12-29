/* journals-reading.test.cjs - the firm's journal list while it reads: "Reading…" is said, the OLDER answer of two quick presses never lands over the newer one, a failed read has Try again.
 * Covers public/app/books-journals-all.js. Stand-in page, no browser, no server.
 * Run: node e2e/journals-reading.test.cjs
 * Browser walk of books-journal-actions.js and books-journal-choose.js, run 28 Dec 2026 on web 8236f377 with api 20eb2ead8 on a test server (journals-walk.cjs, kept outside this repo): 73 ok, 2 failed.
 *   MIN walk
 *   MIN cream-and-dark-1366-390   (1366 and 390, light and dark)
 *   MIN aa-contrast               (measured with e2e/lib/contrast.cjs: choosers, buttons, fields, money, text. The 2 failed: the shared CBConfirm's red "Reverse" button in dark, white on #d27772, 3.17:1.)
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) { pass++; console.log('  ok  ' + what); } else { fail++; console.log('  XX  ' + what); } };

const nodes = new Map(); /* one stand-in node per selector, so a press wired by the page is pressed by the test */
function node(name) {
  return { name, innerHTML: '', textContent: '', style: {}, isConnected: true, attrs: {},
    setAttribute(key, value) { this.attrs[key] = value; }, getAttribute(key) { return this.attrs[key]; },
    appendChild() {}, addEventListener() {} };
}
const states = ['', 'posted'].map((state) => Object.assign(node('tab'), { attrs: { 'data-jn-state': state } }));
let host = null, doorButton = null, failedRead = null, page = null, listShown = null;
function hostNode() {
  const made = node('host');
  made.querySelector = (selector) => {
    if (selector === '[data-testid="jn-note"]' && !/jn-note/.test(made.innerHTML)) return null;
    if (selector === '[data-testid="jn-more"]' && !/data-testid="jn-more"/.test(made.innerHTML)) return null;
    if (!nodes.has(selector)) nodes.set(selector, node(selector));
    return nodes.get(selector);
  };
  made.querySelectorAll = (selector) => (selector === '[data-jn-state]' ? states : []);
  return made;
}
const asked = []; /* the reads in flight, answered by the test in the order it chooses */
const root = {
  URLSearchParams, location: { search: '', pathname: '/index.html', hash: '' }, history: { replaceState() {} },
  esc: (text) => String(text), shopDay: (day) => day, CB_API: '',
  CBPractice: { token: () => 't', withList: (then) => then() },
  CBPracticeBank: { PAGE_TITLE: 'All clients' },
  CBBooksActing: { figure: (minor) => String(minor), mayWriteFor: () => true },
  CBJournalActions: { rowActions: (given) => { page = given; return []; }, change() {} },
  CBJournalChoose: { reset() {}, html: () => '', wire() {}, chosen: (rows) => rows, totals: () => [], debit: (row) => row.total_minor, credit: (row) => row.total_minor },
  CBList: { mount: (at, config) => { if (config.key === 'books-journals-all') listShown = config; return { destroy() {} }; } },
  CBShell: { readFailed: (at, options) => { failedRead = options; } },
  cbRefusalRead: async (answer) => Object.assign(new Error('refused in the server words'), { status: answer.status }),
  fetch: (address, init) => new Promise((resolve) => asked.push({ address, init, resolve })),
  document: { createElement: (tag) => (tag === 'button' ? (doorButton = node('door')) : tag === 'div' ? (host ? node(tag) : (host = hostNode())) /* the first div is the view; a later one is the list's look, mounted off the page */ : node(tag)) }
};
root.window = root; root.globalThis = root;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-journals-all.js'), 'utf8'), root);

const answer = (rows, unreadable) => ({ rows, total: rows.length, page: 1, has_more: false, counts: {}, held_back: 0, unreadable: unreadable || 0, cut: 0, waiting_for_me: 0 });
const give = (at, body, status) => at.resolve({ ok: !status, status: status || 200, json: async () => body });
const settle = () => new Promise((done) => setTimeout(done, 0));

(async () => {
  const head = node('head');
  head.querySelector = () => null;
  root.CBFirmJournals.offer(head, node('section'), () => {}, []);
  give(asked[0], answer([])); await settle();
  doorButton.onclick();
  ok(/jn-reading/.test(host.innerHTML), 'the first read says "Reading…" instead of a blank page');
  give(asked[1], answer([])); await settle();

  states[0].onclick();
  states[1].onclick();
  ok(nodes.get('[data-testid="jn-note"]').textContent === 'Reading…', 'a press on a tab says "Reading…"');
  give(asked[3], answer([], 7)); await settle();
  give(asked[2], answer([], 3)); await settle();
  ok(/7 clients could not be read/.test(host.innerHTML) && !/3 clients could not be read/.test(host.innerHTML), 'the older answer arriving last does not land under the newer tab');

  states[1].onclick();
  give(asked[4], {}, 500); await settle();
  ok(failedRead && failedRead.status === 500 && typeof failedRead.retry === 'function', 'a failed read goes to the one frame with a way to try again');
  failedRead.retry();
  ok(asked.length === 6, 'Try again reads once more');

  /* a write: an action door is told the store in the body, the books' own door takes exactly its fields (it refuses any other) */
  const row = { client: { entity_id: 'c1', name: 'Client one' }, action_id: 'a1', entry_id: 'e1', state: 'posted' };
  give(asked[5], answer([row])); await settle(); /* a list with a row is mounted: it is then given the page's own write */
  page.write(row, 'POST', '/a1/approve', { body_hash: 'h' });
  page.write(row, 'POST', '/api/books/evidence', { entry_id: 'e1', name: 'p.png' }, 'paper-1');
  const sent = asked.slice(-2).map((one) => ({ address: one.address, body: JSON.parse(one.init.body), client: one.init.headers['X-Books-For'] }));
  ok(sent[0].address === '/api/books-actions/a1/approve' && sent[0].body.store_id === 'c1', 'an action door is told the store');
  ok(sent[1].address === '/api/books/evidence' && Object.keys(sent[1].body).join() === 'entry_id,name' && sent[1].client === 'c1', 'a paper goes with its own fields only, in the client\'s books');

  /* the line under the list, by hand: 51 journals of 10.00, 50 read first */
  root.CBUiMoney = { sumMinor: (figures) => figures.reduce((sum, minor) => sum + minor, 0) };
  root.CBLocale = { date: (day) => day };
  root.CBBooksActing.figure = (minor) => (minor / 100).toFixed(2);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-journal-choose.js'), 'utf8'), root);
  const journals = Array.from({ length: 51 }, (_, at) => ({ client: { entity_id: 'c1', name: 'Client one' }, entry_id: 'e' + at, state: 'posted', total_minor: 1000, currency: 'AUD', date: '2026-12-01' }));
  const readOf = (rows, pageNo, more) => Object.assign(answer(rows), { total: 51, page: pageNo, has_more: more });
  const foot = () => {
    const line = listShown.rows().slice(-1)[0];
    const cell = (key) => listShown.columns.find((column) => column.key === key).cell(line);
    return cell('client') + ' ' + cell('debit') + ' ' + cell('credit');
  };
  states[1].onclick();
  give(asked[asked.length - 1], readOf(journals.slice(0, 50), 1, true)); await settle();
  ok(foot() === 'Total of those shown 500.00 500.00', 'with more to read the line says it is of those shown (' + foot() + ')');
  nodes.get('[data-testid="jn-more"]').onclick();
  give(asked[asked.length - 1], readOf(journals.slice(50), 2, false)); await settle();
  ok(foot() === 'Total 510.00 510.00', 'all read: the line is the total (' + foot() + ')');

  /* the row actions of the list (books-journal-actions.js): which state offers which, and what Reverse sends */
  const written = [], said = [], asks = [];
  root.tx = (words) => '[' + words + ']'; /* the locale's string layer: every label goes through it */
  root.CBConfirm = (title, body, okLabel, onOk) => asks.push({ title, body, onOk });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-journal-actions.js'), 'utf8'), root);
  let mayWrite = true;
  const given = { write: (row, method, address, body) => { written.push({ method, address, body }); return Promise.reject(new Error('refused in the server words')); }, figure: () => '10.00', formAddress: () => 'x', mayWrite: () => mayWrite, done() {}, refused: (sentence) => said.push(sentence) };
  const actions = root.CBJournalActions.rowActions(given);
  const offered = (row) => actions.filter((action) => action.when(row)).map((action) => action.id).join();
  const posted = { state: 'posted', entry_id: 'entry-000001', client: { entity_id: 'c1', name: 'Client one' } };
  ok(offered({ state: 'returned' }) === 'jn-change' && offered(posted) === 'jn-reverse' && offered({ state: 'waiting' }) === '', 'sent back offers Change, posted offers Reverse, waiting offers nothing');
  mayWrite = false;
  ok(offered(posted) === '' && offered({ state: 'returned' }) === '', 'a person who may not write is offered nothing');
  actions.find((action) => action.id === 'jn-reverse').run(posted);
  asks[0].onOk({ jn_reason: ' Booked twice ' }); await settle();
  ok(asks[0].title === '[Reverse this journal?]' && written[0].body.kind === 'reverse' && written[0].body.body.entry_id === 'entry-000001' && written[0].body.body.reason === 'Booked twice', 'Reverse asks first, then sends the entry and the reason');
  ok(said[0] === 'refused in the server words', 'a refused reversal is said in the server\'s words');

  ok(root.CBJournalChoose.chosen(journals).length === 51, 'with no client or month chosen every row read is shown');

  console.log('journals-reading: ' + pass + ' ok, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
