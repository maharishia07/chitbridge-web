// @guard
// @type: unit
/**
 * paged-reads-r6-1219.test.cjs — R6 (19 Dec 2026): a screen that needs a whole list reads every page now that the server answers one default page when nothing is asked
 * HAND CASES: each reader below names its list through apiEveryPage / CBList.every / a page loop (undo it and the screen shows only the first 50 rows) · unwrap keeps the total of a paged {ok, data[], total} answer so apiEveryPage can follow it.
 * MIN fail-closed: a reader that goes back to one plain call fails this test.
 * OWNS    the stored proof of the web half of the R6 flip (assist questions, combo templates, identity documents, integration status, people, till match).
 * CALLED BY CI. Source-pinned: no browser, no database.
 * FLOW    public/app/*.js source ──▶ the whole-list reader each screen calls
 * CARD    29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const check = (what, fn) => { try { fn(); pass++; console.log('  ok  ' + what); } catch (e) { fail++; console.log('  FAIL ' + what + '\n      ' + e.message); } };
const src = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

check('assist questions are read page by page (admin, the Q&A library screen, the help panel)', () => {
  assert.ok(/apiEveryPage\('assistQuestions', 'data'\)/.test(src('public/app/cap-admin.js')));
  assert.ok(/call\('assistQuestions', undefined, 'data'\)/.test(src('public/app/cap-assist.js')));
  assert.ok(/apiEveryPage\('assistQuestions', 'data', \{ query: \{ context: ctx \} \}\)/.test(src('public/app.html')));
});
check('integration status and the three-way match are read page by page', () => {
  assert.ok(/apiEveryPage\('intStatus', 'connectors'\)/.test(src('public/app/cap-admin.js')));
  assert.ok(/apiEveryPage\('matchList', 'orders'/.test(src('public/app/cap-match.js')));
});
check('people (cap-employees), combo templates and identity documents follow the pages to the answer total', () => {
  assert.ok(/CBList\.every\(function \(page\)[\s\S]*?\/api\/people\?page='/.test(src('public/app/cap-employees.js')));
  assert.ok(src('public/lab/combo-mode.js').includes('/api/combo-templates?limit=200'));
  assert.ok(src('public/app/cap-iddocs.js').includes("/api/identity/documents' + q + 'page=' + page + '&limit=200"));
});
check('unwrap keeps the total of a paged {ok, data[], total} list beside its rows', () => {
  assert.ok(/Array\.isArray\(j\.data\) && j\.total != null\) carrySiblings\(j\.data, j, 'data', key\)/.test(src('public/app/core.js')));
});
console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exitCode = 1;
