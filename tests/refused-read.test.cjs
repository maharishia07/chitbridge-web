/* refused-read.test.cjs - a refused read says the server's reason: its own sentence for a refusal, the "access ended" words only when access ended,
 * the network line when nothing answered; and an opening that could not be read is not offered as if there were none. The functions are lifted from the page's files. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const source = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8').replace(/\r\n/g, '\n');
/** one function's text, from its first line to the brace at its own indent */
const lift = (text, name, indent) => {
  const at = text.indexOf('\n' + indent + 'function ' + name + '(');
  if (at < 0) return '';
  return text.slice(at, text.indexOf('\n' + indent + '}\n', at) + indent.length + 3);
};
const build = (bodies, stand, out) => new Function(...Object.keys(stand), bodies.join('\n') + '\nreturn { ' + out.join(', ') + ' };')(...Object.values(stand));
const why = build([lift(source('cap-books.js'), 'bkWhy', '')], { tx: (w) => w, friendlyErr: (e) => (e.code ? e.message : 'NETWORK LINE') }, ['bkWhy']).bkWhy;
const tick = () => new Promise((done) => setTimeout(done, 0));

async function opened(failure) {
  const evidence = source('cap-evidence.js');
  const stand = {
    root: { bkWhy: why }, cbRefusalSaid: (e, words) => words, evidenceText: (w) => w,
    EVIDENCE_WORDS: { ended: 'Access to these books has ended.', failed: 'Could not open that file.' }, alive: []
  };
  const page = build([lift(evidence, 'refusedWords', '  '), lift(evidence, 'openFile', '  ')], stand, ['openFile']);
  const out = { textContent: '', setAttribute() {}, removeAttribute() {} };
  await page.openFile({ cfg: { raw: () => Promise.reject(failure) } }, { id: 'f1' }, out);
  return out.textContent;
}
const problem = (status, code, message) => Object.assign(new Error(message), { status, code });

test('a file that is refused says the server\'s sentence', async () => {
  assert.strictEqual(await opened(problem(403, 'COST_BLIND', 'The server\'s own sentence.')), 'The server\'s own sentence.');
});
test('ended access keeps its own words', async () => {
  assert.strictEqual(await opened(problem(403, 'BOOKS_GRANT_ENDED', 'Ended.')), 'Access to these books has ended.');
});
test('a failed network says the network line', async () => {
  assert.strictEqual(await opened(new TypeError('Failed to fetch')), 'NETWORK LINE');
});

test('an opening that could not be read is said with the server\'s reason, and none is offered', async () => {
  const said = [];
  const file = source('cap-bank-opening.js');
  const stand = {
    BANK_PAGE: { curKey: 'k', openingSavedKey: null, parsed: { from: '2026-11-01', lines: [] }, acct: '1000' },
    api: () => Promise.reject(problem(403, 'COST_BLIND', 'The server\'s own sentence.')),
    bkQuiet() {}, toast: (words) => said.push(words), cbRefusalSaid: (e, words) => words, bkWhy: why, tx: (w) => w,
    booksStartOf: () => '2026-11-01', bkToday: () => '2026-12-28', bkbAcctCur: () => 'AUD', bkbFig: String, bkDate: String, bankBeforeStart: () => ({ count: 0 }),
    CBBankOpening: { offerOf: () => ({ minor: 100, date: '2026-11-01' }), offerNeedsCurrency: () => false }
  };
  const page = build([lift(file, 'bankOpeningSaved', ''), lift(file, 'bankOpeningOffer', '')], stand, ['bankOpeningSaved', 'bankOpeningOffer']);
  page.bankOpeningSaved();
  await tick();
  assert.deepStrictEqual(said, ['The server\'s own sentence.']);
  assert.strictEqual(page.bankOpeningOffer(100, 0).offer, null);
});

test('the year end and the two rail reads say the server\'s reason too', () => {
  assert.ok(source('cap-period.js').includes('problem.status === 403 && problem.code !== \'COST_BLIND\''), 'this refusal goes to the box that says the server\'s sentence');
  assert.strictEqual((source('cap-bank.js').match(/toast\(cbRefusalSaid\(failure, bkWhy\(failure\)\)\)/g) || []).length, 2);
});
