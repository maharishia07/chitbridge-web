/**
 * tests/acting-marks-write.test.cjs — 14 Dec 2026 (circle P1): a firm seat acting under a live books grant may read and set MARKS (Checked, Query, On hold) on the client's entries
 * and read / reply on the mark's thread.
 * Cause (walk, circle-ready): books-acting.js mayCall() refused POST /api/marks ("a call outside /api/books* is refused before it is sent"), so the Day book's mark sheet said
 * "Not saved. Nothing was changed." and no request left the page. The SERVER still decides (grant, role, adopter level: acc.audit set = grant:auditor, reply = owner, adviser, auditor);
 * this only stops the page from refusing the doors the control uses. Everything else outside /api/books* stays refused (the cases below).
 * Run: node tests/acting-marks-write.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const UUID = '22222222-2222-4222-8222-222222222222';
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-acting.js'), 'utf8');
function acting(s) {
  const root = { document: { getElementById() { return null; } }, sessionStorage: { setItem() {} } };
  root.window = root; vm.runInNewContext(s, root); return root.CBBooksActing;
}
function check(s) {
  for (const role of ['auditor', 'adviser']) {
    const A = acting(s); A.enter({ id: 'S', name: 'Shop' }, role);
    assert.strictEqual(A.mayCall('/api/marks', 'POST'), true, role + ': set a mark');
    assert.strictEqual(A.mayCall('/api/marks?adopter=acc.audit&ids=a,b', 'GET'), true, role + ': read the marks of a page');
    assert.strictEqual(A.mayCall('/api/marks?adopter=acc.audit&open=1', 'GET'), true, role + ': read the open list');
    assert.doesNotThrow(() => A.guard({ m: 'POST', p: '/api/marks' }), role + ': guard lets the mark write through');
    for (const m of ['GET', 'POST']) {
      assert.strictEqual(A.mayCall('/api/marks/' + UUID + '/messages', m), true, role + ': the thread ' + m);
      assert.strictEqual(A.mayCall('/api/marks/:id/messages', m), true, role + ': the sheet address ' + m);
    }
    /* nothing else becomes writable */
    for (const p of ['/api/marks/abc/messages', '/api/marks/abc', '/api/marks/' + UUID, '/api/marks/' + UUID + '/messages/x', '/api/marks/' + UUID + '/other', '/api/marksx', '/api/chits/send', '/api/crm/parties', '/api/events/ticket'])
      for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.strictEqual(A.mayCall(p, m), false, role + ' ' + m + ' ' + p + ' stays refused');
    for (const m of ['PUT', 'PATCH', 'DELETE']) for (const p of ['/api/marks', '/api/marks/' + UUID + '/messages']) assert.strictEqual(A.mayCall(p, m), false, role + ': ' + m + ' ' + p + ' stays refused');
    assert.strictEqual(A.mayCall('/api/books/events', 'POST'), true, 'the books doors are untouched');
    A.leave();
  }
  const O = acting(s); assert.strictEqual(O.mayCall('/api/chits/send', 'POST'), true, 'no acting context: nothing is refused here');
}
check(src);
assert.throws(() => check(src.replace('MARK_DOOR.test(path) || MARK_THREAD.test(path)', 'false')), 'MUTATION: dropping the marks doors goes red');
console.log('acting-marks-write: ok');
