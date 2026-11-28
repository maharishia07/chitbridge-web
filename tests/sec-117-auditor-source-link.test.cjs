/**
 * tests/sec-117-auditor-source-link.test.cjs — P1-3 (28 Nov 2026): a firm seat acting under a books grant opens the SOURCE DOCUMENT of an entry, read only.
 * Reads public/app/books-acting.js (mayCall: the one place that decides what the acting page may send; the SERVER decides what it answers) and
 * public/app/books-grant-drill.js (the client-view entry dialog: the same link, the same element code CMP044-C02 as the Day book).
 * Run: node tests/sec-117-auditor-source-link.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.join(__dirname, '..', 'public', 'app');
const read = (name) => fs.readFileSync(path.join(APP, name), 'utf8');

function acting(src) {
  const root = { document: { getElementById() { return null; } }, sessionStorage: { setItem() {} } };
  root.window = root;
  vm.runInNewContext(src, root);
  return root.CBBooksActing;
}
const UUID = '22222222-2222-4222-8222-222222222222';
function check(src) {
  const A = acting(src);
  A.enter({ id: 'S', name: 'Shop' }, 'auditor');
  assert.strictEqual(A.mayCall('/api/chits/' + UUID, 'GET'), true, 'GET a chit by uuid');
  assert.strictEqual(A.mayCall('/api/chits/' + UUID + '?with=credit', 'GET'), true, 'the sheet asks ?with=credit');
  assert.strictEqual(A.mayCall('/api/chits/' + UUID), true, 'no method is a GET');
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.strictEqual(A.mayCall('/api/chits/' + UUID, m), false, m + ' is never sent');
  for (const p of ['/api/chits', '/api/chits/drafts', '/api/chits/holds', '/api/chits/' + UUID + '/costs', '/api/chits/' + UUID + '/status', '/api/chits/' + UUID + '/reprice', '/api/chits/' + UUID + '/../x', '/api/tasks'])
    assert.strictEqual(A.mayCall(p, 'GET'), false, p + ' stays closed');
  assert.strictEqual(A.mayCall('/api/books/daybook', 'GET'), true, 'the books reads are untouched');
  A.leave();
  A.enter({ id: 'S', name: 'Shop' }, 'adviser');
  assert.strictEqual(A.mayCall('/api/chits/' + UUID, 'GET'), true, 'an adviser grant reads it too');
}
check(read('books-acting.js'));
assert.throws(() => check(read('books-acting.js').replace('|| SOURCE_READ.test(path)', '')), 'MUTATION: dropping the source read goes red');

const drill = read('books-grant-drill.js');
assert.ok(drill.includes('data-cbsid="CMP044-C02"') && drill.includes("db-src-' + esc(entry.entry_no)"), 'the client view carries the Day book link, with its element code and test id');
assert.ok(drill.includes('sourceLink(entry) + evidenceLine'), 'the entry dialog draws it');
assert.ok(/readChit/.test(drill) && /readChit: '\/api\/chits\/:id'/.test(read('books-grant-api.js')), 'one read, through the grant api caller');
assert.ok(!/method:\s*'(POST|PUT|PATCH|DELETE)'/.test(drill.slice(drill.indexOf('function openSource'), drill.indexOf('/* ── a journal entry'))), 'the source view sends no write');
console.log('sec-117-auditor-source-link: ok');
