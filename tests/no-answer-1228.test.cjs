/* no-answer-1228.test.cjs - a write that got no answer is never said as "not done" (28 Dec 2026, brutal page run): the ONE question is noAnswer in helpers.js.
 * It stands in helpers.js, which every page loads (30 Dec: network.html has no core.js).
 * HAND CASES:no status, 500, 409 IDEMPOTENCY_IN_PROGRESS = no answer; 400, 401, 404 = answers; a press known offline before sending = an answer (nothing left). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..', 'public', 'app');
const read = (name) => fs.readFileSync(path.join(APP, name), 'utf8');
const SENTENCE = 'No answer came. It may already be done: look at the list before you press again.';

/** the function `name` of a file: written on one line, or from its first line to the closing brace at the same indent */
function grab(source, name) {
  const found = source.match(new RegExp('\\n[ ]*function ' + name + '\\([^\\n]*\\}[ ]*(?=\\n)')) || source.match(new RegExp('(^|\\n)([ ]*)function ' + name + '\\([\\s\\S]*?\\n\\2}'));
  assert.ok(found, name + ' not found');
  return found[0];
}
function core() {
  const source = read('helpers.js');
  const box = { tx: (words) => words };
  vm.createContext(box);
  const line = source.match(/\nconst NO_ANSWER_SENTENCE = [^\n]*/);
  assert.ok(line, 'the sentence is not in helpers.js');
  vm.runInContext(line[0] + grab(source, 'noAnswer') + grab(source, 'noAnswerWords'), box);
  return box;
}

test('what counts as no answer', () => {
  const box = core();
  for (const failure of [{ message: 'Failed to fetch' }, { status: 500 }, { status: 409, code: 'IDEMPOTENCY_IN_PROGRESS' }]) assert.strictEqual(box.noAnswer(failure), true, JSON.stringify(failure));
  for (const failure of [{ status: 400 }, { status: 401 }, { status: 404 }, { unsent: true }, null]) assert.strictEqual(box.noAnswer(failure), false, JSON.stringify(failure));
  assert.strictEqual(box.noAnswerWords(), SENTENCE);
});

test('the shared action words never say nothing was sent without knowing', () => {
  const box = core();
  const shell = read('accounts-shell.js');
  vm.runInContext(shell.match(/\n[ ]*const failureText = [^\n]*/)[0] + shell.match(/\n[ ]*const sendUnknown = [^\n]*/)[0] + grab(shell, 'actWords') + grab(shell, 'refusalWords'), box);
  assert.strictEqual(box.actWords({ message: 'Failed to fetch' }, 'x'), SENTENCE);
  assert.strictEqual(box.actWords({ message: "You're offline", unsent: true }, 'x'), 'No connection — nothing was sent. Try again');
});

test('one definition: no other file of the app defines noAnswer', () => {
  const copies = fs.readdirSync(APP).filter((name) => name.endsWith('.js') && /function noAnswer\s*\(|\b(const|let|var) noAnswer\s*=/.test(read(name)));
  assert.deepStrictEqual(copies, ['helpers.js']);
});

test('the journals list sends a second time only with a once-only key, and then the same one', async () => {
  const sent = [];
  const box = { token: () => 'seat', words: (words) => words, root: { CB_API: '', navigator: { onLine: true }, fetch: (address, options) => { sent.push(options.headers['Idempotency-Key']); return Promise.reject(new TypeError('Failed to fetch')); } } };
  vm.createContext(box);
  vm.runInContext(grab(read('books-journals-all.js'), 'write'), box);
  const client = { entity_id: 'shop' };
  await assert.rejects(box.write({ client }, 'POST', '/1/send', {}));
  assert.deepStrictEqual(sent.splice(0), [undefined], 'no key, one send');
  await assert.rejects(box.write({ client, draft_id: 'd1' }, 'POST', '/drafts/d1/send', {}));
  assert.deepStrictEqual(sent.splice(0), ['jn-d1-POST', 'jn-d1-POST'], 'a key: one more send, under the same key');
});

test('the sign-off line does not say "not signed off" when no answer came', () => {
  const box = core();
  Object.assign(box, { CBBankWords: require('../public/app/bank-words.js'), bksE: (words) => String(words),bankStoreState: { view: { acct: '1500', to: '2026-10-31' } }, bankStorePaintLine() {}, toast() {}, module: { exports: {} } });
  const other = read('bank-signoff-other.js');
  vm.runInContext(grab(other, 'bankRefusedHtml') + grab(other, 'bankSignRefused'), box);
  const body = { account: '1500', period_to: '2026-10-31' };
  box.bankSignRefused(null, body, 'x', { message: 'Failed to fetch' });
  assert.ok(!/not signed off/.test(box.bankRefusedHtml()) && box.bankRefusedHtml().includes(SENTENCE), box.bankRefusedHtml());
  box.bankSignRefused(null, body, 'x', { status: 400, message: 'That day has not come.' });
  assert.ok(/This month was not signed off\./.test(box.bankRefusedHtml()), box.bankRefusedHtml());
});
