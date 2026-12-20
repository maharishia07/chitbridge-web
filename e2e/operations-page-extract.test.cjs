'use strict';
// @type: unit
/**
 * operations-page-extract.test.cjs - the Operations page's own code moved out of operations.html into app/operations-page*.js (20 Dec 2026).
 *
 * OWNS      the proof that each operations-page file parses as a classic script, carries its module header, is loaded by operations.html in the order
 *           globals -> (the cap files) -> page, and that the page keeps NO inline function. The recorder (toolset/coverage runrec-reduce.cjs loadedOf)
 *           counts a page only when its inline code is a bootstrap (3 functions at most).
 * CALLED BY .github/workflows/ci.yml (the proofs list beside accounts-page-extract) · by hand: this file's own name under node
 * FLOW      read operations.html -> the script tags in order -> each own file: parse, header, declared names -> count the inline functions left
 * CARD      28-platform-and-operations/operations
 * ⚠️ NO BROWSER: the behaviour of the page is e2e/walk-operations.cjs.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').split('\r\n').join('\n');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };

/* the pieces out of line, in the order the page loads them, and a name each declares or calls at file scope */
const PIECES = [['app/operations-page-globals.js', /\bconst CFG\b/], ['app/operations-page.js', /CBFrame\.mount\(/]];
const html = read('operations.html');
const at = (name) => html.indexOf('"/' + name + '"');
check(PIECES.every(([file]) => at(file) > 0), 'operations.html loads every piece: ' + PIECES.map(([file]) => file.slice(4)).join(' '));
check(at(PIECES[0][0]) < at('app/cap-stock.js') && at('app/cap-stock.js') < at(PIECES[1][0]) && at('app/cap-suppliers.js') < at(PIECES[1][0]), 'globals load before the cap files, the page code after them');
for (const [file, shape] of PIECES) {
  const text = read(file);
  let parsed = true;
  try { new vm.Script(text, { filename: file }); } catch (failure) { parsed = false; console.log('    ' + failure.message); }
  check(parsed, file + ' parses as a classic script');
  check(/OWNER\s+cb-operations/.test(text) && /CARD\s+28-platform-and-operations\/operations/.test(text) && /CLASSIC SCRIPT/.test(text), file + ' carries its header (OWNER · CARD · classic script)');
  check(shape.test(text), file + ' holds its code (' + shape + ')');
}
const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((tag) => !/\bsrc\s*=/.test(tag[1]) && tag[2].trim());
const functions = inline.reduce((sum, tag) => sum + (tag[2].match(/\bfunction\b|=>/g) || []).length, 0);
check(functions === 0, 'the inline script left in operations.html declares ' + functions + ' functions (none)');
check(!/function (secOf|paint|signedOutHere)\b/.test(html), 'none of the moved functions is back inline');

console.log(failures ? '\noperations-page-extract: ' + failures + ' FAIL' : '\noperations-page-extract: all ok');
process.exit(failures ? 1 : 0);
