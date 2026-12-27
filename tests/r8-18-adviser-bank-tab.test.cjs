'use strict';
/* R8-18 / S3-H6 (P-E): the adviser client page has a Bank tab, from the ONE seat rule. Each check FAILS when its fix is undone. Run: node tests/r8-18-adviser-bank-tab.test.cjs */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const cut = (src, from, to) => { const a = src.indexOf(from); assert(a >= 0, 'missing ' + from); const b = src.indexOf(to, a + from.length); assert(b > a, 'missing end ' + to); return src.slice(a, b); };

/* R8-18 (P-E): ONE seat rule says which books tabs a seat opens; the client page's Bank button asks it, never its own role test */
const win = { URLSearchParams, encodeURIComponent, document: {}, location: { search: '' } }; win.window = win;
vm.runInNewContext(read('public/app/books-acting.js'), win);
const A = win.CBBooksActing;
ok(A.roleOpens('adviser', 'bank') === true && A.roleOpens('auditor', 'bank') === true && A.roleOpens('adviser', 'gstclose') === true, 'adviser and auditor open Bank (one seat rule)');
ok(A.roleOpens('adviser', 'journal') === false && A.roleOpens('auditor', 'journal') === false, 'a tab nobody lists stays shut for both firm seats');
const gv = read('public/app/books-grant-view.js');
ok(!/function bankButton\(\) \{\s*return !isAdviser\(\)/.test(gv) && /CBBooksActing\.roleOpens\(/.test(gv), 'the Bank button reads the seat rule, not isAdviser()');
ok(/if \(root\.CBBooksActing\.roleOpens\([^)]*\)\) options\.(?:push|unshift)\(\{ value: '_bank'/.test(gv) /* 27 Dec: Bank stands first in the pick */, "the phone's pick lists Bank for every seat the rule opens");

console.log(n + ' checks passed');
