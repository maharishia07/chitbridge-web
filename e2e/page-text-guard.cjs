'use strict';
/**
 * page-text-guard.cjs - a test or guard reads a small app's page through the ONE helper (e2e/lib/page-text.cjs), never straight from the html.
 *
 * OWNS      the rule "no direct read of crm · finance · accounts · settings · operations · employees · network · catalogue .html in e2e/ or the unit tests":
 *           those pages' inline code moves to app/<page>-page*.js, so a reader that opens the html alone loses code on the day it moves (web #1358 broke
 *           seven guards one CI round at a time). A line that names one of those pages in a read call must call pageText( on the same line.
 * CALLED BY .github/workflows/ci.yml (the guards list) · by hand: node e2e/page-text-guard.cjs
 * FLOW      every e2e/*.cjs, e2e/lib/*.cjs and unit-test line -> a read call + a page name + no pageText( -> a failure naming file:line
 * CARD      qa/readability-guard
 * FAILS WHEN  a reader opens one of those pages with fs.readFileSync / read / rd / pub / src and no pageText on the line. Fix: pageText('<page>.html').
 */
const fs = require('fs'), path = require('path');
const PAGES = '(?:' + require('./lib/page-text.cjs').OWN_PAGES.join('|') + ')';   /* the ONE list */
/** a read call whose own arguments name the page, or a path constant for it (const file = 'public/accounts.html'): read('crm.html') · fs.readFileSync(path.join(PUB, 'accounts.html'), 'utf8') */
const DIRECT_READ = new RegExp(`\\b(?:readFileSync|read|rd|pub|src|slurp)\\([^;]*?['"\`/]${PAGES}\\.html['"\`]|=\\s*['"\`]public/${PAGES}\\.html['"\`]\\s*;`);
/** an UPPER-CASE constant holding a page file (PAGE = 'crm.html', ACCOUNTS = 'accounts.html'): whatever reads it reads the html alone */
const PAGE_CONST = new RegExp(`\\b[A-Z][A-Z_]*\\s*=\\s*['"\`](?:public/)?${PAGES}\\.html['"\`]`);
/* the break runners mutate the page FILE on purpose (they write a copy and re-run a walk), so they name the file they change */
const isBreaker = (rel) => /-breaks\.cjs$/.test(rel) || rel === 'e2e/crm-groups-guard.cjs';
/** a reader helper of any name taking the page as its first argument: P('accounts.html'), load('crm.html') (not a browser go / goto / openApp / pageText) */
const HELPER_READ = new RegExp(`(?<![.\\w])(?!go\\b|liftFns\\b|goto\\b|openApp\\b|pageText\\b|hashTo\\b|require\\b|waitForURL\\b)\\w+\\(\\s*['"\`](?:public/)?${PAGES}\\.html['"\`]\\s*[,)]`);
/* read the html alone, on purpose: the two proofs that a page keeps no inline logic, and dup-functions.cjs, which reads a page's script TAGS to build its window */
const SELF = new Set(['e2e/page-text-guard.cjs', 'e2e/lib/page-text.cjs', 'e2e/dup-functions.cjs', 'e2e/crm-page-extract.test.cjs', 'e2e/finance-page-extract.test.cjs', 'e2e/accounts-page-extract.test.cjs', 'e2e/settings-page-extract.test.cjs', 'e2e/page-text.test.cjs']);
/** the offending lines of one file as "file:line text" */
function findDirect(rel, text) {
  const found = [];
  text.split('\n').forEach((line, index) => {
    if (/^\s*(\*|\/\/|\/\*)/.test(line)) return; /* a comment line */
    if ((DIRECT_READ.test(line) || HELPER_READ.test(line) || (PAGE_CONST.test(line) && !isBreaker(rel))) && !/pageText\(/.test(line)) found.push(rel + ':' + (index + 1) + ' ' + line.trim().slice(0, 120));
  });
  return found;
}
/** every offending line under e2e/ and tests/ */
function scan(root) {
  const bad = [];
  for (const dir of ['e2e', 'e2e/lib', 'tests']) {
    const at = path.join(root, dir);
    if (!fs.existsSync(at)) continue;
    for (const name of fs.readdirSync(at).filter((entry) => /\.(cjs|js)$/.test(entry))) {
      const rel = dir + '/' + name;
      if (!SELF.has(rel) && !/-page-extract\.test\.cjs$/.test(rel)) bad.push(...findDirect(rel, fs.readFileSync(path.join(at, name), 'utf8')));
    }
  }
  return bad;
}
module.exports = { scan, findDirect };
if (require.main === module) {
  const bad = scan(path.join(__dirname, '..'));
  bad.forEach((line) => console.log('  FAIL direct page read: ' + line));
  console.log(bad.length ? bad.length + ' direct read(s): use pageText' : 'page-text-guard: every page read goes through pageText');
  process.exit(bad.length ? 1 : 0);
}
