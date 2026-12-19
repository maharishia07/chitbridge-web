/* declutter-ratchet (5 Dec 2026, laneDeclutter2): static, no browser. THE BASE SCREEN KEEPS ONE VIEW MENU, NOT FIVE LOOSE TOOLS.
 * CARD  29-qa-test-tooling-ux-locale-and-design-system/design-system
   The owner, 5 Dec: "reduce the UI clutter by 50% where possible ... if a single screen has too much information, make it a popup".
   The count is the one runner's (toolset/sit-hunt/ui/sweep.cjs --circle --measure, m.clutter.n at 1366: visible buttons, inputs, selects,
   links, chips and text blocks above the fold, dialogs and shell left out). docs/declutter-1205.json holds the ceiling per screen and country.
   Two checks, both fail when undone:
     1. list-ctl.js names the circle pages (finance, crm, settings) in FOLD_PAGES and isNarrowList() reads them (the tools of a searchable list; never the head's notices) -
        undo either and every list on those pages shows Expand all, Grid, Lines, Columns and CSV loose again;
     2. node e2e/declutter-ratchet.cjs --measured <screen-sweep.json> [country]: no screen's count is above its ceiling. The ceilings only fall.
   Run: node e2e/declutter-ratchet.cjs   (the static half, in CI)   ·   node e2e/declutter-ratchet.cjs --measured out.json AU   (a sweep result) */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let fail = 0;
const bad = (m) => { fail++; console.log('FAIL ' + m); }, ok = (m) => console.log('  ok  ' + m);

const ctl = read('public/app/list-ctl.js');
/function isNarrowList\(list\)[\s\S]{0,260}pageFoldsLists\(\)/.test(ctl) ? ok('list-ctl isNarrowList() reads the page fold (tools only)') : bad('list-ctl isNarrowList() no longer reads pageFoldsLists()');
/function foldsHead\(list\)[\s\S]{0,120}\}/.exec(ctl) && !/function foldsHead\(list\)[\s\S]{0,120}pageFoldsLists/.test(ctl) ? ok('the head (figures and notices) never folds on a page rule') : bad('foldsHead() reads the page rule again: notices would fold away');
/var FOLD_PAGES = [^;]*finance\|crm\|settings/.test(ctl) ? ok('list-ctl names the circle pages that fold their lists (finance, crm, settings)') : bad('list-ctl lost FOLD_PAGES (finance, crm, settings): their lists show five loose tools again');

/* W-87: a phone's Balance sheet shows this date only; the compare columns come in on the Compare dates button, never by default */
const books = read('public/app/cap-books.js');
/\.bk-st\.bk-cols3\.bk-cmp-on \.bk-wide\{display:table-cell\}/.test(books) && !/\.bk-st\.bk-cols3 \.bk-wide\{display:table-cell\}/.test(books) ? ok('phone Balance sheet: compare columns only on the button') : bad('phone Balance sheet shows its compare columns by default again (W-87)');
/function bkBsCompare\(/.test(books) && /bs-compare/.test(books) ? ok('the Compare dates button is there') : bad('the Compare dates button is gone');

const ceil = JSON.parse(read('docs/declutter-1205.json'));
const at = process.argv.indexOf('--measured');
if (at > 0) {
  const j = JSON.parse(fs.readFileSync(process.argv[at + 1], 'utf8')), cc = String(process.argv[at + 2] || '').toUpperCase();
  for (const r of Object.values(j.screens || {})) {
    const n = r.v1366 && r.v1366.clutter && r.v1366.clutter.n, max = ceil.screens[r.code] && (ceil.screens[r.code][cc] || ceil.screens[r.code].max);
    if (n == null || max == null) continue;
    n > max ? bad(r.code + ' shows ' + n + ' elements, ceiling ' + max + (cc ? ' (' + cc + ')' : '')) : ok(r.code + ' ' + n + ' <= ' + max);
  }
}
for (const [code, v] of Object.entries(ceil.screens)) if (!(v.max > 0) || v.max > (v.before || Infinity)) bad(code + ': ceiling must be a positive number not above the count it came from (' + v.before + ')');
console.log(fail ? '\n' + fail + ' FAILED' : '\nall ok');
process.exit(fail ? 1 : 0);
