'use strict';
/* Day book at 390 (Athi 10 Dec 2026, "the leaders' mobile list toolbars"): the stylesheet keeps what the shots proved: nothing in the toolbar slot wraps (the list's chip rule lets a chip wrap its words),
   the no-file note shares a row with the Needs you pill, the search has a full row (the hint "Search party, bill, amount" is read whole), Words rows breathe (12px), and the expand arrow sits beside the date, not over it.
   Run: node tests/daybook-css-390.test.cjs */
const fs = require('fs'), assert = require('assert');
const css = fs.readFileSync(__dirname + '/../public/app/cap-daybook.css', 'utf8').replace(/\r\n/g, '\n');
const phone = css.slice(css.lastIndexOf('@media (max-width: 700px) {'));
assert(/\.cbl-slot > \* \{ white-space: nowrap; flex: 0 0 auto; \}/.test(phone), 'nothing in the toolbar slot wraps (+ Entry stays one word)');
assert(/\.cbl-needs-quiet \{[^}]*flex: 1 1 100%[^}]*nowrap/.test(phone), 'the no-file note has its own thin line and gives way with an ellipsis');
assert(/\.cbl-tools \.cbl-search \{ flex: 1 1 100%; order: 5/.test(phone), 'the search has a full row (the hint "Search party, bill, amount" is read whole)');
assert(!/cbl-lline \{ flex-wrap: nowrap/.test(phone), 'the Words line wraps by the list\'s own rule (a nowrap row put the amount under the paperclip)');
assert(/\.cbl-lrec \{ padding-top: 12px; padding-bottom: 12px; \}/.test(phone), 'Words rows have breathing room');
assert(/cbl-cell:first-child \{ display: flex; align-items: center;/.test(css) && !/first-child > \*/.test(css), 'the expand arrow and the date share a line (flex, centred)');
console.log('daybook-css-390: ok');
