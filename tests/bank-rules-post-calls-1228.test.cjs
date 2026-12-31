'use strict';
// @type: unit
/**
 * bank-rules-post-calls-1228.test.cjs - a statement with more than 200 lines for the rules sends them all, 200 to a call, and says how many (28 Dec 2026).
 * OWNS      (1) further calls of at most 200; (2) a refused call stops the sending; (3) what was sent, posted and waiting is said, and what was posted is read again.
 * CALLED BY node tests/bank-rules-post-calls-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const file = path.join(__dirname, '..', 'public', 'app', 'cap-bank-rules-post.js');
vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
vm.runInThisContext(fs.readFileSync(path.join(path.dirname(file), 'cap-bank-rules-said.js'), 'utf8'));
/* the one door to the Bank view's state, the real line of cap-bank-sheet.js: a stand that writes its own would not see the door move */
vm.runInThisContext(fs.readFileSync(path.join(path.dirname(file), 'cap-bank-sheet.js'), 'utf8').match(/^const bkshBook = .*$/m)[0]);

const lines = Array.from({ length: 450 }, (all, at) => ({ i: at, date: '2027-01-05', debit_minor: 100 + at, narration: 'x', ref: '' }));
const refs = lines.map((line) => 'bank:' + line.i);
let calls, said, toasts, reads, refuseAt;
globalThis.tx = (text) => text;
globalThis.txf = (text, params) => String(text).replace(/\{(\w+)\}/g, (all, name) => params[name]);
globalThis.esc = (text) => String(text);
globalThis.bkDate = (day) => day;
globalThis.bkCur = () => 'AUD';
globalThis.bkshRefAccount = () => '1500';
globalThis.bkbReadOnly = () => false;
globalThis.bkQuiet = () => false;
globalThis.cbRefusalSaid = (failure, words) => words;
globalThis.toast = (words) => toasts.push(words);
globalThis.BANK_RULES = { posting: true, conditions: [{ on: true, posts: {} }] };
globalThis.BANK_PAGE = { parsed: { lines }, m: { unmatched_stmt: lines } };
globalThis.bkshPairing = () => ({ line_refs: refs, posted: {} });
globalThis.bkshNow = () => ({ ctl: null }); /* the counts after the run ask the sheet; this stand has none */
globalThis.bkrsShow = async () => {}; /* the box over the page is a screen: the walk reads it */
globalThis.document = {
  getElementById: (id) => (id === 'bk_out' ? { parentNode: { insertBefore: (note) => { said = note.innerHTML; } } } : null),
  createElement: () => ({ setAttribute() {} })
};
globalThis.bkrpReadAgain = async () => { reads += 1; };
globalThis.api = async (key, { body }) => {
  calls.push(body.lines.length);
  if (calls.length === refuseAt) throw Object.assign(new Error('no'), { detail: 'Not now.' });
  return { posted: [{ ref: body.lines[0].ref }], waits: [{ ref: body.lines[1].ref, why: 'Look.' }] };
};
const run = async (refused) => {
  calls = []; said = ''; toasts = []; reads = 0; refuseAt = refused;
  await vm.runInThisContext('bkrpRun')();
};

(async () => {
  await run(0);
  assert.deepStrictEqual(calls, Array(18).fill(25));
  assert.ok(said.includes('Sent 450 of 450 lines: 18 posted, 18 waiting'), said);
  assert.strictEqual(reads, 1);
  console.log('ok  every line is sent, 25 to a call, and the sum is said');

  await run(2);
  assert.deepStrictEqual(calls, [25, 25], 'nothing is sent after a refusal');
  assert.ok(said.includes('Sent 25 of 450 lines: 1 posted, 1 waiting'), said);
  assert.deepStrictEqual(toasts, ['Not now.']);
  assert.strictEqual(reads, 1, 'what the first call posted is read');
  console.log('ok  a refusal stops the sending and is said');

  await run(1);
  assert.deepStrictEqual(calls, [25]);
  assert.ok(said.includes('Sent 0 of 450 lines: 0 posted, 0 waiting'), said);
  assert.strictEqual(reads, 0);
  console.log('ok  refused at once: none sent');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
