/* tests/page-load-late-file-1228.test.cjs — CBLate.file: one loader for a single file, once, and a failure is heard.
 * OWNS      the proof of file() in app/late-scripts.js and that the pages' parts use it for the ledger window
 * CALLED BY ci.yml
 * FLOW      the real late-scripts.js in a stand-in page
 * CARD      23-speed/first-open
 * ID        LIB002
 * OWNER     cb-speed
 * RISK      plain
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const made = [];
const ctx = { Promise, setTimeout, addEventListener() {}, document: { readyState: 'loading', createElement: () => ({ remove() {} }), head: { appendChild: (node) => made.push(node) }, querySelectorAll: () => [] } };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(read('late-scripts.js'), ctx);
(async () => {
  const first = ctx.CBLate.file('books-ledger-window.js', 'CBLedgerWindow');
  assert.strictEqual(ctx.CBLate.file('books-ledger-window.js', 'CBLedgerWindow'), first);
  assert.strictEqual(made.length, 1, 'one script for two callers');
  made[0].onerror();
  await assert.rejects(first, /was not loaded/);
  const again = ctx.CBLate.file('books-ledger-window.js', 'CBLedgerWindow');
  assert.strictEqual(made.length, 2, 'asked again after a failure');
  ctx.CBLedgerWindow = { open() {} };
  made[1].onload();
  assert.strictEqual(await again, ctx.CBLedgerWindow);
  await ctx.CBLate.file('books-ledger-window.js', 'CBLedgerWindow');
  assert.strictEqual(made.length, 2, 'there already: no script');
  ['ledger-row.js', 'place-plmonths.js', 'bank-window.js', 'cap-books-focus.js'].forEach((name) => {
    assert.ok(read(name).includes("CBLate.file('books-ledger-window.js', 'CBLedgerWindow')"), name + ' asks the one loader');
    assert.ok(!read(name).includes("src = '/app/books-ledger-window.js"), name + ' builds no tag of its own');
  });
  console.log('page-load-late-file-1228: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
