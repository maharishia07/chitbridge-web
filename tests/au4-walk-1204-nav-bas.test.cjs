// @guard
/**
 * au4-walk-1204-nav-bas.test.cjs - AU4-06 (AU walk 4 Dec 2026): the Accounts menu listed "BAS" for a shop that is not registered for GST; the screen then said there is no BAS to lodge.
 * The menu entry follows the same fact the api follows (not registered = no return owed): taxNavHid(active) is true for a held "not registered" answer or a return read that says needs 'registration',
 * and false for a registered shop, an unknown answer, or when the return's own view is open (that view keeps its button). Fails when navPaint stops filtering gstclose through taxNavHid, or taxNavHid stops reading both answers.
 * Run (CI only): node tests/au4-walk-1204-nav-bas.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const page = fs.readFileSync(path.join(__dirname, '..', 'public', 'accounts.html'), 'utf8');
let fails = 0;
const t = (name, fn) => { try { fn(); console.log('  ok  ' + name); } catch (e) { fails++; console.log('  FAIL ' + name + ' - ' + e.message); } };

const fnSource = /function taxNavHid\(active\) \{[\s\S]*?\n\}\n/.exec(page);
const hid = (acc, pe, active) => {
  const box = { ACC: acc, peReturnNotRegistered: () => !!(pe.r && pe.r.needs === 'registration') };
  vm.runInNewContext(fnSource[0] + '; result = taxNavHid(' + JSON.stringify(active) + ');', box);
  return box.result;
};
t('the function is found in accounts.html', () => assert.ok(fnSource, 'taxNavHid missing'));
t('a held "not registered" answer hides the return entry', () => assert.strictEqual(hid({ unregistered: true }, { r: null }, 'overview'), true));
t('a return read that says needs registration hides it too', () => assert.strictEqual(hid({}, { r: { needs: 'registration' } }, 'overview'), true));
t('a registered shop keeps the entry', () => assert.strictEqual(hid({ unregistered: false }, { r: { needs: null } }, 'overview'), false));
t('an unknown answer keeps the entry (not answered is not "not registered")', () => assert.strictEqual(hid({}, { r: null }, 'overview'), false));
t('the open return view keeps its own button', () => assert.strictEqual(hid({ unregistered: true }, { r: { needs: 'registration' } }, 'gstclose'), false));
t('the menu filters the entry through taxNavHid and the setup is read once after the first tab', () => {
  assert.ok(/id === 'gstclose' && taxNavHid\(active\)/.test(page), 'navPaint does not filter gstclose');
  assert.ok(/registered === false/.test(page) && /taxNavRead\(\); \/\* AU4-06/.test(page), 'the held answer is not read');
});
t('AU4-02 the sign-off panel calls the unexplained figure unexplained, never a difference', () => {
  const store = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-store.js'), 'utf8');
  assert.ok(!/Bank and books differ by/.test(store), 'the panel says differ again');
  assert.ok(store.indexOf('{amount} unexplained: explain the lines before signing off') > 0);
});
process.exitCode = fails ? 1 : 0;
