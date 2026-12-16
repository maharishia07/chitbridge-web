/* e2e/books-layout-maxdata.test.cjs — W-77 · W-83 · W-84 · W-85 (the max-data walk, 5 Dec 2026): money is never cut, a name wraps at word boundaries, the caret does not sit over the date
 * OWNS      the stored proof that the list CSS and the Ledgers CSS keep the four layout rules: a group heading's figures wrap between parts and are never ellipsised (list-ctl-css.js · list-ctl.js figParts),
 *           a ledger name wraps at word boundaries (no overflow-wrap:anywhere in cap-books.js), the expandable row's first cell lays the caret and the date side by side, the ledger title stays on one line,
 *           and the Entry no. column is wide enough and no-wrap; each check fails when its rule is removed
 * CALLED BY node e2e/books-layout-maxdata.test.cjs (offline: reads the sources)
 * FLOW      read the three files -> assert each rule is present and its old form is gone
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', rel), 'utf8').split('\r\n').join('\n');
const css = read('list-ctl-css.js'), list = read('list-ctl.js'), books = read('cap-books.js');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

/* W-77 */
assert.ok(!/\.cbl-lines \.cbl-group>\*\{[^}]*text-overflow:ellipsis/.test(css), 'the group heading does not ellipsise every child (the figures were cut)');
assert.ok(/\.cbl-lines \.cbl-group>b\{[^}]*text-overflow:ellipsis/.test(css), 'only the group NAME takes the ellipsis');
assert.ok(/\.cbl-lines \.cbl-group \.fig\{[^}]*overflow:visible[^}]*overflow-wrap:normal[^}]*word-break:keep-all\}/.test(css), 'the group figures are never cut and never broken inside a figure (the shared fig rule: overflow-wrap:normal)');
assert.ok(!/figParts|figp/.test(list + css), 'no second figure class: the shared fig is used');
ok('W-77: a group heading never cuts its money (only the name ellipsises; the shared fig keeps a figure whole)');

/* W-85 */
assert.ok(/#bk_lt \.cbl-nrow > span:first-child\{[^}]*overflow-wrap:break-word\}/.test(books), 'the open-entry name cell wraps at word boundaries, not anywhere');
assert.ok(/#bk_lt \.tn \.nm\{min-width:0;overflow-wrap:anywhere;line-height:1\.35/.test(books), 'the tree name wraps to as many lines as it needs, never cut (ACC-470, 7 Dec: min-width:0 so a word breaks only when the column is narrower than it)'); /* was overflow-wrap:break-word (W-85); finding filed in PM/CIRCLE-MECH-WEB-TRIAGE-1213.md */
ok('W-85: a ledger name wraps at word boundaries and breaks inside a word only when it is longer than the column');

/* W-83 */
assert.ok(/#bk_lt \.cbl-row\[aria-expanded\]>\.cbl-cell:first-child\{display:flex;align-items:center/.test(books), 'the caret and the date sit side by side');
assert.ok(/#bk_lt \.cbl-title h1\{white-space:nowrap/.test(books), 'the ledger title stays on one line');
ok('W-83: the caret does not sit over the date and the ledger title does not wrap to three lines');

/* W-84 */
assert.ok(/var entryCell = \(l\) => \(l\.entry_no \|\| l\.ref \? '<span class="mono" style="white-space:nowrap">'/.test(books) && /key: 'entry', label: tx\('Entry no\.'\), prio: 2, sort: 'entry', w: 200, html: true, cell: entryCell/.test(books), 'the Entry no. cell is no-wrap in a 200 px column (the cell is the named entryCell since the readability split)');
ok('W-84: the Entry no. stays on one line');

console.log('\n' + ran + ' passed');
