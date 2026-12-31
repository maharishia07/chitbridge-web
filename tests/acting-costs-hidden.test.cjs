/**
 * tests/acting-costs-hidden.test.cjs — A7 (31 Dec): does this seat's grant hide costs? CBBooksActing.costsHidden() is asked by the Bank page before it draws.
 * Both ways in carry the grant's own fact: enter() from the Network page (the member row says it) and confirmGrant() from ?acting= (the grant list says it). Not said = not hidden (the server still refuses).
 * Found on a real firm: the first form threw "split is not defined", so no seat's Bank page opened; every check until then stood in for this function.
 * Run: node tests/acting-costs-hidden.test.cjs
 */
// @guard
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-acting.js'), 'utf8');
function acting(grant) {
  const root = { document: { getElementById() { return null; } }, sessionStorage: { setItem() {} }, location: { hash: '', search: '' } };
  root.window = root;
  root.CBBooksGrantApi = { heldSplit: () => Promise.resolve({ live: { S: grant }, seats: { S: { adviser: grant } } }), doorsFor: () => ({ doors: ['adviser'], open: 'adviser' }), withHeld: () => [{ name: 'Shop' }] };
  vm.runInNewContext(src, root);
  return root.CBBooksActing;
}
(async () => {
  const A = acting({});
  assert.strictEqual(A.costsHidden(), false, 'nobody acting');
  A.enter({ id: 'S', name: 'Shop' }, 'adviser', 'adviser_posts');
  assert.strictEqual(A.costsHidden(), false, 'the row does not say');
  A.enter({ id: 'S', name: 'Shop' }, 'adviser', 'adviser_posts', true);
  assert.strictEqual(A.costsHidden(), false, 'the grant shows costs');
  A.enter({ id: 'S', name: 'Shop' }, 'adviser', 'adviser_posts', false);
  assert.strictEqual(A.costsHidden(), true, 'the grant hides costs');
  A.enter({ id: 'T', name: 'Own' }, 'owner', '', false);
  assert.strictEqual(A.costsHidden(), false, 'the owner is never hidden from');
  for (const sees of [false, true]) {
    const B = acting({ grantor_name: 'Shop', can_see_costs: sees });
    B.enter({ id: 'S', name: 'Shop' }, 'adviser');
    await B.confirmGrant('', 't');
    assert.strictEqual(B.costsHidden(), !sees, 'from the grant list, can_see_costs ' + sees);
  }
  console.log('acting-costs-hidden: ok');
})().catch((error) => { console.error('XX ' + error.message); process.exit(1); });
