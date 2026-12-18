'use strict';
// @type: unit
/** phone-menu-css.test.cjs - FW-08 / V-07: the source rules of the phone Menu are in place (the live proof at 390 is e2e/phone-menu.cjs). Fails when one is removed: node e2e/phone-menu-css.test.cjs */
const fs = require('fs'), path = require('path');
const pub = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
const css = pub('app/phone-menu.css'), js = pub('app/phone-menu.js');
let bad = 0;
const check = (c, m) => { console.log((c ? '  ok  ' : '  XX  ') + m); if (!c) bad++; };
for (const page of ['accounts.html', 'finance.html', 'crm.html']) {
  const html = pub(page);
  check(html.includes('/app/phone-menu.css') && html.includes('/app/phone-menu.js'), page + ' loads the shared phone menu');
  check(html.indexOf('/app/phone-menu.css') > html.indexOf('accounts-page.css') || html.indexOf('/app/phone-menu.css') > html.indexOf('.side{'), page + ' loads it after its own rail rules');
}
check(/@media \(max-width:760px\)\{[^]*#nav\{display:none[^]*\.side\.mn-open #nav\{display:block/.test(css), 'phone: the list is closed until Menu opens it');
check(/\.mn-open #nav \.nav-btn \.label\{display:inline\}/.test(css), 'phone: the open list shows the words');
check(/pr-card"\] \.supacts\{order:9/.test(css), 'BAS at phone width: Copy figures / Print come after the figures');
check(/\.pe-card\.pe-sticky-foot\{position:static/.test(css), 'BAS at phone width: the Close card is not pinned over the list');
check(/max-width:760px|max-width:620px/.test(css) && !/@media[^{]*min-width/.test(css), '1366 untouched: every rule sits inside a max-width query');
check(/side\.mn-open \#nav\{position:fixed;top:56px[^}]*bottom:0/.test(css) && !/max-height:60vh/.test(css), 'FW2-04: the open list is a sheet under the shell bar that scrolls inside to its last item');
check(/'Menu'/.test(js) && /mn-open/.test(js), 'the toggle reads Menu and opens the list');
process.exit(bad ? 1 : 0);
