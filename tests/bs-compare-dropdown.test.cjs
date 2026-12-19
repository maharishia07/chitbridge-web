'use strict';
/* W6-19 (the owner 6 Dec: options are dropdowns everywhere): the Balance sheet's "Compare dates" is a dropdown (This date only / Compare dates), not a toggle button; the choice shows or hides the month-ago and year-ago columns.
   Run: node tests/bs-compare-dropdown.test.cjs */
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../public/app/cap-books.js', 'utf8');
const control = src.slice(src.indexOf('function bkBsCompareButton'), src.indexOf('/** a phone shows the Balance sheet'));
assert(/<select data-cbsid="CMP041-S01"/.test(control) && /data-testid="bs-compare"/.test(control), 'a select with the closed set\'s code');
assert(!/<button/.test(control), 'no toggle button any more');
assert(/<option value="on">/.test(control) && /<option value="off">/.test(control), 'two choices');
assert(/classList\.toggle\('bk-cmp-on', pick\.value === 'on'\)/.test(src), 'the pick sets the compare class from its value, never flips blindly');
assert(!/\.bk-cmp-btn\{display:none/.test(src) && /bk-cmp-off th:nth-child\(n\+3\)/.test(src), 'W6-19 (10 Dec shot): the dropdown shows at every width and This date only hides the compared columns');
console.log('  ok  Balance sheet: Compare is a dropdown');
