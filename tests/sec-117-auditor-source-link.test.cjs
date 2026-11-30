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
  /* P1-4 (walk AU-R5): the chit sheet's own address is the TEMPLATE /api/chits/:id when guard() looks at it (the id is filled in after); refusing it gave "Could not read this chit" */
  assert.strictEqual(A.mayCall('/api/chits/:id', 'GET'), true, "the sheet's address /api/chits/:id passes for a GET");
  assert.doesNotThrow(() => A.guard({ m: 'GET', p: '/api/chits/:id' }), 'guard lets the sheet read it');
  assert.strictEqual(A.mayCall('/api/chits/:id', 'POST'), false, 'a write on the template is never sent');
  assert.strictEqual(A.mayCall('/api/chits/:id/costs', 'GET'), false, 'a sub-path of the template stays closed');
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
/* P1-4: the document is shown as ISSUED: its day, party, figures and lines are the server's (nothing computed), and the sheet read under a grant has no step, action, message or history */
const sheet = read('chit-sheet.js');
const kit = read('chit-doc-head.js');
assert.ok(kit.includes('return !!(r && r.read_only)') && sheet.includes('m.readOnly ? [] : actionsFor(m)') && sheet.includes('model.readOnly ||') && sheet.includes('CS.view.readOnly'), 'the sheet drops its actions, step and messages for a read_only answer');
assert.ok(/function grantSelf/.test(kit) && /CBBooksActing/.test(kit.slice(kit.indexOf('function grantSelf'), kit.indexOf('function isReadOnly'))), "under a grant 'me' is the client whose books these are");
const days = drill.slice(drill.indexOf('function sourceDay'), drill.indexOf('function sourceFilesText'));
assert.ok(days.includes('billed_at || source.doc_at') && days.includes('customer.name'), 'the document day is the bill date and the party the customer, not the opened day');
assert.ok(drill.includes('summary_json') && drill.includes('bill_total') && drill.includes('line.price'), 'the totals, tax and line prices are read from the document');
/* gap 3: a read_only sheet reads no CRM party (no second read of the owner's document) */
assert.ok(/function supplierName[\s\S]{0,300}sheet\.readOnly/.test(sheet), 'supplierName skips a read_only sheet');
console.log('sec-117-auditor-source-link: ok');
