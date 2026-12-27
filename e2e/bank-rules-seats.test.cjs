/**
 * e2e/bank-rules-seats.test.cjs - who gets the "Bank rules" menu line (the owner, 27 Dec 2026): the same question as the Bank page, except an auditor, who cannot read the rules.
 * The real public/app/books-acting.js; a firm seat's menu is cut by keepTabs through roleOpens. One case per seat.
 */
// @guard
'use strict';
const assert = require('node:assert');
require('../public/app/books-acting.js');
const Acting = globalThis.CBBooksActing;

/* the owner is never cut: no acting context, so nothing is hidden */
assert.strictEqual(Acting.hides('bankrules'), false, 'owner');
assert.strictEqual(Acting.roleOpens('adviser', 'bankrules'), true, 'adviser');
assert.strictEqual(Acting.roleOpens('auditor', 'bankrules'), false, 'auditor: no menu line, the Bank page itself still opens');
assert.strictEqual(Acting.roleOpens('auditor', 'bank'), true, 'auditor keeps Bank');
assert.strictEqual(Acting.roleOpens('someone', 'bankrules'), Acting.roleOpens('someone', 'bank'), 'a seat without Bank has no rules');
assert.strictEqual(Acting.roleOpens('someone', 'bankrules'), false);
console.log('bank-rules-seats: all cases passed');
