/* e2e/host-go-hook.test.cjs — a 401 REACHES THE PAGE'S OWN SIGN-IN CARD (1219 review, 15 Dec 2026). Offline: no browser, no server.
 * OWNS      the one rule: core.js api() answers a 401 with the host's go('#/login') hook (typeof go === 'function'); each small page that draws its own sign-in card
 *           (accounts.html, finance.html, crm.html) must hold that hook under the name `go` (a function declaration or window.go =) and the hook must reach the page's own sign-in card.
 * CALLED BY by hand and CI (the offline unit step); red before the "unused go" rename was undone on finance.html and crm.html.
 * FLOW      read core.js ──▶ it calls go('#/login') ──▶ read each page ──▶ `go` is declared or assigned ──▶ and it reaches signedOut / showSignInAgain (the page's sign-in card)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 */
'use strict';
const fs = require('fs');
const path = require('path');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
let bad = 0;
const check = (ok, words) => { console.log((ok ? '  ok  ' : '  FAIL ') + words); if (!ok) bad++; };

check(/typeof go === 'function'\)?\s*\)?\s*go\('#\/login'\)|typeof go === 'function'\) go\('#\/login'\)/.test(read('public/app/core.js')), "core.js still answers a 401 with go('#/login')");
const CARD_OF = { 'public/accounts.html': /signedOut|CBSignin|signin/i, 'public/finance.html': /signedOut/, 'public/crm.html': /signedOut/ };
for (const page of Object.keys(CARD_OF)) {
  const text = read(/crm|finance/.test(page) ? 'public/app/' + page.slice(7, -5) + '-page-globals.js' : page);   /* the host hook of crm.html and finance.html moved to app/<page>-page-globals.js (20 Dec) */
  const hook = /\bfunction go\s*\(/.exec(text) || /\bwindow\.go\s*=\s*(\w+)/.exec(text);
  check(!!hook, page + ': the host hook is named go');
  if (!hook) continue;
  const target = hook[1] || 'go';
  const at = text.indexOf(hook[1] ? 'function ' + target : 'function go');
  const body = at >= 0 ? text.slice(at + 20, at + 400) : ''; /* after the function's own name */
  check(CARD_OF[page].test(body), page + ': go(' + target + ') reaches the page\'s own sign-in card');
}
console.log(bad ? bad + ' failed' : 'all passed');
process.exit(bad ? 1 : 0);
