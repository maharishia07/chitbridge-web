// @guard
/**
 * au4-walk-1204-nav-bas.test.cjs - AU4-06 (AU walk 4 Dec 2026): the Accounts menu listed "BAS" for a shop that is not registered for GST; the screen then said there is no BAS to lodge.
 * The menu entry follows the same fact the api follows (not registered = no return owed): taxNavHid(active) is true for a held "not registered" answer or a return read that says needs 'registration',
 * and false for a registered shop, an unknown answer, or when the return's own view is open (that view keeps its button). Fails when navPaint stops filtering gstclose through taxNavHid, or taxNavHid stops reading both answers.
 * Run (CI only): node tests/au4-walk-1204-nav-bas.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const page = pageText('accounts.html');
let fails = 0;
const t = (name, fn) => { try { fn(); console.log('  ok  ' + name); } catch (e) { fails++; console.log('  FAIL ' + name + ' - ' + e.message); } };

const fnSource = /function taxNavHid\(active\) \{[\s\S]*?\n\}\n/.exec(page);
const hid = (read, active) => {
  /* G1 (981c66fa6, Task-17): the answer is the ONE web reader's, CBTaxReg.known() (app/tax-registration.js): false only for the owner's explicit "not registered", true registered, null unknown */
  const known = read && read.needs === 'registration' ? false : read ? true : null;
  const box = { window: { CBTaxReg: { known: () => known } } };
  vm.runInNewContext(fnSource[0] + '; result = taxNavHid(' + JSON.stringify(active) + ');', box);
  return box.result;
};
t('the function is found in accounts.html', () => assert.ok(fnSource, 'taxNavHid missing'));
t('a return read that says needs registration hides the entry', () => assert.strictEqual(hid({ needs: 'registration' }, 'overview'), true));
t('a registered shop keeps the entry', () => assert.strictEqual(hid({ needs: null }, 'overview'), false));
t('an unknown (return not read yet) keeps the entry', () => assert.strictEqual(hid(null, 'overview'), false));
t('the open return view keeps its own button', () => assert.strictEqual(hid({ needs: 'registration' }, 'gstclose'), false));
t('the menu filters the entry through taxNavHid through the one cap-period reader, with no request of its own', () => {
  assert.ok(/id === 'gstclose' && taxNavHid\(active\)/.test(page), 'navPaint does not filter gstclose');
  assert.ok(/window\.CBTaxReg\.known\(\) === false/.test(page), 'the menu does not ask the one reader (CBTaxReg.known)');
  assert.ok(!/taxNavRead/.test(page), 'the menu makes a request of its own again');
});
t('AU4-02 the sign-off panel calls the unexplained figure unexplained, never a difference', () => {
  const store = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-store.js'), 'utf8');
  assert.ok(!/Bank and books differ by/.test(store), 'the panel says differ again');
  assert.ok(store.indexOf('{amount} unexplained: explain the lines before signing off') > 0);
});
process.exitCode = fails ? 1 : 0;
