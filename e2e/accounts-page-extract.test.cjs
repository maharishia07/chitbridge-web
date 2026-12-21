'use strict';
// @type: unit
/**
 * accounts-page-extract.test.cjs - the Accounts page's own code moves out of accounts.html into app/accounts-page-*.js, a piece at a time (20 Dec 2026).
 *
 * OWNS      the proof that each accounts-page file parses as a classic script, carries its module header, is loaded by accounts.html in the order
 *           globals -> (the cap files) -> the pieces, and that the page's inline code only shrinks: INLINE_MAX lines of inline script are left, never
 *           more. The recorder (toolset/coverage runrec-reduce.cjs loadedOf) counts a page only when its inline code is a bootstrap (3 functions).
 * CALLED BY .github/workflows/ci.yml (the proofs list beside ui-codes-accounts) · by hand: node e2e/accounts-page-extract.test.cjs
 * FLOW      read accounts.html -> the script tags in order -> each own file: parse, header, declared functions -> count the inline lines left
 * CARD      16-finance/cb-accounts
 * ⚠️ NO BROWSER: the behaviour of the page is the Accounts walks (e2e/cb-accounts.cjs, e2e/circle-tour-cov.cjs).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').split('\r\n').join('\n');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };

/* the pieces out of line so far, in the order the page loads them; and the inline script lines still left (each PR lowers it) */
const PIECES = [['app/accounts-page-globals.js', 'CFG'], ['app/accounts-page-chrome.js', 'whoPaint'], ['app/accounts-page-views.js', 'chrome'], ['app/accounts-page-states.js', 'card'], ['app/accounts-page-start.js', 'start']];
const INLINE_MAX = 6;

const html = read('accounts.html');
const tags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
const at = (name) => html.indexOf('"/' + name + '"');
check(PIECES.every(([file]) => at(file) > 0), 'accounts.html loads every piece: ' + PIECES.map(([file]) => file.slice(4)).join(' '));
check(at(PIECES[0][0]) > 0 && at(PIECES[0][0]) < at('app/core.js'), 'accounts-page-globals.js loads before core.js (the files below read EP and CFG when they load)');
check(PIECES.every((piece, i) => i === 0 || at(piece[0]) > at(PIECES[i - 1][0])), 'the pieces load in order');
for (const [file, name] of PIECES) {
  const text = read(file);
  let parsed = true;
  try { new vm.Script(text, { filename: file }); } catch (failure) { parsed = false; console.log('    ' + failure.message); }
  check(parsed, file + ' parses as a classic script');
  check(/OWNER\s+cb-accounting/.test(text) && /CARD\s+16-finance\/cb-accounts/.test(text) && /CLASSIC SCRIPT/.test(text), file + ' carries its header (OWNER · CARD · classic script)');
  check(new RegExp('\\b(?:function ' + name + '|(?:const|let) ' + name + ')\\b').test(text), file + ' declares ' + name + ' at file scope');
}
const inline = tags.filter((tag) => !/\bsrc\s*=/.test(tag[1]) && tag[2].trim());
const inlineLines = inline.reduce((sum, tag) => sum + tag[2].split('\n').length, 0);
check(inlineLines <= INLINE_MAX, 'the inline script left in accounts.html is ' + inlineLines + ' lines (at most ' + INLINE_MAX + ')');
check(!/function (railFit|whoPaint|navPaint|closeModal|chrome|show|accTodo|cardLabels|hashPageOf|card|signedOut|start|offCard|showFirstTab)\b/.test(html), "none of the moved functions is back inline");

console.log(failures ? '\naccounts-page-extract: ' + failures + ' FAIL' : '\naccounts-page-extract: all ok');
process.exit(failures ? 1 : 0);
