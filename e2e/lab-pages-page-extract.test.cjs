'use strict';
// @type: unit
/**
 * lab-pages-page-extract.test.cjs - the code of the Network Lab (network-design.html) and the Product Lab (product-lab.html) moved out of their html into app/<page>-page*.js (21 Dec 2026).
 *
 * OWNS      the proof that each page keeps no inline function, loads each of its own files in the order the code needs, that every file parses as a classic script and carries
 *           its header, that the Network Lab keeps its sketch rows before the page code and Product Lab calls load() last of all its own files, and that the names renamed to clear ones are gone.
 * CALLED BY .github/workflows/ci.yml (the proofs list beside design-pages-page-extract) · by hand: this file's own name under node
 * FLOW      read each page html -> its script tags in order -> its own files: parse, header, order, no old cryptic global
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * ⚠️ NO BROWSER: the behaviour of each page is its walk (e2e/walk-keyboard-fixes.cjs, e2e/product-lab.cjs, e2e/labs-flow.cjs).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public');
const read = (file) => fs.readFileSync(path.join(PUB, file), 'utf8').split('\r\n').join('\n');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };

/** page -> its own files in the order the page loads them, and the old names that must no longer be declared */
const PAGES = {
  'network-design': { files: ['network-design-page-sketch.js', 'network-design-page.js'], gone: [/\bvar ME\b/, /\bvar S\b/, /\bfunction go\(/, /\bvar LAB\b/] },
  'product-lab': { files: ['product-lab-page.js', 'product-lab-page-views.js', 'product-lab-page-leave.js'], gone: [/\bvar OWN\b/, /\bvar SEP\b/, /\bfunction say\(/] }
};
for (const [page, want] of Object.entries(PAGES)) {
  const html = read(page + '.html');
  const tags = [...html.matchAll(/<script\b[^>]*\bsrc="\/?(app\/[^"]+)"/g)].map((tag) => tag[1]);
  const mine = tags.filter((src) => src.startsWith('app/' + page + '-page'));
  check(JSON.stringify(mine) === JSON.stringify(want.files.map((file) => 'app/' + file)), page + '.html loads its own files in order: ' + want.files.join(' then '));
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((tag) => !/\bsrc\s*=/.test(tag[1]) && tag[2].trim());
  const functions = inline.reduce((sum, tag) => sum + (tag[2].match(/\bfunction\b|=>/g) || []).length, 0);
  check(functions === 0, page + '.html keeps ' + functions + ' inline functions (none)');
  let all = '';
  for (const file of want.files) {
    const text = read('app/' + file);
    all += text + '\n';
    let parsed = true;
    try { new vm.Script(text, { filename: file }); } catch (failure) { parsed = false; console.log('    ' + failure.message); }
    check(parsed, file + ' parses as a classic script');
    check(/OWNER\s+cb-/.test(text) && /CLASSIC SCRIPT/.test(text) && /\bOWNS\b/.test(text), file + ' carries its header (OWNER, OWNS, classic script)');
    check(text.split('\n').length <= 500, file + ' stays at or under 500 lines (' + text.split('\n').length + ')');
  }
  want.gone.forEach((old) => check(!old.test(all), page + ': the old cryptic name ' + old + ' is no longer declared'));
}
const lab = read('app/network-design-page.js');
check(/window\.CBFrame|CBFrame\.lab/.test(read('network-design.html')), 'network-design.html still wears the Labs frame (its one-line CBFrame.lab call stays inline)');
check(/^armCart\(\);\nsampleMoneyFromShop\(\);\npaint\(\);/m.test(lab), 'network-design-page.js starts the page: arm the cart, read the shop money, paint');
const views = read('app/product-lab-page-views.js');
check(/\nload\(\);\s*$/.test(views), 'product-lab-page-views.js ends by calling load() (every function it needs is already loaded)');
check(!/\nload\(\);/.test(read('app/product-lab-page.js')), 'product-lab-page.js does not call load() itself (the views file is not loaded yet)');

if (failures) { console.log('\n' + failures + ' FAIL'); process.exit(1); }
console.log('\nlab-pages-page-extract: all ok');
