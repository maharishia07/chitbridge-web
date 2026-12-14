'use strict';
/* BANK-UNDO-1 (functional half): the Reverse press on an entry (the Day book row, and the bank-posted entries are reversed here) must not send a reason the person never typed.
   Walk 14 Dec (Fable row 40): Reverse with the Reason box EMPTY was accepted ("Reversed from the Day book" was filled in by the page). The server already refuses an empty reason (api lib/books.js reverseEntry: "A reversal needs a reason.").
   Hand: empty or blank reason -> NO call to POST /entries/:id/reverse, a sentence says a reason is needed, and the question opens again; "Duplicate sale" -> one call with reason "Duplicate sale".
   Run: node tests/bank-undo-1-reverse-needs-reason.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../public/app/cap-entry.js', 'utf8');
const from = src.indexOf('function enReverseBody('), end = src.indexOf('function enReverse(', from), to = src.indexOf('\n}\n', end) + 3; /* the body, the send and the question: three small functions in a row */
assert(from > 0 && to > from, 'enReverse is found');
const calls = [], toasts = [], asked = [];
const ctx = {
  EN: { rev: {}, why: '' }, esc: (text) => String(text), tx: (text) => text, txf: (text) => text, bkRef: () => 'ref-1',
  confirmAsk: (title, body, label, onOk) => asked.push({ title, onOk }),
  bkOnce: (key, x, run) => run(), toast: (text) => toasts.push(text), bkWhy: () => 'failed', enReverseHeld: () => false, enClose: () => {},
  api: async (name, args) => { calls.push({ name, args }); return { entry_no: 'MJ/2' }; }
};
vm.createContext(ctx);
vm.runInContext(src.slice(from, to) + '\nthis.enReverse = enReverse;', ctx);
(async () => {
  ctx.enReverse('e1', 'MJ/1', false);
  assert.strictEqual(asked.length, 1, 'the question opens');
  ctx.EN.why = '   ';
  await asked[0].onOk();
  assert.strictEqual(calls.length, 0, 'a blank reason sends nothing to the server');
  assert(toasts.some((text) => /reason/i.test(text)), 'a sentence says a reason is needed: ' + toasts);
  assert.strictEqual(asked.length, 2, 'the question opens again');
  ctx.EN.why = 'Duplicate sale';
  await asked[1].onOk();
  assert.strictEqual(calls.length, 1, 'a typed reason is sent once');
  assert.strictEqual(calls[0].args.body.reason, 'Duplicate sale');
  console.log('  ok  Reverse needs a typed reason: blank refused in words, typed reason sent');
})().catch((failure) => { console.error(failure); process.exit(1); });
