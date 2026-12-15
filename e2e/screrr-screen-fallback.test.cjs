'use strict';
// @type: unit
/**
 * screrr-screen-fallback.test.cjs - QA-201 (14 Dec 2026): the failure card names the screen where the action failed even when the caller passes none.
 *
 * OWNS      helpers.js scrErr: data-cb-screen = e.screen, else the 4th argument, else screenCode() (the screen open now), else no attribute. A caller that passes its own screen still wins.
 * CALLED BY ci.yml (the unit checks)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const make = (screenCode) => {
  const sandbox = { console, setTimeout, clearTimeout, tx: (s) => s, txf: (s) => s, UI: {}, document: { getElementById: () => null } };
  if (screenCode !== undefined) sandbox.screenCode = screenCode;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'helpers.js'), 'utf8') + '\nthis.__scrErr = scrErr;', sandbox, { filename: 'helpers.js' });
  return sandbox.__scrErr;
};
const err = { code: 'X_TEST', message: 'It did not work.' };
const withOpen = make(() => 'BKS014');
assert.ok(/data-cb-screen="BKS014"/.test(withOpen(err, 'the list')), 'no screen passed: the open screen is named');
assert.ok(/data-cb-screen="cap-own"/.test(withOpen(err, 'the list', '', 'cap-own')), 'a call passing its own screen wins over the open screen');
assert.ok(/data-cb-screen="E_SCREEN"/.test(withOpen({ code: 'X_TEST', message: 'm', screen: 'E_SCREEN' }, 'the list', '', 'cap-own')), 'e.screen wins over both');
assert.ok(!/data-cb-screen/.test(make(() => null)(err, 'x')), 'no open screen: no attribute (never a guess)');
assert.ok(!/data-cb-screen/.test(make()(err, 'x')), 'a page with no screenCode: no attribute, no throw');
console.log('screrr-screen-fallback: 5 checks ok');
