'use strict';
// @type: unit
/**
 * one-person-gone.test.cjs - CBOnePerson.goneWords says the one signed-out sentence, and crm, finance and accounts read it from there.
 * OWNS      the proof that goneWords names the other shop (or says the person signed out) and that no page carries the sentence itself
 * CALLED BY .github/workflows/ci.yml · by hand: the file's own name under node
 * FLOW      load one-person-gone.js in a vm with a stand-in shopName -> ask goneWords -> read the three pages' sources for the helper call
 * CARD      12-platform/one-browser-one-shop
 * ⚠️ NO BROWSER.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..', 'public', 'app');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };
const box = { CBOnePerson: { shopName: (o) => (o && o.name) || 'another shop' } };
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(APP, 'one-person-gone.js'), 'utf8'), box);
check(box.CBOnePerson.goneWords({ name: 'Tally Test' }) === 'Signed out — Tally Test opened in another tab.', 'another shop opened here: it is named');
check(box.CBOnePerson.goneWords(null) === 'Signed out — you signed out in another tab.', 'nobody signed in: the person signed out');
for (const f of ['crm-page.js', 'finance-page.js', 'accounts-page-start.js']) {
  const text = fs.readFileSync(path.join(APP, f), 'utf8');
  check(/signedOut\(CBOnePerson\.goneWords\(next\)\)/.test(text) && !/you signed out in another tab/.test(text), f + ' reads the sentence from goneWords');
}
for (const f of ['crm.html', 'finance.html', 'accounts.html']) {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
  check(html.indexOf('/app/one-person.js') > 0 && html.indexOf('/app/one-person-gone.js') > html.indexOf('/app/one-person.js'), f + ' loads one-person-gone.js after one-person.js');
}
console.log(failures ? '\none-person-gone: ' + failures + ' FAIL' : '\none-person-gone: all ok');
process.exit(failures ? 1 : 0);
