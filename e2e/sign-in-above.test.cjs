'use strict';
// @type: unit
/**
 * sign-in-above.test.cjs - signInAbove paints the one signed-out pane through emptyState and keeps each page's own data-testid and words.
 * OWNS      the proof that the helper wraps emptyState in a box carrying the testid, says "Sign in above" (or the words given), and that the pages call it
 * CALLED BY .github/workflows/ci.yml · by hand: this file's own name under node
 * FLOW      load helpers.js emptyState and sign-in-above.js in a vm -> paint a host -> read its html -> read the pages that call the helper
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/ux-copy
 * ⚠️ NO BROWSER.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..', 'public', 'app');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };
const helpers = fs.readFileSync(path.join(APP, 'helpers.js'), 'utf8');
const at = helpers.indexOf('function emptyState(');
const box = { esc: (s) => String(s) };
box.window = box;   /* the page's global object, as in a browser: no tx here, so the words stand as given */
vm.createContext(box);
vm.runInContext(helpers.slice(at, helpers.indexOf('\nfunction loader(', at)) + '\n' + fs.readFileSync(path.join(APP, 'sign-in-above.js'), 'utf8'), box);
const host = { innerHTML: '' };
box.signInAbove(host, 'ops-signin');
check(/^<div data-testid="ops-signin"><div class="empty">/.test(host.innerHTML) && /<div class="t">Sign in above<\/div>/.test(host.innerHTML), 'the pane carries the page testid and says Sign in above');
box.signInAbove(host, 'emp-signin', 'Sign in first');
check(/data-testid="emp-signin"/.test(host.innerHTML) && /<div class="t">Sign in first<\/div>/.test(host.innerHTML), 'other words (the till embed) keep their testid');
const callers = { 'operations-page.js': 'ops-signin', 'employees-page.js': 'emp-signin', 'network-page.js': 'nw-signin', 'catalogue-page.js': 'cat-signin' };
for (const [file, id] of Object.entries(callers)) {
  const text = fs.readFileSync(path.join(APP, file), 'utf8');
  check(text.includes("signInAbove(host, '" + id + "'") && !/class="empty"/.test(text), file + ' paints its signed-out pane through signInAbove');
}
console.log(failures ? '\nsign-in-above: ' + failures + ' FAIL' : '\nsign-in-above: all ok');
process.exit(failures ? 1 : 0);
