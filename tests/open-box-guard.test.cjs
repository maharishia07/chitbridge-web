'use strict';
/* An opened row is styled by ONE file, public/app/open-box.js (CBOpenBox). No page of Accounts styles one itself: a new rule of that kind in any style sheet or script that accounts.html loads fails here.
   What styled an opened row before the helper stood is written below. The list only shrinks: a rule that is gone must be struck from it. Run: node tests/open-box-guard.test.cjs */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC = path.join(__dirname, '..', 'public');
const HELPER = 'app/open-box.js';
/* a selector that names an opened row: an opened-state class, the next level under a row, or a row or line that says aria-expanded */
const OPENED = /\.tac-open\b|-open\b|-next\b|-detail\b|-drill|\.open\b|\btr\.o\b|(?:row|\btr\b|\.ln?\b|line)[\w-]*(?:\.[\w-]+)*\[aria-expanded/;
/* a declaration that gives it a look of its own */
const BOXED = /(?:^|;)\s*(?:background|border(?!-collapse|-spacing)|box-shadow|outline)[\w-]*\s*:/;

/* some of these are not rows (a phone menu, a tab, a bar's chip): their names look like it, so they are written down too */
const WRITTEN = [
  'app/accounts-page.css :: .bks-lines .bd-row.bd-is-open',
  'app/bank-hub.css :: .bht-tab.on .bht-next',
  'app/bank-hub.css :: .bht-tab .bht-next',
  'app/bank-hub.css :: .bgr-open',
  'app/bank-hub.css :: .bgb-open',
  'app/cap-books-taccount.css :: .tac-open',
  'app/lab-kit.css :: .lab-next',
  'app/list-ctl-css.js :: .cbl .cbl-next',
  'app/list-ctl-css.js :: .cbl .cbl-row[aria-expanded]>.cbl-cell .cbl-tw,.cbl .cbl-row[aria-expanded] .cbl-tw',
  'app/list-ctl-css.js :: .cbl .cbl-row[aria-expanded]:hover',
  'app/list-ctl-css.js :: .cbl .cbl-row[aria-expanded]:hover .cbl-tw',
  'app/phone-menu.css :: body .app .side.mn-open #nav',
  'app/shell.js :: .cbsh-who:hover,.cbsh-hdr.open .cbsh-who',
  'app/shell.js :: .cbsh-hdr.open .cbsh-scrim',
];

/** the style sheets and scripts accounts.html loads, and its own page */
function loaded() {
  const page = require('../e2e/lib/page-text.cjs').pageText('accounts.html');
  const files = [...page.matchAll(/(?:src|href)="\/(app\/[\w.-]+\.(?:js|css))"/g)].map((hit) => hit[1]);
  return ['accounts.html', ...new Set(files)].filter((file) => file !== HELPER && fs.existsSync(path.join(PUBLIC, file)));
}

/** every rule of a file that styles an opened row, as "file :: selector" */
function findings(file, text) {
  const out = [];
  for (const rule of text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}'"`;\n]*(?:"[^"\n]*"\])?[^{}'"`;\n]*)\{([^{}\n]*)\}/g)) {
    const selector = rule[1].trim().replace(/\s+/g, ' ');
    if (OPENED.test(selector) && BOXED.test(rule[2])) out.push(file + ' :: ' + selector);
  }
  return out;
}

const found = [...new Set(loaded().flatMap((file) => findings(file, fs.readFileSync(path.join(PUBLIC, file), 'utf8'))))];
const fresh = found.filter((one) => !WRITTEN.includes(one));
const gone = WRITTEN.filter((one) => !found.includes(one));
assert.deepStrictEqual(fresh, [], 'an opened row is styled by CBOpenBox (public/app/open-box.js), not by the page:\n' + fresh.join('\n'));
assert.deepStrictEqual(gone, [], 'no longer there: strike it from the written list\n' + gone.join('\n'));
assert.strictEqual(findings('x.css', '.zz-row[aria-expanded=true]{background:red}').length, 1, 'the guard sees a new one');
assert.strictEqual(findings('x.css', '.zz .tac-open{border:1px solid}').length, 1, 'and a new one under an old name');
assert.strictEqual(findings('x.css', '.menu-btn[aria-expanded=true]{background:red}').length, 0, 'a button of a dropdown is not an opened row');
console.log('  ok  an opened row is styled by one helper (' + WRITTEN.length + ' older rules still written down)');
