'use strict';
/* A failed sign-off is never silent: the Suspense refusal stands where the press was made; every other failure, and a page without that place, is said in the usual message. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const SUSPENSE = { code: 'BANK_SIGNOFF_SUSPENSE', status: 409, message: '1 line is parked in Suspense, so it cannot be signed off.' };
const DATE = { code: 'DATE_INVALID', status: 400, message: 'A statement cannot end on 2026-12-31: that day has not come.' };
const NETWORK = { message: 'Failed to fetch' };
const NO_LINK = 'No connection — nothing was sent. Try again'; /* the sentence CBAction hands over for a lost connection */
/* the press's own handler, as the page writes it */
const HANDLER = read('cap-bank-store.js').match(/onFail: (\(words, failure\) => [^\n]*?), \/\*/)[1];

/** one failed press on a page with or without the place for the words → { painted, toasted } */
function press(failure, words, withSlot) {
  const seen = { painted: '', toasted: [] };
  const box = {
    module: { exports: {} }, CBBankWords: require('../public/app/bank-words.js'), tx: (text) => text,esc: (text) => String(text), toast: (text) => seen.toasted.push(text), bsuStale() {},
    body: { account: '1500', period_to: '2026-12-31' },
    document: { getElementById: (id) => (withSlot && id === 'bks_out' ? { set innerHTML(html) { seen.painted = html; } } : null) }
  };
  vm.createContext(box);
  vm.runInContext(read('bank-signoff-why.js'), box);
  vm.runInContext(HANDLER, box)(words, failure);
  return seen;
}

test('Suspense: said in place, not said twice', () => {
  const seen = press(SUSPENSE, SUSPENSE.message, true);
  assert.ok(seen.painted.includes('role="alert"') && seen.painted.includes(SUSPENSE.message), seen.painted);
  assert.deepStrictEqual(seen.toasted, []);
});
test('Suspense on a page without the place: said in the usual message', () => {
  assert.deepStrictEqual(press(SUSPENSE, SUSPENSE.message, false).toasted, [SUSPENSE.message]);
});
for (const [name, failure, words] of [['a refusal of the date', DATE, DATE.message], ['a lost connection', NETWORK, NO_LINK]]) {
  for (const withSlot of [true, false]) {
    test(name + (withSlot ? '' : ', page without the place') + ': said in the usual message', () => {
      const seen = press(failure, words, withSlot);
      assert.deepStrictEqual(seen.toasted, [words]);
      assert.strictEqual(seen.painted, '');
    });
  }
}
