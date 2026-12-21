'use strict';
// @type: unit
/**
 * lab-page-scope-guards.test.cjs - a lab's own code (app/<lab>-page*.js) keeps the scope of its html in the two India guards, and nothing else widens (21 Dec 2026).
 *
 * OWNS      the proof that india-words-guard and neutral-literals-guard skip the files a lab's code moved into (list-lab-page-sample.js, product-lab-page-views.js,
 *           offer-lab-next-page.js) and still read a non-lab app file: cap-admin.js, crm-page.js, a lab-looking name without -page (lab-kit.js), a shop page script (shop-page.js).
 *           So a rupee sign, a GSTIN or an en-IN in any file a shop sees still fails.
 * CALLED BY .github/workflows/ci.yml (the proofs list beside list-lab-page-extract)
 * FLOW      read each guard's source -> cut its SKIP list out of it -> test the paths against it
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };
for (const guard of ['india-words-guard.cjs', 'neutral-literals-guard.cjs']) {
  const source = fs.readFileSync(path.join(__dirname, guard), 'utf8');
  const cut = /^const SKIP = (\[[^\n]*\]);/m.exec(source);
  check(!!cut, guard + ' has its SKIP list on one line');
  if (!cut) continue;
  const skip = vm.runInNewContext(cut[1]);
  const skipped = (rel) => skip.some((pattern) => pattern.test(rel));
  ['app/list-lab-page-sample.js', 'app/list-lab-page.js', 'app/product-lab-page-views.js', 'app/offer-lab-next-page.js', 'app/network-design-page.js'].forEach((rel) =>
    check(skipped(rel), guard + ': ' + rel + ' keeps its lab scope'));
  ['app/cap-admin.js', 'app/crm-page.js', 'app/lab-kit.js', 'app/shop-page.js', 'app/cap-books.js', 'app/helpers.js', 'app/lab-page.txt'].forEach((rel) =>
    check(!skipped(rel), guard + ': ' + rel + ' is still read (a ₹, a GSTIN or an en-IN in it still fails)'));
}
if (failures) { console.log('\n' + failures + ' FAIL'); process.exit(1); }
console.log('\nlab-page-scope-guards: all ok');
