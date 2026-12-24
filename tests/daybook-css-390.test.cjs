'use strict';
/* Day book at 390 (the owner 10 Dec 2026, "the leaders' mobile list toolbars"): the stylesheet keeps what the shots proved: nothing in the toolbar slot wraps (the list's chip rule lets a chip wrap its words),
   the no-file note shares a row with the Needs you pill, the search has a full row (the hint "Search party, bill, amount" is read whole), Words rows breathe (12px), and the expand arrow sits beside the date, not over it.
   Run: node tests/daybook-css-390.test.cjs */
const fs = require('fs'), assert = require('assert');
const css = fs.readFileSync(__dirname + '/../public/app/cap-daybook.css', 'utf8').replace(/\r\n/g, '\n');
const phone = css.slice(css.lastIndexOf('@media (max-width: 700px) {'));
assert(/\.cbl-slot > \* \{ white-space: nowrap; flex: 0 0 auto; \}/.test(phone), 'nothing in the toolbar slot wraps (+ Entry stays one word)');
assert(!/cbl-lline \{ flex-wrap: nowrap/.test(phone), 'the Words line wraps by the list\'s own rule (a nowrap row put the amount under the paperclip)');
assert(/\.cbl-lrec \{ padding-top: 12px; padding-bottom: 12px; \}/.test(phone), 'Words rows have breathing room');
assert(/cbl-cell:first-child \{ display: flex; align-items: center;/.test(css) && !/first-child > \*/.test(css), 'the expand arrow and the date share a line (flex, centred)');
assert(/cbl-slot \{ flex: 0 0 auto; margin-inline-start: auto/.test(phone), 'the period picker, the arrows and + Entry share one band');
assert(/db-amounts-in"\] \{ display: none/.test(phone), 'amounts in {currency} is dropped at 390 (one currency)');
assert(/\.cbl-search \{ position: relative; flex: 0 0 64px/.test(phone) && /cbl-search:focus-within \{ position: static; overflow: visible/.test(phone) && /cbl-search:focus-within input \{ position: absolute; inset: 0/.test(phone), 'search is an icon that opens on focus, drawn over the tools row so the list does not jump (CC-1, UX-251)');
assert(/data-cbl-pop="filt"\]::before \{ content/.test(phone), 'Filters and View are icons');
assert(/\.cbl-needs-quiet \{ flex: 1 1 80px[^}]*normal/.test(phone), 'the no-file note shares the Filters band and wraps to two lines');
assert(/\.cbl-tw \{ width: 20px; min-width: 20px !important/.test(phone), 'the expand arrow is small');
const shell = fs.readFileSync(__dirname + '/../public/app/shell.js', 'utf8');
const narrow = (shell.match(/@container \(max-width:600px\)\{[^']*'/) || [''])[0], name = (narrow.match(/\.cbsh-who b\{[^}]*\}/) || [''])[0];
/* FW24-D05 (25 Dec) replaces the YE-F-15 one-line pin: a name that needs two lines takes two whole-word lines (it was cut to "Harb…") */
assert(/white-space:normal/.test(name) && !/overflow-wrap:anywhere|word-break:break-all/.test(name), 'in a narrow bar a shop name that needs two lines shows on two whole-word lines');
/* a name that would need three lines or more is clamped at two with an ellipsis, so it can never overflow the 52px bar; the button title keeps the whole name (asserted below) */
assert(/display:-webkit-box/.test(name) && /-webkit-box-orient:vertical/.test(name) && /-webkit-line-clamp:2[;}]/.test(name) && /overflow:hidden/.test(name), 'a three-line shop name is clamped to two lines');
assert(/who\.title = S\.headerWhy \|\| shopName\(\)/.test(shell), 'the full name stays in the title');
console.log('daybook-css-390: ok');
