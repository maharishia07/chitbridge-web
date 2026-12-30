/* bank-rules-page-said.test.cjs - Bank rules: a change the book did not take is said and never looks saved; a 403 is said in the server's own words.
 * The product files public/app/cap-bank-rules.js and cap-bank-rules-page.js are run with plain stand-ins for the page around them; every request fails.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REFUSAL = 'Only the owner and the accountant change the bank rules.';
const offline = () => new TypeError('Failed to fetch');
const refused = () => Object.assign(new Error('refused'), { status: 403, data: { message: REFUSAL } });

/** the two files over a page whose every request fails with `failure()` → what the person was told, and what was drawn */
function page(failure) {
  const seen = { toasts: [], drawn: 0, readFailed: null };
  const box = {
    console, tx: (words) => words, esc: (value) => String(value), bkQuiet() {}, cbRefusalSaid: (_, words) => words,
    toast: (words) => seen.toasts.push(words), closeModal() {}, BK: { tab: 'bankrules' }, BANK_PAGE: {}, bkbReadOnly: () => false,
    CBShell: { readFailed: (_, options) => (seen.readFailed = options) },
    api: async () => { throw failure(); },
    document: { getElementById: () => { seen.drawn += 1; return null; }, querySelectorAll: () => [] } /* no window is open: a refusal has nothing to clear */
  };
  box.window = box;
  vm.createContext(box);
  for (const file of ['cap-bank-rules.js', 'cap-bank-rules-page.js', 'cap-bank-written-rules.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/app', file), 'utf8'), box, { filename: file });
  vm.runInContext("BANK_RULES.server = true; BANK_RULES.rows = [{ side: 'out', key: 'sms alert', on: true }]", box);
  return { seen, run: (code) => vm.runInContext(code, box) };
}

test('switching a taught answer off with a broken connection is said, and the page is not drawn as if it were off', async () => {
  const { seen, run } = page(offline);
  await run('bkpLearnedSwitch(0)');
  assert.deepStrictEqual(seen.toasts, ['The book could not keep this rule.']);
  assert.strictEqual(seen.drawn, 0);
});
test('deleting a taught answer with a broken connection is said', async () => {
  const { seen, run } = page(offline);
  await run('bkpLearnedForget(0)');
  assert.deepStrictEqual(seen.toasts, ['The book could not keep this rule.']);
});
test('a refused change says the server\'s own words, for a taught answer and for a written rule', async () => {
  const { seen, run } = page(refused);
  await run('bkpLearnedSwitch(0)');
  await run("bkwSend({ act: 'off', id: 'r1' })");
  assert.deepStrictEqual(seen.toasts, [REFUSAL, REFUSAL]);
});
test('a send that is not made does not repeat an earlier refusal', async () => {
  const { seen, run } = page(refused);
  await run('bkpLearnedSwitch(0)');
  run('BANK_RULES.server = false'); /* the book answered that it keeps no rules */
  await run('bkpLearnedSwitch(0)');
  assert.deepStrictEqual(seen.toasts, [REFUSAL, 'The book could not keep this rule.']);
});
test('a refused read of the accounts says the server\'s own words', async () => {
  const { seen, run } = page(refused);
  await run('bkpView({ firstChild: null })');
  assert.strictEqual(seen.readFailed.status, 403);
  assert.strictEqual(seen.readFailed.detail, REFUSAL);
});
