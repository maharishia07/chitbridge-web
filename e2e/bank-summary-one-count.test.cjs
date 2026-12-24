'use strict';
// @type: unit
/**
 * bank-summary-one-count.test.cjs - the Bank summary's button and its sentence read ONE count (lane bankfix2-1224, rehearsal 24 Dec 2026).
 *
 * OWNS      the proof that public/app/cap-bank-opening.js bankSummaryButtonHtml words its one button from the count the sentence says (bkbToAnswer, "N of M lines to answer"), never from a second count.
 * HAND CASE the rehearsal's cafe statement of 5 lines after a reversal: 4 lines in the books, 1 line free again (A$33.00) that still holds its answer. The sentence said "0 of 5 lines to answer" and the button
 *           "Answer the 1 line": two counts (lines that need an answer: 0; lines not in the books: 1). Now: 0 need an answer and 1 waits to be added -> "Add 1 line to your books"; Still to explain A$33.00 is that line.
 *           With 2 of 3 lines not in the books and 1 of them answered: 1 needs an answer -> "Answer the 1 line", as the sentence "1 of 3 lines to answer" says.
 *           FAILS WHEN the button counts the lines not in the books (before: "Answer the 1 line" beside "0 of 5 lines to answer").
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-opening.js'), 'utf8');
const cut = source.slice(source.indexOf('function bankSummaryNextWords('), source.indexOf('/** the sentence under the figures is drawn only when'));
assert.ok(cut.includes('function bankSummaryButtonHtml('), 'the two functions are read from the source');
const state = { needs: 0 };
const sandbox = {
  txn: (one, many, count) => (count === 1 ? one : many).replace('{count}', count), tx: (text) => text, bkbE: String,
  bkbToAnswer: () => state.needs, bkbReadOnly: () => false, bkbMayAct: () => true, bkbSeatNoPost: () => false, bankSummaryRecord: () => '', bankBeforeDoorHtml: () => '', bankStoreSignButton: () => '<button>Sign off</button>'
};
const out = vm.runInNewContext(cut + '\n;({ button: bankSummaryButtonHtml })', sandbox);
const words = (html) => html.replace(/<[^>]+>/g, '');

state.needs = 0;
const cafe = out.button({ nil: false }, ['bank:line-33']);
assert.strictEqual(words(cafe), 'Add 1 line to your books', 'the cafe after a reversal: nothing needs an answer, one answered line is not in the books');
assert.ok(cafe.includes('data-testid="bank-summary-answer"') && cafe.includes('onclick="bankTraverseAnswer()"'), 'the same button, the same press: it opens that line, where its Add is');
ok('0 need an answer, 1 waits: the button says Add 1 line, never "Answer the 1 line" beside "0 of 5 lines to answer"');

state.needs = 1;
assert.strictEqual(words(out.button({ nil: false }, ['a', 'b'])), 'Answer the 1 line', '2 lines are not in the books, 1 needs an answer: the button counts what the sentence counts');
state.needs = 3;
assert.strictEqual(words(out.button({ nil: false }, ['a', 'b', 'c'])), 'Answer the 3 lines');
ok('the button counts the lines that need an answer, as the sentence does');

state.needs = 0;
assert.strictEqual(words(out.button({ nil: true }, [])), 'Sign off', 'every line in the books: the sign-off button, as before');
assert.strictEqual(out.button({ nil: false }, []), '', 'nothing to answer or add, not at nil: no button, as before');
ok('with no line left the summary keeps its sign-off');
/* FIN-143: the sign-off counts the lines not in the books; the sentence says both parts of it: still to answer, and answered but waiting for Add */
const root = { esc: String, tx: (text) => text };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-band.js'), 'utf8'), { globalThis: root, window: root });
assert.strictEqual(root.CBBankBand.goWords({ toGo: 1, total: 5, ready: 1 }), '1 of 5 lines to answer. 1 line ready to add.');
assert.strictEqual(root.CBBankBand.goWords({ toGo: 0, total: 5, ready: 2 }), '0 of 5 lines to answer. 2 lines ready to add.');
assert.strictEqual(root.CBBankBand.goWords({ toGo: 2, total: 5, ready: 0 }), '2 of 5 lines to answer.');
ok('the sentence says the lines waiting for Add beside the lines to answer');
console.log(ran + ' checks passed');
